import { execFile } from "node:child_process";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { current, slot, type Project } from "./ai-assets.ts";

function location(p: Project, index: number) {
  const video = current(p, index).video;
  if (!video) return;
  const dir = slot(p, index) + "/" + video.id;
  return { video, dir, file: dir + "/vision.json" };
}
export function report(p: Project, index: number) {
  const path = location(p, index)?.file;
  return path && existsSync(path)
    ? JSON.parse(readFileSync(path, "utf8"))
    : undefined;
}
export async function inspect(p: Project, index: number, expected: string) {
  const target = location(p, index);
  if (!target || target.video.id !== expected)
    throw Error("视频已变化，请刷新重试");
  const { video, dir, file } = target;
  const ref = video.reference
    ? slot(p, index) + "/" + video.reference + "/hero.png"
    : "";
  const input = {
    folder: dir,
    description: [
      p.story.scene.detail,
      p.story.shots[index].action,
      video.prompt,
    ].join("。"),
    portrait: ref && existsSync(ref) ? ref : undefined,
  };
  const raw = await new Promise<string>((resolve, reject) => {
    const proc = execFile(
      ".venv/bin/python",
      ["local/vision.py"],
      { timeout: 200000 },
      (error, stdout, stderr) => {
        if (error) {
          console.error(stderr);
          reject(
            Error("视觉检查未完成，请检查本地 Ollama、qwen3.5:4b 和镜头文件"),
          );
          return;
        }
        resolve(stdout);
      },
    );
    proc.stdin?.on("error", () => {}).end(JSON.stringify(input));
  });
  const result = {
    ...JSON.parse(raw),
    video: video.id,
    at: Date.now(),
    description: input.description,
  };
  writeFileSync(file + ".tmp", JSON.stringify(result, null, 2));
  renameSync(file + ".tmp", file);
  return result;
}
