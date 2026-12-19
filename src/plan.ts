import { z } from "zod";
const frame = z.number().int().nonnegative(),
  name = z.string().trim().min(1);
const schema = z.object({
  schemaVersion: z.literal("drama.plan.v1"),
  title: name,
  prompt: name,
  format: z.object({
    width: z.literal(720),
    height: z.literal(1280),
    frames: z.literal(720),
    fps: z.literal(24),
    language: z.literal("zh-CN"),
  }),
  bible: z
    .object({
      characters: z.record(
        name,
        z.object({ voice: name, look: name, ref: name }).passthrough(),
      ),
      locations: z.record(name, z.object({ ref: name }).passthrough()),
    })
    .passthrough(),
  shots: z
    .array(
      z.object({
        id: name,
        frames: z.tuple([frame, frame]),
        cast: z.array(name).min(1),
        place: name,
        stateIn: name,
        stateOut: name,
        beat: name,
        camera: name,
        action: name,
        sfx: name,
        overlay: name.optional(),
        line: z
          .object({
            at: frame,
            until: frame,
            speaker: name,
            source: z.enum(["phone", "room"]),
            text: name,
          })
          .nullable(),
      }),
    )
    .length(5),
});
export type Plan = z.infer<typeof schema>;
export function validate(raw: unknown) {
  const p = schema.parse(raw);
  let cursor = 0,
    state = "";
  const ids = new Set();
  for (const [i, s] of p.shots.entries()) {
    const [a, b] = s.frames,
      l = s.line;
    function require(ok: boolean, key: string) {
      if (!ok) throw Error("shots[" + i + "]." + key);
    }
    require(!ids.has(s.id), "id 重复");
    ids.add(s.id);
    require(a === cursor && b > a, "frames 时间轴不连续");
    require(!i || state === s.stateIn, "stateIn 状态不连续");
    require(Object.hasOwn(p.bible.locations, s.place), "place");
    require(s.cast.every((c) => Object.hasOwn(p.bible.characters, c)), "cast");
    if (l) {
      require(s.cast.includes(l.speaker), "line.speaker");
      require(a <= l.at && l.at < l.until && l.until <= b, "line 时间越界");
    }
    cursor = b;
    state = s.stateOut;
  }
  if (cursor !== p.format.frames) throw Error("总帧数错误");
  return p;
}
export const stamp = (f: number) =>
  new Date(Math.round((f * 1000) / 24)).toISOString().slice(11, 23);
export function vtt(p: Plan) {
  return (
    "WEBVTT\n\n" +
    p.shots
      .flatMap(({ line: l }) =>
        l
          ? [stamp(l.at) + " --> " + stamp(l.until) + "\n" + l.text + "\n\n"]
          : [],
      )
      .join("")
  );
}
