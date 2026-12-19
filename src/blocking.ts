import type { Story } from "./writer.ts";
// Prefer explicit action verbs and named objects over inconsistent model tags.
export function block(input: Story, prompt = "") {
  const story = structuredClone(input),
    scene = story.scene;
  if (story.hero.kind === "猫" && /橘|橙|姜黄/.test(story.hero.look))
    story.hero.coat = "黄";
  const light = scene.detail.match(/深夜|夜晚|午夜|清晨|日落|黄昏|白天/)?.[0];
  if (light)
    scene.light =
      light === "黄昏"
        ? "日落"
        : light === "清晨" || light === "白天"
          ? light
          : "夜晚";
  // Keep an explicitly requested object when the writer invents a recurring stand-in.
  const lockStar =
    prompt.includes("星星") &&
    story.hero.goal.includes("星星") &&
    !/宝石|石头|玻璃珠/.test(prompt) &&
    story.shots.filter((s) => /宝石|玻璃珠/.test(s.action)).length >= 3;
  const normalize = (v: string) =>
    lockStar
      ? v.replaceAll("这块石头", "这颗星星").replace(/宝石|玻璃珠/g, "星星")
      : v;
  story.synopsis = normalize(story.synopsis);
  for (const s of story.shots) {
    s.action = normalize(s.action);
    s.line = normalize(s.line);
    const a = s.action;
    if (/抛|飞向|升空|流星|飞起/.test(a)) s.motion = "飞起";
    else if (/举|展开|抬起|托起/.test(a)) s.motion = "举起";
    else if (/落下|滴下|掉下|坠/.test(a)) s.motion = "落下";
    else if (/走向|走近|靠近|前行|跋涉/.test(a)) s.motion = "走近";
    const props: [RegExp, string, string][] = [
      [/流星|星光|抛星|星星/, "星星", "⭐"],
      [/绽放|盛开/, "花朵", "🌸"],
      [/枯萎/, "枯花", "🥀"],
      [/浪花|海浪|水波/, "浪花", "🌊"],
      [/滴水|水珠/, "水滴", "💧"],
      [/地图/, "地图", "🗺️"],
      [/信封|举信/, "信封", "✉️"],
      [/湖水/, "湖水", "🌊"],
    ];
    const match = props.find(([re]) => re.test(a));
    if (match) {
      s.prop = match[1];
      s.icon = match[2];
    }
  }
  return story;
}
