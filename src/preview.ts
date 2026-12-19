import { createCanvas } from "@napi-rs/canvas";
import { actor, stage, pen } from "./stage.ts";
import { storySchema } from "./writer.ts";
import type { Plan } from "./plan.ts";
const { sin, cos, PI } = Math;
export function preview(plan: Plan) {
  const story = storySchema.parse(plan.bible.story);
  const lead = actor(story),
    bg = stage(story),
    img = createCanvas(720, 1280),
    c = img.getContext("2d");
  const { oval, rect, icon } = pen(c);
  const ivory = "#fff5d9",
    gold = "#ffdb88";
  function text(
    s: string,
    x: number,
    y: number,
    size: number,
    color = ivory,
    max = 630,
    left = false,
  ) {
    c.textAlign = left ? "left" : "center";
    c.fillStyle = color;
    c.font = "bold " + size + "px Han";
    c.fillText(s, x, y, max);
  }
  function frame(f: number) {
    const i = Math.floor(f / 144),
      s = story.shots[i],
      shot = plan.shots[i],
      t = (f % 144) / 144,
      k = (1 - cos(t * PI)) / 2;
    const moving = ["走近", "奔跑"].includes(s.motion);
    const close = s.focus === "道具",
      wide = s.focus === "全景";
    const size = (close ? 0.58 : wide ? 0.68 : 0.91) + 0.08 * k;
    const x = (moving ? 80 + k * 235 : 226) + sin(f * 0.04) * 7;
    const bounce = Math.abs(sin(f * 0.18)) * (moving ? 26 : 3);
    c.drawImage(bg, -80 + (i % 2 ? 1 : -1) * (k - 0.5) * 106, 0);
    if (story.scene.setting === "海边")
      for (let n = 0; n < 42; n++) {
        const y = 762 + 2.7 * n + 24 * sin(f * 0.044 + n * 0.02);
        rect(((n * 193 + f * 2) % 820) - 100, y, 92, 3, "#f0ffff70", 1);
      }
    for (let n = 0; n < 42; n++)
      oval(
        (n * 139 + f * 0.42) % 720,
        240 + ((n * 113 + f * 0.37) % 660),
        2,
        2,
        "#fffac787",
      );
    oval(x, 914, 138 * size, 14, "#07102a88");
    const fall = /摔|打翻|跌倒|躺下/.test(s.action);
    const jump = /猛扑|跃起|跳起/.test(s.action);
    c.save();
    c.translate(x, 915 - bounce - (jump ? 155 * sin(PI * k) : 0));
    if (fall) c.rotate(-0.59 * k);
    c.drawImage(lead, -200 * size, -411 * size, 400 * size, 450 * size);
    c.restore();
    const continuing =
      i > 0 &&
      s.motion === "飞起" &&
      story.shots[i - 1].motion === "飞起" &&
      story.shots[i - 1].prop === s.prop;
    const lift =
      s.motion === "举起"
        ? 235 * k
        : s.motion === "飞起"
          ? continuing
            ? 390 + 115 * k
            : 390 * k
          : s.motion === "落下"
            ? 220 * (1 - k)
            : 0;
    const py = 762 - lift + 12 * sin(t * 9) - (close ? 65 : 0);
    const px = continuing
      ? 490 + 36 * sin(i + 3) - 190 * k
      : 490 + 36 * sin(t * 4 + i);
    const scale =
      (close ? 167 : 97) *
        (s.motion === "飞起"
          ? continuing
            ? 0.32 - 0.15 * k
            : 1 - k * 0.68
          : 1) +
      7 * sin(t * 8);
    const g = c.createRadialGradient(px, py, 0, px, py, scale * 1.28);
    g.addColorStop(0, "#ffefacbc");
    g.addColorStop(1, "#ffe49200");
    c.fillStyle = g;
    c.fillRect(px - 230, py - 230, 460, 460);
    icon(s.icon, px, py, scale);
    const shade = c.createLinearGradient(0, 0, 0, 1280);
    shade.addColorStop(0, "#07112bcc");
    shade.addColorStop(0.33, "#07112b00");
    shade.addColorStop(0.65, "#07112b00");
    shade.addColorStop(0.78, "#071226ed");
    shade.addColorStop(1, "#071226");
    c.fillStyle = shade;
    c.fillRect(0, 0, 720, 1280);
    text(plan.title, 48, 90, 46, ivory, 420, true);
    text("分镜预览", 596, 85, 24, gold);
    text(
      story.scene.name + "   /   " + story.scene.light,
      48,
      144,
      25,
      ivory,
      568,
      true,
    );
    text("0" + (i + 1) + "   " + shot.beat, 48, 982, 24, gold, 310, true);
    text(shot.camera, 541, 982, 22, ivory, 245);
    text(shot.action, 360, 1046, 32);
    const l = shot.line;
    if (l && f >= l.at && f < l.until)
      text("「" + l.text + "」", 360, 1137, 38, gold);
    for (let j = 0; j < 5; j++) {
      rect(48 + 126 * j, 1212, 117, 4, "#ffffff40");
      rect(48 + 126 * j, 1212, 117 * (j < i ? 1 : j === i ? t : 0), 4, gold);
    }
    return img;
  }
  return { lead, bg, frame };
}
