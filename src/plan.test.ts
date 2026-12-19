import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { validate, vtt, type Plan } from "./plan.ts";
import { draw } from "./art.ts";
const sample = () =>
  JSON.parse(readFileSync("examples/drama-episode.json", "utf8")) as Plan;
test("30秒五镜与三句对白", () => {
  const p = validate(sample());
  assert.equal(p.shots.at(-1)?.frames[1], 720);
  const captions = vtt(p);
  assert.equal(captions.match(/-->/g)?.length, 3);
  assert.match(captions, /00:00:06.500 --> 00:00:10.583/);
});
test("第二句在第156帧烧录且第254帧消失", () => {
  const visible = (f: number) =>
    draw(sample(), f)
      .getContext("2d")
      .getImageData(60, 1070, 600, 75)
      .data.some((v, i) => i % 4 === 0 && v > 190);
  assert.deepEqual([155, 156, 253, 254].map(visible), [
    false,
    true,
    true,
    false,
  ]);
});
for (const [reason, edit] of [
  ["时间轴空洞", (p: Plan) => p.shots[2].frames[0]++],
  ["时间轴重叠", (p: Plan) => p.shots[2].frames[0]--],
  ["镜头重复", (p: Plan) => (p.shots[1].id = "S01")],
  ["对白越界", (p: Plan) => (p.shots[0].line!.until = 150)],
  ["角色不存在", (p: Plan) => (p.shots[3].cast = ["unknown"])],
  ["状态不一致", (p: Plan) => (p.shots[2].stateIn = "断电")],
  ["缺尾帧", (p: Plan) => p.shots[4].frames[1]--],
] as const)
  test("拒绝" + reason, () => {
    const p = sample();
    edit(p);
    assert.throws(() => validate(p));
  });
