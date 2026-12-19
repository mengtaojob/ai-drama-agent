import { chromium, expect } from "@playwright/test";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "chrome" });
try {
  const p = await browser.newPage({ viewport: { width: 1360, height: 850 } });
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("response", (r) => {
    if (r.status() >= 400) console.log("HTTP", r.status(), r.url());
  });
  const base = "http://127.0.0.1:" + (process.env.STUDIO_PORT || 4716);
  const get = (s) => p.locator(s);
  await p.goto(base);
  await expect(get(".clip")).toHaveCount(5);
  await get("#create").click();
  await get("dialog textarea").fill(
    "清晨，一只白猫在森林里捡到一颗种子，用露水浇灌它，最后开出金色小花。",
  );
  await get("dialog .primary").click();
  await expect(get("#refresh"), { message: "生成新剧本" }).toBeVisible({
    timeout: 370000,
  });
  const read = () =>
    p.evaluate(async () =>
      (await fetch("/api/projects/" + localStorage.project)).json(),
    );
  const initial = await read();
  await get("[data-key=genre]").fill("奇幻");
  await expect(get("#saved")).toHaveText("已保存");
  await get("[data-key=genre]").fill("童话");
  await expect(get("#saved")).toHaveText("已保存");
  assert.equal((await read()).story.genre, "童话");
  console.log("created", initial.id, initial.story.title);
  await get("#script").click();
  await get("fieldset").first().locator("input").fill("是谁留下的小种子？");
  await get("dialog .primary").click();
  await get("#tabs button").nth(1).click();
  await get("[data-key=coat]").selectOption("黄");
  await get("#tabs button").nth(2).click();
  await get("[data-key=light]").selectOption("日落");
  await get(".clip").nth(1).click();
  await get("#next").click();
  await get("#prev").click();
  await expect(get("#saved")).toHaveText("已保存", { timeout: 15000 });
  const before = await read();
  assert.equal(before.story.hero.coat, "黄");
  assert.equal(before.story.scene.light, "日落");
  assert.equal(before.story.shots[0].line, "是谁留下的小种子？");
  await get("#rewrite").click();
  await get("dialog textarea").fill("用露珠特写来表现清晨的光芒");
  await get("dialog .primary").click();
  await expect(get("dialog legend")).toHaveCount(2, { timeout: 370000 });
  await get("dialog .primary").click();
  await expect(get("#saved")).toHaveText("已保存", { timeout: 15000 });
  const after = await read();
  for (let i = 0; i < 5; i++)
    assert.equal(
      JSON.stringify(after.story.shots[i]) ===
        JSON.stringify(before.story.shots[i]),
      i !== 1,
    );
  console.log("single shot OK");
  await get("#clip").click();
  await expect(get("video.solo")).toBeVisible({ timeout: 30000 });
  await expect
    .poll(() => get("video.solo").evaluate((v) => v.duration))
    .toBe(6);
  await get("#close").click();
  await get("#refresh").click();
  await expect(get("article video")).toBeVisible({ timeout: 240000 });
  await get("#play").click();
  await expect
    .poll(() => get("article video").evaluate((v) => v.currentTime))
    .toBeGreaterThan(6);
  await get(".clip").nth(3).click();
  await expect
    .poll(() => get("article video").evaluate((v) => v.currentTime))
    .toBe(18);
  await get("#export").click();
  await expect(get("dialog a")).toHaveCount(3);
  for (const a of await get("dialog a").all())
    expect(
      (await p.request.get(base + (await a.getAttribute("href")))).ok(),
    ).toBeTruthy();
  await get("#close").click();
  await p.reload();
  await expect(get("#name")).toHaveText(initial.story.title);
  assert.deepEqual(errors, []);
  console.log("render, playback, export and reload OK");
} finally {
  await browser.close();
}
