import { chromium, expect } from "@playwright/test";
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 940 },
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(
    (id) => (localStorage.project = id),
    process.argv[2],
  );
  await page.goto("http://127.0.0.1:" + (process.env.STUDIO_PORT || 4716));
  await page.locator("#ai").click();
  const q = (name) => page.locator('[data-direct="' + name + '"]');
  const tabs = page.locator(".aiTab");
  await tabs.nth(1).click();
  await page.locator(".direct:not(#casting) summary").click();
  await q("hero").selectOption("0");
  await q("camera").selectOption("push");
  await q("star").selectOption("lift");
  await tabs.nth(2).click();
  await tabs.nth(1).click();
  await page.locator(".direct:not(#casting) summary").click();
  await expect(q("hero")).toHaveValue("0");
  await expect(q("camera")).toHaveValue("push");
  await expect(q("star")).toHaveValue("lift");
  await page.screenshot({ path: "output/director-ui.png" });
  let body;
  await page.route("**/ai/run", (route) => {
    body = route.request().postDataJSON();
    return route.fulfill({ json: {}, status: 200 });
  });
  await page.locator("[data-mode=i2v]").click();
  await expect.poll(() => body?.direction?.star).toBe("lift");
  expect(body.direction.camera).toBe("push");
  expect(body.hero).toBeUndefined();
  expect(errors).toEqual([]);
  console.log("PASS 导演设置分镜切换、状态恢复与视频请求");
} finally {
  await browser.close();
}
