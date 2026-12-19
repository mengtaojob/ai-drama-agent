import { writeFileSync, mkdirSync, mkdtempSync } from "node:fs";
import { render } from "./render.ts";
import { writeStory, idea, storySchema } from "./writer.ts";
import { direct, screenplay } from "./director.ts";
const prompt = idea.parse(process.argv.slice(2).join(" "));
const draft = await writeStory(prompt);
const plan = direct(prompt, draft);
const story = storySchema.parse(plan.bible.story);
mkdirSync("output", { recursive: true });
const dir = mkdtempSync("output/story-");
writeFileSync(dir + "/plan.json", JSON.stringify(plan, null, 2));
writeFileSync(dir + "/script.md", screenplay(plan));
writeFileSync(
  dir + "/bible.json",
  JSON.stringify({ hero: story.hero, scene: story.scene }, null, 2),
);
console.log(dir);
if (process.env.npm_lifecycle_event !== "plan") {
  await render(JSON.stringify(plan, null, 2), dir);
  console.log(dir + "/episode.mp4");
}
