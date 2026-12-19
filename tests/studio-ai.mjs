// Read-only browser check, against a completed project with all five clips.
import { chromium, expect } from "@playwright/test";
import assert from "node:assert/strict";
const port = Number(process.env.STUDIO_PORT || 4716);
const origin = "http://127.0.0.1:" + port;
const entries = await (await fetch(origin + "/api/projects")).json();
const project = entries.find((p) => p.id === process.argv[2]);
assert(project, "请指定已经生成 AI 成片的项目 ID");
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 940 },
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript((id) => {
    localStorage.project = id;
  }, project.id);
  await page.goto(origin);
  const q = (s) => page.locator(s);
  await expect(q("#name")).toHaveText(project.title);
  await q("#ai").click();
  await expect(q("#aiPanel .aiTab")).toHaveCount(5);
  await expect(q("#aiPanel .modelHealth")).toContainText("已就绪");
  await expect(q("#watch")).toBeVisible();
  await expect
    .poll(() => q("#aiPanel video").evaluate((v) => v.duration))
    .toBe(6);
  await expect
    .poll(() => q("#aiPanel img").evaluate((i) => i.naturalWidth))
    .toBe(384);
  await page.screenshot({ path: "output/ai-panel.png" });
  await q(".aiTab").nth(1).click();
  await expect(q(".aiTab.here")).toContainText("02");
  await q("#watch").click();
  await expect
    .poll(() => q(".solo").evaluate((v) => v.duration))
    .toBeCloseTo(30, 1);
  await q("#close").click();
  await q("#export").click();
  const download = q("dialog a").filter({ hasText: "AI 成片" });
  await expect(download).toHaveCount(1);
  const response = await page.request.get(
    origin + (await download.getAttribute("href")),
    { headers: { Range: "bytes=0-99" } },
  );
  expect(response.status()).toBe(206);
  assert.deepEqual(errors, []);
  console.log(
    "PASS AI panel, image, clip, timeline navigation, episode playback and ranged export",
  );
} finally {
  await browser.close();
}
