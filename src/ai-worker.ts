import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { cardPath, card } from "./cast.ts";
import { load } from "./projects.ts";
import { assemble, encodeFrames } from "./ai-media.ts";
import {
  current,
  slot,
  request,
  library,
  reelKey,
  type Request,
  type Asset,
} from "./ai-assets.ts";
const p = load(process.argv[2]);
const body = JSON.parse(readFileSync(0, "utf8"));
if (p.revision !== body.revision) throw Error("版本已更新");
const root = library(p);
mkdirSync(root, { recursive: true });
function generate({
  index,
  mode,
  prompt,
  seed,
  steps,
  scene,
  night,
  hero,
  portrait,
  multiPose,
  pose,
  poseScale,
  adapterScale,
  retry,
  direction,
  redraw,
  framing,
  method,
}: Request) {
  const dir = slot(p, index),
    id = randomUUID();
  mkdirSync(dir, { recursive: true });
  const tmp = mkdtempSync(dir + "/.job-");
  try {
    const latest = current(p, index);
    let reference;
    function anchor(n: number | undefined, name: string) {
      if (n === undefined || (name === "hero" && mode !== "image")) return;
      const source = current(p, n).image;
      if (!source) throw Error("参考镜头缺少关键帧");
      copyFileSync(
        slot(p, n) + "/" + source.id + "/keyframe.png",
        tmp + "/" + name + ".png",
      );
      return source.id;
    }
    const role = portrait && mode === "image" ? card(portrait) : undefined;
    if (role)
      copyFileSync(cardPath(role.id) + "/portrait.png", tmp + "/hero.png");
    const heroId = role?.id ?? anchor(hero, "hero");
    if (mode === "i2v") {
      if (!latest.image) throw Error("请先生成当前镜头的关键帧");
      reference = latest.image.id;
      copyFileSync(
        dir + "/" + reference + "/keyframe.png",
        tmp + "/keyframe.png",
      );
    }
    writeFileSync(
      tmp + "/request.json",
      JSON.stringify({
        mode,
        prompt,
        seed,
        reference,
        steps,
        sceneId: anchor(scene, "scene"),
        scene,
        night,
        heroId,
        portrait: role?.id,
        multiPose,
        pose,
        poseScale,
        adapterScale,
        hero,
        retry,
        direction,
        redraw,
        framing,
        method,
      }),
    );
    execFileSync(".venv/bin/python", ["local/infer.py", tmp], {
      timeout: 1200000,
      stdio: ["ignore", "ignore", "inherit"],
    });
    const result: Asset = {
      ...JSON.parse(readFileSync(tmp + "/inference.json", "utf8")),
      id,
    };
    if (mode !== "image") encodeFrames(tmp);
    renameSync(tmp, dir + "/" + id);
    if (mode === "image") {
      latest.image = result;
      if (latest.video?.reference) delete latest.video;
    } else latest.video = result;
    writeFileSync(dir + "/next.json", JSON.stringify(latest));
    renameSync(dir + "/next.json", dir + "/current.json");
  } finally {
    rmSync(tmp, { force: true, recursive: true });
  }
}
if (body.mode === "assemble") {
  const target = root + "/" + reelKey(p);
  if (!existsSync(target)) {
    const tmp = mkdtempSync(root + "/.reel-");
    try {
      assemble(p, tmp);
      for (const f of [
        "mix.pcm",
        "clips.txt",
        "0.mp4",
        "1.mp4",
        "2.mp4",
        "3.mp4",
        "4.mp4",
      ])
        rmSync(tmp + "/" + f);
      renameSync(tmp, target);
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  }
} else generate(request.parse(body));
