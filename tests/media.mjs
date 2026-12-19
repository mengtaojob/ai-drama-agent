import { execFileSync } from "node:child_process";
import ff from "@ffmpeg-installer/ffmpeg";
import { createCanvas } from "@napi-rs/canvas";
import {
  writeFileSync,
  readFileSync,
  mkdtempSync,
  mkdirSync,
  rmSync,
  copyFileSync,
} from "node:fs";
import { resolve } from "node:path";
import assert from "node:assert/strict";
const dir = mkdtempSync(resolve("output") + "/test-media-");
process.env.STUDIO_ROOT = dir;
try {
  const { encodeFrames, assemble } = await import("../src/ai-media.ts");
  const { slot } = await import("../src/ai-assets.ts");
  const { save } = await import("../src/projects.ts");
  const sample = JSON.parse(readFileSync("examples/studio.json"));
  const p = save({ story: sample.bible.story, prompt: sample.prompt });
  assert.throws(() => assemble(p, dir), /缺少 AI 视频/);
  // Test pattern only. No model outputs are published by this test.
  const img = createCanvas(288, 512),
    ctx = img.getContext("2d");
  for (let i = 0; i < 24; i++) {
    ctx.fillStyle = "#273343";
    ctx.fillRect(0, 0, 288, 512);
    ctx.fillStyle = "#ffa122";
    ctx.fillRect(i * 8, 60, 70, 70);
    writeFileSync(
      dir + "/" + String(i).padStart(3, "0") + ".png",
      img.toBuffer("image/png"),
    );
  }
  encodeFrames(dir);
  for (let i = 0; i < 5; i++) {
    const path = slot(p, i);
    mkdirSync(path + "/fixture", { recursive: true });
    copyFileSync(dir + "/motion.mp4", path + "/fixture/motion.mp4");
    writeFileSync(
      path + "/current.json",
      JSON.stringify({ video: { id: "fixture" } }),
    );
  }
  assemble(p, dir);
  const bright = (t) =>
    execFileSync(ff.path, [
      "-v",
      "error",
      "-ss",
      String(t),
      "-i",
      dir + "/episode.mp4",
      "-frames:v",
      "1",
      "-vf",
      "crop=720:96:0:1072",
      "-pix_fmt",
      "gray",
      "-f",
      "rawvideo",
      "-",
    ]).filter((x) => x > 195).length;
  assert(bright(0.1) < 50);
  assert(bright(2) > 500);
  assert(bright(5.9) < 50);
  console.log("PASS 6s/144 frames and 30s/720 frames with audio");
} finally {
  rmSync(dir, { recursive: true, force: true });
}
