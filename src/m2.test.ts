import test from "node:test";
import assert from "node:assert/strict";
import { direct, screenplay } from "./director.ts";
import { idea, storySchema, type Story } from "./writer.ts";
import { preview } from "./preview.ts";
import { vtt } from "./plan.ts";
import { block } from "./blocking.ts";

function sample(): Story {
  return {
    title: "猫的旅程",
    genre: "奇幻",
    synopsis: "小猫把星星送上天空",
    hero: {
      name: "阿橘",
      kind: "猫",
      goal: "送回星星",
      personality: "热心",
      look: "橙色",
      coat: "红",
      icon: "🐈",
    },
    scene: {
      name: "月亮湾",
      setting: "海边",
      light: "清晨",
      detail: "深夜的海滩",
    },
    shots: [
      "小猫发现星光",
      "小猫拨弄水波",
      "海浪打翻小猫",
      "小猫抛星",
      "星光升空",
    ].map((action, i) => ({
      action,
      beat: "第" + i + "幕",
      focus: "人物",
      motion: "静止",
      prop: "贝壳",
      icon: "🐚",
      sound: "水滴",
      line: "再试一次！",
    })),
  };
}
test("拒绝空输入、缺镜和过长独白", () => {
  assert.throws(() => idea.parse("    "));
  const s = sample();
  s.shots.pop();
  assert.throws(() => storySchema.parse(s));
  const p = sample();
  p.shots[0].line = "台词".repeat(50);
  assert.throws(() => direct("测试短剧", p));
});
test("导演从五拍建立连续时间轴、人物卡和字幕", () => {
  const p = direct("小猫送星星", sample());
  assert.equal(p.shots[4].frames[1], 720);
  assert.equal(p.shots[3].stateIn, p.shots[2].stateOut);
  assert.equal(p.bible.characters.lead.name, "阿橘");
  assert.equal(vtt(p).match(/-->/g)?.length, 5);
  assert.match(screenplay(p), /星光升空/);
});
test("按动作校正道具、光线和配色，不改原始模型响应", () => {
  const raw = sample(),
    s = block(raw);
  assert.equal(s.scene.light, "夜晚");
  assert.equal(s.hero.coat, "黄");
  assert.equal(s.shots[1].icon, "🌊");
  assert.equal(s.shots[4].motion, "飞起");
  assert.equal(raw.shots[4].motion, "静止");
});
test("不同主角和场景对应不同参考图，镜头随时间运动", () => {
  const a = preview(direct("海边的猫", sample()));
  const draft = sample();
  draft.hero.kind = "机器人";
  draft.scene.setting = "森林";
  const b = preview(direct("森林机器人", draft));
  assert(!a.lead.data().equals(b.lead.data()));
  assert(!a.bg.data().equals(b.bg.data()));
  const first = Buffer.from(a.frame(15).data());
  assert(!first.equals(a.frame(95).data()));
});
test("仅修正与指定目标冲突的反复代称，保留用户明确要求的宝石", () => {
  const s = sample();
  s.hero.goal = "送回星星";
  for (const shot of s.shots) shot.action = "浪花托起宝石";
  assert.equal(block(s, "把星星送回天空").shots[0].icon, "⭐");
  assert.equal(block(s, "宝石变成星星").shots[0].action, "浪花托起宝石");
});
