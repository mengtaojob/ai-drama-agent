// Run with node --import tsx. Each run creates a new project.
import { save } from "../src/projects.ts";
import { current, library, reelKey } from "../src/ai-assets.ts";
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";

const steps = Number(process.argv[2] ?? 4);
if (![4, 8].includes(steps)) throw Error("请输入 4 或 8");
const sample = JSON.parse(readFileSync("examples/studio.json", "utf8"));
const story = sample.bible.story;
story.title = "星归处 · M3.5 样片";
const p = save({ story, prompt: sample.prompt });
console.log("新建项目", p.id);
function run(spec) {
  execFileSync(
    process.execPath,
    ["--import", "tsx", "src/ai-worker.ts", p.id],
    {
      input: JSON.stringify({ ...spec, revision: p.revision }),
      stdio: ["pipe", "inherit", "inherit"],
    },
  );
}
const prompts = [
  "cinematic photograph of a tiny orange tabby kitten with a white bib, green eyes, standing on wet sand, ocean waves and dark coastal cliffs in the distance at blue hour, moonlight, rim lighting, detailed fur, low angle",
  "macro close-up of tiny orange kitten paws on wet sand, gentle wave, blue ocean beach, detailed fur, cinematic twilight",
  "tiny orange tabby kitten running through splashing waves on wet sand, sea spray, twilight, blue ocean, dark cliffs, cinematic photograph",
  "tiny orange tabby kitten jumping high in midair, outstretched legs, water splash, on wet sand at beach, breaking ocean waves, cinematic photograph, twilight, blue ocean, dark cliffs",
  "milky way full of stars above the blue ocean, beach with breaking waves, dark cliffs on horizon at midnight, long exposure astrophotography, cinematic",
];

for (const [index, prompt] of prompts.entries()) {
  const cast =
    index > 0 && index < 4
      ? {
          hero: 0,
          method: "latent",
          framing: ["", "detail", "reverse", "original"][index],
          redraw: [0, 0.6, 0.77, 0.81][index],
        }
      : {};
  run({
    index,
    prompt,
    mode: "image",
    seed: [393, 822, 266, 625, 12349][index],
    ...cast,
  });
  run({
    index,
    prompt,
    mode: "i2v",
    seed: 12345 + index,
    scene: 0,
    night: true,
    steps,
    retry: true,
    direction: {
      camera: ["push", "fixed", "pull", "up", "up"][index],
      action: ["look", "reach", "run", "leap", "prompt"][index],
      star: ["discover", "lift", "drift", "launch", "sky"][index],
      strength: [0.53, 0.55, 0.53, 0.56, 0.53][index],
    },
  });
  console.log("镜头", index + 1, current(p, index).video);
}
run({ mode: "assemble" });
console.log(library(p) + "/" + reelKey(p) + "/episode.mp4");
