import { expect, test } from "@playwright/test";
import { play } from "./helpers";

test("plays with arrow keys when the browser never allows mouse lock", async ({ page }) => {
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.requestPointerLock = () => Promise.reject(new Error("no"));
  });
  await page.goto("./?debug=1");
  await play(page);
  await page.waitForTimeout(300);
  await expect(page.locator("#overlay")).toBeHidden();
  await page.keyboard.press("Escape");
  await expect(page.locator("#overlay-title")).toHaveText("Paused");
});

test("keeps trying when the browser refuses to lock again right after Esc", async ({ page }) => {
  await page.goto("./?debug=1");
  await play(page);
  await page.evaluate(() => {
    const real = HTMLCanvasElement.prototype.requestPointerLock;
    let refusals = 2;
    HTMLCanvasElement.prototype.requestPointerLock = function () {
      return refusals-- > 0 ? Promise.reject(new Error("too soon")) : real.call(this);
    };
    document.exitPointerLock();
  });
  await expect(page.locator("#overlay-title")).toHaveText("Paused");
  await play(page);
  expect(await page.evaluate(() => document.pointerLockElement !== null)).toBe(true);
});
