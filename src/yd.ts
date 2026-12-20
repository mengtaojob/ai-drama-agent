import express from "express";
import { z } from "zod";
import {
  createHmac,
  timingSafeEqual,
  randomUUID,
  createHash,
} from "node:crypto";
import {
  readFileSync,
  writeFileSync,
  mkdirSync,
  renameSync,
  existsSync,
  readdirSync,
  copyFileSync,
  rmSync,
} from "node:fs";
import { resolve } from "node:path";
import { spawn } from "node:child_process";

const key = process.env.YD_DRAMA_KEY,
  root = process.env.YD_DRAMA_MEDIA;
if (!key || key.length < 32 || !root) throw Error("请由 YD 平台启动短剧适配器");
const media = resolve(root),
  jobs = resolve(process.env.YD_DRAMA_JOBS || "output/yd-jobs");
for (const dir of [media, jobs])
  mkdirSync(dir, { recursive: true, mode: 0o700 });
const app = express();
app.use(express.json({ limit: "16kb" }));
const order = z.object({
  taskId: z.string().min(1),
  agentId: z.string().min(1),
  slotId: z.int().nonnegative(),
  version: z.int().positive(),
  attempt: z.int().positive(),
  traceId: z.uuid(),
  purpose: z.enum(["order", "hire"]),
  input: z.object({
    prompt: z.string().min(1).max(500),
    desc: z.string().max(2000).optional(),
    spec: z.string().max(280).optional(),
  }),
  context: z.object({ tags: z.array(z.string()), sceneRef: z.string() }),
});
type Order = z.infer<typeof order>;
type Job = {
  body: Order;
  runId: string;
  status: "accepted" | "completed" | "failed";
  stage: string;
  error?: string;
  output?: object;
};
const path = (id: string) => jobs + "/" + z.uuid().parse(id);
function load(id: string): Job | undefined {
  const name = path(id) + "/job.json";
  return existsSync(name) ? JSON.parse(readFileSync(name, "utf8")) : undefined;
}
function persist(j: Job) {
  const dir = path(j.body.traceId);
  writeFileSync(dir + "/new.json", JSON.stringify(j));
  renameSync(dir + "/new.json", dir + "/job.json");
}
function result(j: Job) {
  const { taskId, agentId, slotId, version, attempt, traceId } = j.body;
  const { runId, status, stage, output, error } = j;
  return {
    taskId,
    agentId,
    slotId,
    version,
    attempt,
    traceId,
    runId,
    status,
    stage,
    output,
    error,
  };
}
const waiting: string[] = [];
let child: ReturnType<typeof spawn> | undefined;
let activeTrace = "";
let closing = false;
function pump() {
  if (child || closing) return;
  const id = waiting.shift();
  if (!id) return;
  const j = load(id)!;
  if (j.status !== "accepted") return setImmediate(pump);
  const dir = path(id);
  activeTrace = id;
  j.stage = "writing";
  persist(j);
  writeFileSync(dir + "/request.json", JSON.stringify(j.body));
  writeFileSync(dir + "/stage", "writing");
  const cp = (child = spawn(
    process.execPath,
    ["--import", "tsx", "src/yd-render.ts", dir],
    {
      stdio: ["ignore", "inherit", "inherit"],
      detached: true,
      env: { ...process.env, YD_DRAMA_KEY: undefined },
    },
  ));
  function terminate() {
    if (cp.pid)
      try {
        process.kill(-cp.pid, "SIGTERM");
      } catch {}
  }
  const timer = setTimeout(terminate, 15 * 60_000);
  cp.on("error", (e) => console.error(e.message));
  cp.on("close", (code) => {
    clearTimeout(timer);
    activeTrace = "";
    child = undefined;
    if (closing) return;
    if (load(id)?.status === "accepted") {
      const tmp = media + "/." + j.runId;
      try {
        if (code !== 0) throw Error("RENDER_FAILED");
        const target = media + "/" + j.runId;
        if (!existsSync(target)) {
          mkdirSync(tmp, { recursive: true });
          for (const f of ["episode.mp4", "captions.vtt"])
            copyFileSync(dir + "/" + f, tmp + "/" + f);
          renameSync(tmp, target);
        }
        const bytes = readFileSync(target + "/episode.mp4");
        j.output = {
          type: "video",
          echo: j.body.input.prompt,
          assetId: j.runId,
          url: "/api/order-media?id=" + j.runId,
          seconds: 30,
          format: "animatic",
          sha256: createHash("sha256").update(bytes).digest("hex"),
        };
        j.status = "completed";
        j.stage = "done";
      } catch {
        rmSync(tmp, { recursive: true, force: true });
        j.status = "failed";
        j.error = "RENDER_FAILED";
      }
      persist(j);
    }
    pump();
  });
}
app.get("/health", (_, res) => res.json({ port: 4717, mode: "animatic" }));
app.use((req, res, next) => {
  const data = req.body,
    sig = req.get("x-yd") || "";
  if (
    req.method !== "POST" ||
    !Number.isSafeInteger(data?.time) ||
    Math.abs(data.time - Date.now()) >= 60000 ||
    !/^[a-f0-9]{64}$/.test(sig) ||
    !timingSafeEqual(
      Buffer.from(sig, "hex"),
      createHmac("sha256", key).update(JSON.stringify(data)).digest(),
    )
  )
    return void res.sendStatus(401);
  next();
});
app.post("/run", (req, res) => {
  const b = req.body;
  if (b.purpose === "probe" || b.purpose === "evaluation") {
    const { traceId, taskId, slotId, version, attempt, agentId } = b;
    const echo = b.input?.prompt;
    if (typeof echo !== "string" || !echo.trim())
      return void res.sendStatus(422);
    res.json({
      traceId,
      taskId,
      slotId,
      version,
      attempt,
      agentId,
      status: "completed",
      output: {
        type: "text",
        echo,
        text: echo + " · 本地 30 秒竖屏动态分镜，接口预检，不生成成片",
      },
    });
    return;
  }
  const parsed = order.safeParse(b);
  if (!parsed.success) return void res.sendStatus(422);
  const body = parsed.data;
  const old = load(body.traceId);
  if (old) {
    if (JSON.stringify(body) !== JSON.stringify(old.body))
      return void res.sendStatus(409);
    return void res
      .status(old.status === "accepted" ? 202 : 200)
      .json(result(old));
  }
  const j: Job = {
    body,
    runId: randomUUID(),
    status: "accepted",
    stage: "queued",
  };
  mkdirSync(path(body.traceId), { recursive: true });
  persist(j);
  res.status(202).json(result(j));
  waiting.push(body.traceId);
  pump();
});
app.post("/status", (req, res) => {
  const id = z.uuid().safeParse(req.body.traceId);
  const j = id.success ? load(id.data) : undefined;
  if (!j) return void res.sendStatus(404);
  if (
    j.status === "accepted" &&
    j.stage === "writing" &&
    existsSync(path(j.body.traceId) + "/stage")
  )
    j.stage = readFileSync(path(j.body.traceId) + "/stage", "utf8");
  res.json(result(j));
});
app.post("/cancel", (req, res) => {
  const id = z.uuid().safeParse(req.body.traceId);
  const j = id.success ? load(id.data) : undefined;
  if (!j) return void res.sendStatus(404);
  if (j.status === "accepted") {
    const active = activeTrace === j.body.traceId;
    j.status = "failed";
    j.error = "CANCELLED";
    persist(j);
    if (active && child?.pid)
      try {
        process.kill(-child.pid, "SIGTERM");
      } catch {}
  }
  res.json(result(j));
});
app.listen(
  process.env.YD_TEST_BUILD === "yes" ? 14717 : 4717,
  "127.0.0.1",
  () => {
    for (const id of readdirSync(jobs))
      if (z.uuid().safeParse(id).success && load(id)?.status === "accepted")
        waiting.push(id);
    pump();
  },
);
for (const s of ["SIGTERM", "SIGINT"])
  process.on(s, () => {
    closing = true;
    if (child?.pid)
      try {
        process.kill(-child.pid, "SIGTERM");
      } catch {}
    process.exit();
  });
