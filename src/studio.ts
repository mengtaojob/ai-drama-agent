import { ai } from "./ai-api.ts";
import express, { type ErrorRequestHandler } from "express";
import { resolve } from "node:path";
import { z } from "zod";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { list, save, load, view, folder, timeline } from "./projects.ts";
import { reviseShot, writeStory, model } from "./writer.ts";
import { preview } from "./preview.ts";
import { direct, screenplay } from "./director.ts";

const app = express(),
  port = Number(process.env.STUDIO_PORT || 4716);
app.disable("x-powered-by");
app.use((req, res, next) => {
  const hosts = ["127.0.0.1:" + port, "localhost:" + port];
  if (
    !hosts.includes(req.headers.host || "") ||
    (req.headers.origin &&
      req.headers.origin !== "http://" + req.headers.host) ||
    (req.method === "POST" && !req.is("application/json"))
  )
    return void res.sendStatus(403);
  res.set(
    "Content-Security-Policy",
    "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'",
  );
  res.set("Cache-Control", "no-store");
  next();
});
app.use(express.json({ limit: "64kb" }), express.static("web"));
app.get("/icons.js", (_, r) =>
  r.sendFile(resolve("node_modules/lucide/dist/umd/lucide.min.js")),
);
app.get("/api/status", async (_, res) => {
  try {
    const r = await fetch("http://127.0.0.1:11434/api/tags", {
      redirect: "error",
      signal: AbortSignal.timeout(2500),
    });
    res.json({
      model,
      online: (await r.json()).models.some(
        (m: { name: string }) => m.name === model,
      ),
    });
  } catch {
    res.json({ model, online: false });
  }
});
app.get("/api/projects", (_, res) => res.json(list()));
app.post("/api/projects", async (req, res) => {
  const { prompt } = req.body;
  const plan = direct(prompt, await writeStory(prompt));
  res.json(view(save({ prompt, story: plan.bible.story })));
});
const path = "/api/projects/:id";
app.use(path + "/ai", ai);
app.get(path, (req, res) =>
  res.json(view(load(z.string().parse(req.params.id)))),
);
app.post(path, (req, res) =>
  res.json(
    view(save(req.body, z.string().parse(req.params.id), req.body.revision)),
  ),
);
app.post(path + "/revise", async (req, res) => {
  const p = load(z.string().parse(req.params.id));
  if (req.body.revision !== p.revision) throw Error("草稿已变更，请刷新");
  res.json(await reviseShot(p.story, req.body.index, req.body.note));
});
app.get(path + "/plan", (req, res) =>
  res.json(timeline(load(z.string().parse(req.params.id)))),
);
app.get(path + "/script", (req, res) =>
  res
    .type("text/markdown")
    .attachment("script.md")
    .send(screenplay(timeline(load(z.string().parse(req.params.id))))),
);
app.get(path + "/frame/:index", (req, res) => {
  const p = load(z.string().parse(req.params.id));
  const art = preview(timeline(p));
  const i = req.params.index;
  const img =
    i === "lead"
      ? art.lead
      : i === "stage"
        ? art.bg
        : art.frame(z.coerce.number().int().min(0).max(4).parse(i) * 144 + 72);
  res.type("png").send(img.toBuffer("image/png"));
});
app.get(path + "/video/:rev", (req, res) => {
  const rev = z.coerce.number().int().positive().parse(req.params.rev);
  res.sendFile(
    folder(z.string().parse(req.params.id)) + "/" + rev + "/episode.mp4",
  );
});
app.get(path + "/clip/:rev/:index", (req, res) => {
  const rev = z.coerce.number().int().positive().parse(req.params.rev);
  const index = z.coerce.number().int().min(0).max(4).parse(req.params.index);
  res.sendFile(
    folder(z.string().parse(req.params.id)) +
      "/" +
      rev +
      "/clip-" +
      index +
      ".mp4",
  );
});
let running = false;
app.post(path + "/render", async (req, res) => {
  const p = load(z.string().parse(req.params.id));
  if (p.revision !== req.body.revision) throw Error("草稿已更新，请刷新");
  const index = z.number().int().min(0).max(4).optional().parse(req.body.index);
  if (index === undefined && view(p).ready) return void res.json(view(p));
  if (running) throw Error("本地正在渲染其他视频，请稍后再试");
  running = true;
  try {
    await promisify(execFile)(
      process.execPath,
      [
        "--import",
        "tsx",
        "src/studio-render.ts",
        p.id,
        String(p.revision),
        ...(index === undefined ? [] : [String(index)]),
      ],
      { timeout: 240000 },
    );
    res.json(view(p));
  } catch (e) {
    console.error(e);
    throw Error("渲染失败，请检查中文语音是否可用，或缩短台词后重试");
  } finally {
    running = false;
  }
});
const errors: ErrorRequestHandler = (err, req, res, next) => {
  if (res.headersSent) return next(err);
  const message =
    err instanceof z.ZodError
      ? "请检查必填内容及长度：" + err.issues[0].path.join(".")
      : err.code === "ENOENT"
        ? "未找到项目或视频"
        : err.message === "fetch failed"
          ? "请启动本地 Ollama 服务"
          : err.message;
  res.status(err.status || 400).json({ error: message });
};
app.use(errors);
app.listen(port, "127.0.0.1", () =>
  console.log("DramaForge http://127.0.0.1:" + port),
);
