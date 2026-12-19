import {
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
  readdirSync,
  renameSync,
  copyFileSync,
} from "node:fs";
import { randomUUID } from "node:crypto";
import { resolve } from "node:path";
import { z } from "zod";
import { storySchema, idea } from "./writer.ts";
import { direct } from "./director.ts";

export const root = resolve(process.env.STUDIO_ROOT || "output/studio");
export const draft = z.object({ prompt: idea, story: storySchema });
const record = draft.extend({
  id: z.uuid(),
  revision: z.int().positive(),
  updated: z.number(),
});
type Project = z.infer<typeof record>;
export const folder = (id: string) => resolve(root, z.uuid().parse(id));
export const load = (id: string) =>
  record.parse(JSON.parse(readFileSync(folder(id) + "/draft.json", "utf8")));
export const view = (p: Project) => ({
  ...p,
  ready: existsSync(folder(p.id) + "/" + p.revision + "/episode.mp4"),
});
export function save(body: unknown, id?: string, expected?: number) {
  const prior = id ? load(id) : null;
  if (prior && prior.revision !== expected)
    throw Error("其他窗口已更新此项目，请刷新后重试");
  const p = {
    ...draft.parse(body),
    id: prior?.id ?? randomUUID(),
    revision: (prior?.revision ?? 0) + 1,
    updated: Date.now(),
  };
  const dir = folder(p.id);
  mkdirSync(dir, { recursive: true });
  writeFileSync(dir + "/draft.tmp", JSON.stringify(p, null, 2));
  renameSync(dir + "/draft.tmp", dir + "/draft.json");
  return p;
}
export const timeline = (p: Project) => direct(p.prompt, p.story, true);
export function list() {
  mkdirSync(root, { recursive: true });
  const entries = readdirSync(root)
    .filter(
      (id) =>
        z.uuid().safeParse(id).success &&
        existsSync(folder(id) + "/draft.json"),
    )
    .map(load);
  if (!entries.length) {
    const sample = JSON.parse(readFileSync("examples/studio.json", "utf8"));
    const p = save({ prompt: sample.prompt, story: sample.bible.story });
    entries.push(p);
    for (const d of readdirSync("output").filter((x) =>
      /^story-\w+$/.test(x),
    )) {
      const path = "output/" + d;
      if (
        existsSync(path + "/episode.mp4") &&
        existsSync(path + "/plan.json") &&
        readFileSync(path + "/plan.json", "utf8") ===
          readFileSync("examples/studio.json", "utf8")
      ) {
        const dir = folder(p.id) + "/1";
        mkdirSync(dir);
        copyFileSync(path + "/episode.mp4", dir + "/episode.mp4");
        break;
      }
    }
  }
  return entries
    .sort((a, b) => b.updated - a.updated)
    .map((p) => ({
      id: p.id,
      title: p.story.title,
      updated: p.updated,
      genre: p.story.genre,
      revision: p.revision,
    }));
}
