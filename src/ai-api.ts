import { inspect, report } from "./visual-review.ts";
import { generateViews, cast, cardPath, capture } from "./cast.ts";
import { Router } from "express";
import { existsSync } from "node:fs";
import { execFile } from "node:child_process";
import { z } from "zod";
import { load } from "./projects.ts";
import { visualPrompt } from "./writer.ts";
import {
  request,
  indexSchema,
  slot,
  library,
  current,
  reelKey,
  type Project,
} from "./ai-assets.ts";
export const ai = Router({ mergeParams: true });
let running = false;
type Health = {
  mps: boolean;
  eight?: boolean;
  adapter?: boolean;
  pose?: boolean;
  image: boolean;
  ready: boolean;
  missing: string[];
};
let probe: { time: number; pending: Promise<Health> } | undefined;
async function health() {
  if (!probe || Date.now() - probe.time > 30000) {
    probe = {
      time: Date.now(),
      pending: new Promise<Health>((resolve) => {
        execFile(
          ".venv/bin/python",
          ["local/check.py"],
          { timeout: 20000 },
          (_, stdout) => {
            try {
              resolve(JSON.parse(stdout));
            } catch {
              resolve({
                mps: false,
                image: false,
                ready: false,
                missing: ["runtime"],
              });
            }
          },
        );
      }),
    };
  }
  return probe.pending;
}
ai.get("/health", async (_, res) => res.json(await health()));
const currentProject = (params: unknown) =>
  load(z.object({ id: z.uuid() }).parse(params).id);
function overview(p: Project) {
  const key = reelKey(p);
  return {
    cast: cast(),
    reviews: p.story.shots.map((_, i) => report(p, i)),
    running,
    shots: p.story.shots.map((_, i) => current(p, i)),
    episode: existsSync(library(p) + "/" + key + "/episode.mp4") ? key : null,
  };
}
ai.get("/", (req, res) => res.json(overview(currentProject(req.params))));
ai.post("/views", async (req, res) => {
  currentProject(req.params);
  if (!(await health()).adapter) throw Error("请安装 IP-Adapter Plus 权重");
  if (running) throw Error("请等待本地推理任务结束");
  running = true;
  try {
    res.json(await generateViews(req.body));
  } finally {
    running = false;
  }
});
ai.post("/review", async (req, res) => {
  const p = currentProject(req.params);
  const spec = z
    .object({ revision: z.int(), index: indexSchema, video: z.uuid() })
    .parse(req.body);
  if (spec.revision !== p.revision) throw Error("草稿已修改");
  if (running) throw Error("请等待本地推理任务结束");
  running = true;
  try {
    res.json(await inspect(p, spec.index, spec.video));
  } finally {
    running = false;
  }
});
ai.post("/cast", (req, res) =>
  res.json(capture(currentProject(req.params), req.body)),
);
ai.get("/cast/:id.png", (req, res) =>
  res.sendFile(cardPath(req.params.id) + "/portrait.png"),
);
ai.post("/prompt", async (req, res) => {
  const p = currentProject(req.params);
  if (p.revision !== req.body.revision) throw Error("项目已修改，请刷新");
  res.json({
    prompt: await visualPrompt(p.story, indexSchema.parse(req.body.index)),
  });
});
ai.get("/file/:index/:name", (req, res) => {
  const p = currentProject(req.params);
  if (req.params.index === "episode") {
    const name = z
      .enum(["episode.mp4", "manifest.json"])
      .parse(req.params.name);
    res.sendFile(library(p) + "/" + reelKey(p) + "/" + name);
    return;
  }
  const i = indexSchema.parse(Number(req.params.index));
  const name = z
    .enum(["keyframe.png", "motion.mp4", "sequence.png"])
    .parse(req.params.name);
  const asset = current(p, i)[name === "keyframe.png" ? "image" : "video"];
  if (!asset) return void res.sendStatus(404);
  res.sendFile(slot(p, i) + "/" + asset.id + "/" + name);
});
ai.post("/run", async (req, res) => {
  const p = currentProject(req.params);
  const spec = z
    .union([
      request,
      z.object({ mode: z.literal("assemble"), revision: z.number() }),
    ])
    .parse(req.body);
  if (p.revision !== spec.revision) throw Error("草稿已变化，请刷新");
  if (spec.mode !== "assemble") {
    const status = await health();
    if (spec.pose && !status.pose)
      throw Error("请先安装人体姿态模型 npm run models:upgrade -- --only pose");
    if (
      spec.mode === "image" &&
      spec.pose &&
      (spec.hero !== undefined || spec.portrait) &&
      spec.method !== "adapter"
    )
      throw Error("人体姿态叠加角色参考时请选择 IP-Adapter Plus");
    if (
      spec.mode === "image" &&
      spec.method === "adapter" &&
      !spec.portrait &&
      spec.hero === undefined
    )
      throw Error("请选择角色参考");
    if (
      spec.mode === "image" &&
      (spec.hero !== undefined || spec.portrait) &&
      spec.method === "adapter" &&
      !status.adapter
    )
      throw Error("请先下载 IP-Adapter 参考权重");
    if (spec.mode !== "image" && spec.steps === 8 && !status.eight)
      throw Error("请先运行 npm run models:upgrade 安装 8 步权重");
    if (spec.mode === "image" ? !status.image : !status.ready)
      throw Error("请先检查本地环境并完成模型安装：npm run models:setup");
  }
  if (running) throw Error("本机正在执行另一个 AI 制作任务");
  if (spec.mode === "assemble" && overview(p).shots.some((s) => !s.video))
    throw Error("五镜视频未齐，无法合成");
  if (spec.mode === "i2v" && !current(p, spec.index).image)
    throw Error("请先生成关键帧");
  running = true;
  try {
    await new Promise<void>((done, fail) => {
      const child = execFile(
        process.execPath,
        ["--import", "tsx", "src/ai-worker.ts", p.id],
        { timeout: 1350000, maxBuffer: 4 * 1024 * 1024 },
        (error, _, stderr) => {
          if (!error) return done();
          console.error(stderr);
          const lines = stderr.match(
            /^(?:RuntimeError|ValueError|FileNotFoundError|Error): .+$/gm,
          );
          fail(
            Error(
              lines?.[0]?.slice(0, 180) || "本地推理失败，请检查模型和可用内存",
            ),
          );
        },
      );
      child.stdin?.on("error", () => {}).end(JSON.stringify(spec));
    });
    res.json(overview(p));
  } finally {
    running = false;
  }
});
