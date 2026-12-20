import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { shotKey, request, type Project } from "./ai-assets.ts";
const sample = (): Project => {
  const p = JSON.parse(readFileSync("examples/studio.json", "utf8"));
  return {
    prompt: p.prompt,
    story: p.bible.story,
    id: "00000000-0000-4000-8000-000000000000",
    updated: 0,
    revision: 1,
  };
};
test("调整台词或移动镜头后复用原画面，修改动作失效对应素材", () => {
  const p = sample(),
    key = shotKey(p, 2);
  p.story.shots[2].line = "换句台词";
  assert.equal(shotKey(p, 2), key);
  p.story.shots.shift();
  assert.equal(shotKey(p, 1), key);
  p.story.shots[1].action = "转身跑向海面";
  assert.notEqual(shotKey(p, 1), key);
});
test("光线和角色变更使旧素材失效", () => {
  const p = sample(),
    key = shotKey(p, 1);
  p.story.scene.light = "日落";
  assert.notEqual(key, shotKey(p, 1));
  const key2 = shotKey(p, 1);
  p.story.hero.look = "黑色皮毛";
  assert.notEqual(key2, shotKey(p, 1));
});
test("拒绝未知推理模式、非法索引、空提示词与越界种子", () => {
  const valid = {
    revision: 1,
    mode: "t2v",
    index: 1,
    prompt: "an orange cat",
    seed: 51,
  };
  assert.deepEqual(request.parse(valid), valid);
  for (const patch of [
    { mode: "shell" },
    { index: -1 },
    { index: 5 },
    { prompt: " " },
    { seed: -1 },
  ]) {
    assert.throws(() => request.parse({ ...valid, ...patch }));
  }
});

test("导演参数限制镜头来源、模型、道具、变化强度", () => {
  const valid = {
    revision: 1,
    index: 2,
    mode: "i2v",
    prompt: "a kitten",
    seed: 0,
    steps: 8,
    hero: 0,
    scene: 1,
    retry: true,
    framing: "detail",
    direction: { action: "run", camera: "push", star: "drift", strength: 0.53 },
  };
  assert.deepEqual(request.parse(valid), valid);
  for (const patch of [
    { hero: "../../etc" },
    { scene: 5 },
    { steps: 16 },
    { redraw: 0.95 },
    { method: "remote" },
    ...[
      { camera: "rotate" },
      { action: "shell" },
      { strength: 1 },
      { star: "other" },
    ].map((x) => ({ direction: { ...valid.direction, ...x } })),
  ]) {
    assert.throws(() => request.parse({ ...valid, ...patch }));
  }
});
