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

for (const delay of [60, 400, 900]) test(`ignores the fake mouse jump some browsers send as the mouse locks, delivered after ${delay} ms`, async ({ page }) => {
  await page.goto("./?debug=1");
  await play(page);
  // Moves the mouse, then reports how far the view turned once a frame has used it.
  const turnAfter = (movementX: number) =>
    page.evaluate(async (x) => {
      const { player, scene } = (window as any).__game;
      const before = player.yaw;
      document.dispatchEvent(new MouseEvent("mousemove", { movementX: x }));
      // A real frame, however long it takes. A slow computer can need more than any fixed wait.
      await new Promise<void>((done) => scene.onAfterRenderObservable.addOnce(() => done()));
      return player.yaw - before;
    }, movementX);
  await page.waitForTimeout(400);
  // Real movement turns the view: 100 px at 0.0022 radians each.
  expect(await turnAfter(100)).toBeCloseTo(0.22, 5);

  await page.evaluate((ms) => {
    (window as any).__delay = ms;
    (window as any).__game.shell.pause();
  }, delay);
  await page.evaluate(() => {
    document.addEventListener("pointerlockchange", () => {
      (window as any).__yaw = (window as any).__game.player.yaw;
      document.dispatchEvent(new MouseEvent("mousemove", { movementX: -480 }));
      // On a slow computer the browser's own jump has come more than 400 ms after the lock.
      setTimeout(() => document.dispatchEvent(new MouseEvent("mousemove", { movementX: -480 })), (window as any).__delay);
    });
  });
  await play(page);
  await page.waitForTimeout(delay + 400);
  expect(await page.evaluate(() => (window as any).__game.player.yaw - (window as any).__yaw)).toBe(0);
  // Real movement still counts right after it.
  expect(await turnAfter(100)).toBeCloseTo(0.22, 5);
});
