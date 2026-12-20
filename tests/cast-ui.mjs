import { chromium, expect } from "@playwright/test";
import assert from "node:assert/strict";
const port = Number(process.env.STUDIO_PORT);
assert(port > 1024 && port !== 4716, "请指定隔离服务");
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 960 },
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(
    (id) => (localStorage.project = id),
    process.argv[2],
  );
  await page.goto("http://127.0.0.1:" + port);
  const q = (s) => page.locator(s);
  await q("#ai").click();
  await q("#casting summary").click();
  await q("#castName").fill("阿橙");
  const posted = page.waitForResponse((r) => r.url().endsWith("/cast"));
  await q("#capture").click();
  const res = await posted;
  assert.equal(res.status(), 200);
  const { id } = await res.json();
  await q("#casting summary").click();
  const c = q('[data-card="' + id + '"]');
  await expect
    .poll(() => c.locator("img").evaluate((e) => e.naturalWidth))
    .toBe(384);
  await c.click();
  await expect(c).toHaveAttribute("aria-pressed", "true");
  await page.screenshot({ path: "output/m4/cast-ui.png" });
  await q(".aiTab").nth(1).click();
  await q(".aiTab").nth(0).click();
  await expect(q("[data-direct=portrait]")).toHaveValue(id);
  let body;
  await page.route("**/ai/run", (r) => {
    body = r.request().postDataJSON();
    return r.fulfill({ json: {} });
  });
  await q("[data-mode=image]").click();
  await expect.poll(() => body?.portrait).toBe(id);
  await q("#review").click();
  await expect(q(".audit").filter({ hasText: "主体 ·" })).toBeVisible({
    timeout: 200000,
  });
  assert.deepEqual(errors, []);
  console.log("PASS 角色入库、复用、浏览器切换、独立引用和本机视觉复核");
} finally {
  await browser.close();
}
