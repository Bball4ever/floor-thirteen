import { expect, test } from "@playwright/test";
import { play } from "./helpers";

test("still looks with the mouse when the browser never allows mouse lock", async ({ page }) => {
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.requestPointerLock = () => Promise.reject(new Error("no"));
  });
  await page.goto("./?debug=1");
  await play(page);
  await page.waitForTimeout(300);
  await expect(page.locator("#overlay")).toBeHidden();
  const yaw = () => page.evaluate(() => (window as any).__game.player.yaw);
  const before = await yaw();
  await page.mouse.move(300, 300);
  await page.mouse.move(380, 300);
  await expect.poll(yaw).not.toBe(before);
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

test("ignores the fake mouse jump some browsers send as the mouse locks", async ({ page }) => {
  await page.goto("./?debug=1");
  await play(page);
  // Moves the mouse, then reports how far the view turned once a frame has used it.
  const turnAfter = (movementX: number) =>
    page.evaluate(async (x) => {
      const { player } = (window as any).__game;
      const before = player.yaw;
      document.dispatchEvent(new MouseEvent("mousemove", { movementX: x }));
      await new Promise((done) => setTimeout(done, 300));
      return player.yaw - before;
    }, movementX);
  await page.waitForTimeout(400);
  // Real movement turns the view: 100 px at 0.0022 radians each.
  expect(await turnAfter(100)).toBeCloseTo(0.22, 5);

  await page.evaluate(() => (window as any).__game.shell.pause());
  await page.evaluate(() => {
    document.addEventListener("pointerlockchange", () => {
      (window as any).__yaw = (window as any).__game.player.yaw;
      document.dispatchEvent(new MouseEvent("mousemove", { movementX: -480 }));
      setTimeout(() => document.dispatchEvent(new MouseEvent("mousemove", { movementX: -480 })), 60);
    });
  });
  await play(page);
  await page.waitForTimeout(600);
  expect(await page.evaluate(() => (window as any).__game.player.yaw - (window as any).__yaw)).toBe(0);
});
