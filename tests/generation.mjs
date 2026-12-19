// Integration test: run only against a disposable studio on a separate port.
import { writeFileSync, mkdirSync } from "node:fs";
import assert from "node:assert/strict";
const port = Number(process.env.STUDIO_PORT);
assert(
  Number.isInteger(port) && port > 1024 && port !== 4716,
  "请指定隔离测试服务端口",
);
const api = "http://127.0.0.1:" + port + "/api/projects";
const [p] = await (await fetch(api)).json();
assert.equal(p.title, "星归处");
const base = api + "/" + p.id + "/ai";
const dir = "output/m3-sample";
mkdirSync(dir, { recursive: true });
async function save(src, name) {
  const response = await fetch(base + "/file/" + src);
  assert.equal(response.status, 200);
  writeFileSync(dir + "/" + name, new Uint8Array(await response.arrayBuffer()));
}
async function run(mode, index, prompt) {
  console.log(new Date().toISOString(), mode, index);
  const res = await fetch(base + "/run", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      revision: p.revision,
      mode,
      prompt,
      index,
      seed: Number(process.env.SEED || 12345) + index,
    }),
    signal: AbortSignal.timeout(1200000),
  });
  const data = await res.json();
  if (!res.ok) throw Error(data.error);
  if (mode === "assemble") {
    assert(data.episode);
    await save("episode/episode.mp4", "episode.mp4");
    await save("episode/manifest.json", "manifest.json");
  } else if (mode === "image") {
    await save(
      index + "/keyframe.png",
      index === 0 ? "keyframe.png" : "keyframe-" + index + ".png",
    );
    console.log(data.shots[index].image);
  } else {
    const asset = data.shots[index].video;
    assert(asset.frames === 24 && asset.medianChange > 0);
    console.log(asset);
    await save(index + "/motion.mp4", "shot-" + index + ".mp4");
    await save(index + "/sequence.png", "frames-" + index + ".png");
  }
}
const shots = [
  "orange tabby kitten walking on the beach, a small glowing golden star on the wet sand, moonlight, ocean waves, cinematic, detailed fur",
  "a tiny golden starfish on wet sand beside orange kitten paws, gentle waves washing in, cinematic closeup, golden sparkling light",
  "orange tabby kitten walking along the beach, splashing waves, soft evening light, cinematic, detailed fur",
  "orange tabby kitten looking up at the sunset sky on the beach, sparkling lights rising up, cinematic, detailed fur",
  "one brilliant golden shooting star flying over the ocean at night, luminous trail across the starry blue sky, glowing reflections in the waves, cinematic",
];
for (const mode of process.argv.slice(2)) {
  if (mode.startsWith("guided:")) {
    for (const i of mode.slice(7).split(",").map(Number)) {
      assert(Number.isInteger(i) && i >= 0 && i < 5);
      await run("image", i, shots[i]);
      await run("i2v", i, shots[i]);
    }
  } else if (mode === "all") {
    const status = await (await fetch(base)).json();
    for (const [i, s] of status.shots.entries())
      if (!s.video) await run("t2v", i, shots[i]);
    await run("assemble", 0, "");
  } else await run(mode, 0, shots[0]);
}
