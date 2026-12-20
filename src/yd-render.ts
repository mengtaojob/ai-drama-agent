import { readFileSync, writeFileSync } from "node:fs";
import { direct } from "./director.ts";
import { writeStory, idea } from "./writer.ts";
import { render } from "./render.ts";
import { verifyMedia } from "./ai-media.ts";

const dir = process.argv[2];
const { input } = JSON.parse(readFileSync(dir + "/request.json", "utf8"));
const prompt = idea.parse(
  (input.desc || input.prompt).replace(/\s+/g, " ").trim(),
);
const story = await writeStory(prompt);
const plan = direct(prompt, story);
writeFileSync(dir + "/stage", "render");
await render(JSON.stringify(plan, null, 2), dir);
verifyMedia(dir + "/episode.mp4", 30, true);
