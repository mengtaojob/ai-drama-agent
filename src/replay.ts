import { readFileSync, mkdirSync, mkdtempSync } from "node:fs";
import { render } from "./render.ts";
import { validate } from "./plan.ts";
const raw = readFileSync(
  process.argv[2] || "examples/drama-episode.json",
  "utf8",
);
const plan = validate(JSON.parse(raw));
mkdirSync("output", { recursive: true });
const dir = plan.bible.story ? mkdtempSync("output/story-") : "output";
await render(raw, dir);
console.log(dir + "/episode.mp4");
