import { createHash } from "node:crypto";
import { readFileSync, existsSync } from "node:fs";
import { z } from "zod";
import { folder, load } from "./projects.ts";

export const indexSchema = z.number().int().min(0).max(4);
export const request = z.object({
  revision: z.number().int().positive(),
  index: indexSchema,
  scene: indexSchema.optional(),
  night: z.boolean().optional(),
  multiPose: z.boolean().optional(),
  pose: z.enum(["wave", "stride", "raise"]).optional(),
  poseScale: z.number().min(0.3).max(1.5).optional(),
  adapterScale: z.number().min(0.1).max(1.2).optional(),
  portrait: z.uuid().optional(),
  hero: indexSchema.optional(),
  retry: z.boolean().optional(),
  direction: z
    .object({
      camera: z.enum(["fixed", "push", "pull", "left", "right", "up"]),
      action: z.enum(["prompt", "reach", "run", "leap", "look"]),
      star: z.enum(["off", "discover", "lift", "drift", "launch", "sky"]),
      strength: z.number().min(0.4).max(0.85),
    })
    .optional(),
  redraw: z.number().min(0.35).max(0.85).optional(),
  framing: z.enum(["original", "close", "reverse", "detail"]).optional(),
  method: z.enum(["latent", "adapter"]).optional(),
  steps: z.union([z.literal(4), z.literal(8)]).optional(),
  mode: z.enum(["image", "t2v", "i2v"]),
  prompt: z.string().trim().min(3).max(500),
  seed: z.number().int().min(0).max(2147483647),
});
export type Project = ReturnType<typeof load>;
export type Request = z.infer<typeof request>;
export const hash = (obj: unknown) =>
  createHash("sha256").update(JSON.stringify(obj)).digest("hex").slice(0, 32);
export function shotKey(p: Project, index: number) {
  const { hero, scene, shots } = p.story;
  const { beat, action, focus, motion, prop } = shots[indexSchema.parse(index)];
  return hash({ hero, scene, beat, action, focus, motion, prop });
}
export const library = (p: Project) => folder(p.id) + "/ai";
export const slot = (p: Project, index: number) =>
  library(p) + "/" + shotKey(p, index);
export type Asset = {
  id: string;
  prompt: string;
  mode: Request["mode"];
  seed: number;
  seconds: number;
  frames?: number;
  medianChange?: number;
  reference?: string;
};
export type Assets = { image?: Asset; video?: Asset };
export function current(p: Project, index: number): Assets {
  const path = slot(p, index) + "/current.json";
  return existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) : {};
}
export const reelKey = (p: Project) =>
  hash({
    revision: p.revision,
    clips: p.story.shots.map((_, i) => current(p, i).video?.id),
  });
