import { block } from "./blocking.ts";
import { validate } from "./plan.ts";
import { idea, model, storySchema, type Story } from "./writer.ts";

export function direct(input: string, draft: Story, edited = false) {
  const prompt = idea.parse(input);
  const story = edited
    ? storySchema.parse(draft)
    : block(storySchema.parse(draft), prompt);
  const { hero, scene, shots } = story;
  const plan = validate({
    schemaVersion: "drama.plan.v1",
    title: story.title,
    prompt,
    format: {
      width: 720,
      height: 1280,
      fps: 24,
      frames: 720,
      language: "zh-CN",
    },
    bible: {
      model,
      story,
      characters: { lead: { ...hero, voice: "local-zh", ref: "lead.png" } },
      locations: { stage: { ...scene, ref: "stage.png" } },
    },
    shots: shots.map((s, i) => ({
      id: "S0" + (i + 1),
      frames: [i * 144, (i + 1) * 144],
      cast: ["lead"],
      place: "stage",
      stateIn: i ? shots[i - 1].action : hero.goal,
      stateOut: s.action,
      beat: s.beat,
      camera: s.focus + " · " + s.motion,
      action: s.action,
      sfx: s.sound,
      line: {
        speaker: "lead",
        source: "room",
        at: i * 144 + 12,
        until: i * 144 + 136,
        text: s.line,
      },
    })),
  });
  return plan;
}
export function screenplay(p: ReturnType<typeof direct>) {
  const { hero, scene, genre, synopsis } = storySchema.parse(p.bible.story);
  return [
    "# " + p.title + " · " + genre,
    p.prompt,
    synopsis,
    "## " + hero.name,
    hero.look,
    hero.personality,
    "目标 · " + hero.goal,
    "## " + scene.name + " · " + scene.light,
    scene.detail,
    "## 分镜剧本",
    ...p.shots.map((s, i) =>
      [
        "### " + i * 6 + "–" + (i + 1) * 6 + " 秒 · " + s.beat,
        s.camera + " ｜ " + s.action,
        hero.name + "（内心）「" + s.line?.text + "」",
        "声音 · " + s.sfx,
      ].join("\n\n"),
    ),
  ].join("\n\n");
}
