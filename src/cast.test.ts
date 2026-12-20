import { test } from "node:test";
import assert from "node:assert/strict";
import {
  mkdtempSync,
  readFileSync,
  writeFileSync,
  rmSync,
  mkdirSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { randomUUID } from "node:crypto";
import { join } from "node:path";

test("跨项目角色引用不受镜头覆盖影响，拒绝越界及过期请求", async (t) => {
  const before = process.env.STUDIO_ROOT;
  const dir = mkdtempSync(join(tmpdir(), "drama-cast-"));
  process.env.STUDIO_ROOT = dir;
  t.after(() => {
    if (before === undefined) delete process.env.STUDIO_ROOT;
    else process.env.STUDIO_ROOT = before;
    rmSync(dir, { recursive: true, force: true });
  });
  const { save } = await import("./projects.ts");
  const { cast, cardPath, capture, viewsRequest } = await import("./cast.ts");
  const { slot, request } = await import("./ai-assets.ts");
  const data = JSON.parse(readFileSync("examples/studio.json", "utf8"));
  const project = save({ prompt: data.prompt, story: data.bible.story });
  const input = { revision: 1, index: 0, name: "阿橙", angle: "portrait" };
  assert.throws(() => capture(project, input));
  const source = slot(project, 0);
  const id = randomUUID();
  mkdirSync(source + "/" + id, { recursive: true });
  const image = source + "/" + id + "/keyframe.png";
  writeFileSync(image, "original");
  writeFileSync(
    source + "/current.json",
    JSON.stringify({ image: { id, prompt: "cat" } }),
  );
  const first = capture(project, input);
  writeFileSync(image, "new");
  const second = capture(project, {
    ...input,
    angle: "side",
    parent: first.id,
  });
  assert.equal(second.parent, first.id);
  assert.equal(
    readFileSync(cardPath(first.id) + "/portrait.png", "utf8"),
    "original",
  );
  assert.equal(cast().length, 2);
  assert.throws(() => capture(project, { ...input, revision: 2 }));
  assert.throws(() => cardPath("../draft"));
  assert.throws(() =>
    viewsRequest.parse({
      portrait: first.id,
      scale: 9,
      prompt: "cat",
      seed: 2,
    }),
  );
  const spec = {
    revision: 1,
    mode: "i2v",
    index: 0,
    seed: 0,
    prompt: "a person",
    pose: "wave",
    poseScale: 0.9,
    multiPose: true,
  };
  assert.deepEqual(request.parse(spec), spec);
  for (const patch of [
    { portrait: "../../" },
    { pose: "arbitrary" },
    { poseScale: 3 },
    { adapterScale: 0 },
  ])
    assert.throws(() => request.parse({ ...spec, ...patch }));
});
