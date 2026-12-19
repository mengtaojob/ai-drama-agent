import { writeFileSync, mkdirSync, mkdtempSync } from "node:fs";
import { writeStory, idea } from "./writer.ts";
import { direct, screenplay } from "./director.ts";
const prompt = idea.parse(process.argv.slice(2).join(" "));
const story = await writeStory(prompt);
const plan = direct(prompt, story);
mkdirSync("output", { recursive: true });
const dir = mkdtempSync("output/story-");
writeFileSync(dir + "/plan.json", JSON.stringify(plan, null, 2));
writeFileSync(dir + "/script.md", screenplay(plan));
writeFileSync(
  dir + "/bible.json",
  JSON.stringify({ hero: story.hero, scene: story.scene }, null, 2),
);
console.log(dir);
