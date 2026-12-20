import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { randomUUID } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  copyFileSync,
  readFileSync,
  writeFileSync,
  readdirSync,
  renameSync,
  rmSync,
} from "node:fs";
import { z } from "zod";
import { root } from "./projects.ts";
import { type Project, current, slot, indexSchema } from "./ai-assets.ts";

export const angle = z.enum(["portrait", "front", "side", "back"]);
export const castRequest = z.object({
  revision: z.int().positive(),
  index: indexSchema,
  name: z.string().trim().min(1).max(48),
  angle,
  parent: z.uuid().optional(),
});
export const castRoot = root + "/cast";
export const cardPath = (id: string) => castRoot + "/" + z.uuid().parse(id);
export function card(id: string) {
  const path = cardPath(id) + "/card.json";
  if (!existsSync(path)) throw Error("角色参考不存在");
  return JSON.parse(readFileSync(path, "utf8")) as {
    id: string;
    name: string;
    parent: string;
    angle: z.infer<typeof angle>;
    updated: number;
  };
}
export function cast() {
  return existsSync(castRoot)
    ? readdirSync(castRoot)
        .filter((id) => z.uuid().safeParse(id).success)
        .map(card)
        .sort((a, b) => b.updated - a.updated)
    : [];
}
export function capture(p: Project, raw: unknown) {
  const req = castRequest.parse(raw);
  if (req.revision !== p.revision) throw Error("请刷新草稿后再保存");
  const image = current(p, req.index).image;
  if (!image) throw Error("请先生成定妆关键帧");
  const id = randomUUID();
  const parent = req.parent ? card(req.parent) : null;
  const info = {
    id,
    parent: parent?.parent ?? id,
    name: parent?.name ?? req.name,
    angle: req.angle,
    updated: Date.now(),
    project: p.id,
    source: image.id,
    description: p.story.hero.look,
    prompt: image.prompt,
  };
  const temp = castRoot + "/.new-" + id;
  mkdirSync(temp, { recursive: true });
  try {
    copyFileSync(
      slot(p, req.index) + "/" + image.id + "/keyframe.png",
      temp + "/portrait.png",
    );
    writeFileSync(temp + "/card.json", JSON.stringify(info, null, 2));
    renameSync(temp, cardPath(id));
    return info;
  } finally {
    rmSync(temp, { force: true, recursive: true });
  }
}

export const viewsRequest = z.object({
  portrait: z.uuid(),
  prompt: z.string().trim().min(3).max(280),
  seed: z.int().min(0).max(2147483645),
  scale: z.number().min(0.1).max(1.2),
});

export async function generateViews(raw: unknown) {
  const { portrait, prompt, seed, scale } = viewsRequest.parse(raw);
  const role = card(portrait);
  const job = castRoot + "/.views-" + randomUUID();
  mkdirSync(job);
  try {
    copyFileSync(cardPath(portrait) + "/portrait.png", job + "/portrait.png");
    await promisify(execFile)(
      ".venv/bin/python",
      ["local/views.py", job, prompt, String(seed), String(scale)],
      { timeout: 900000 },
    ).catch((e) => {
      console.error(e.stderr);
      throw Error("三视图推理未完成，请检查权重或更换提示词");
    });
    const records = ["front", "side", "back"].map((angle, i) => {
      const id = randomUUID();
      const info = {
        id,
        parent: role.parent,
        name: role.name,
        angle,
        updated: Date.now(),
        reference: portrait,
        prompt,
        seed: seed + i,
        scale,
        candidate: true,
      };
      mkdirSync(job + "/" + id);
      renameSync(job + "/" + angle + ".png", job + "/" + id + "/portrait.png");
      writeFileSync(
        job + "/" + id + "/card.json",
        JSON.stringify(info, null, 2),
      );
      return info;
    });
    for (const { id } of records) renameSync(job + "/" + id, cardPath(id));
    return records;
  } finally {
    rmSync(job, { recursive: true, force: true });
  }
}
