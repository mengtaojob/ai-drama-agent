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
    await save(index + "/keyframe.png", "keyframe.png");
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
  "closeup of an orange kitten touching the sparkling wet sand with its paw, ripples in water, moonlight, cinematic",
  "ocean waves splash towards an orange tabby kitten on a beach, starry night sky, cinematic footage",
  "orange tabby cat jumps up against the starry sky on a beach, a bright golden shooting star rises, cinematic",
  "orange kitten sitting on a beach, looking up at a shooting star across the night sky, moonlit waves, cinematic",
];
for (const mode of process.argv.slice(2)) {
  if (mode === "all") {
    const status = await (await fetch(base)).json();
    for (const [i, s] of status.shots.entries())
      if (!s.video) await run("t2v", i, shots[i]);
    await run("assemble", 0, "");
  } else await run(mode, 0, shots[0]);
}
