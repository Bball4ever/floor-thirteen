import { expect, test, type Page } from "@playwright/test";
import { play } from "./helpers";

const position = (page: Page) =>
  page.evaluate(() => {
    const { player } = (window as any).__game;
    return { ...player.pos, yaw: player.yaw };
  });

test("keys walk, walls stop you, and pausing lets go of held keys", async ({ page }) => {
  await page.goto("./?debug=1");
  await play(page);
  const start = await position(page);
  await page.keyboard.down("KeyW");
  await expect.poll(async () => (await position(page)).z).toBeGreaterThan(start.z + 1);
  // The far wall is at z = 8 and the player is 0.3 wide on each side.
  await expect.poll(async () => (await position(page)).z, { timeout: 30_000 }).toBeCloseTo(7.7, 2);
  await page.keyboard.up("KeyW");

  await page.keyboard.down("ArrowRight");
  await expect.poll(async () => (await position(page)).yaw).toBeGreaterThan(0.5);
  await page.evaluate(() => (window as any).__game.shell.pause());
  const paused = (await position(page)).yaw;
  await play(page);
  await page.waitForTimeout(500);
  expect((await position(page)).yaw).toBeCloseTo(paused, 5);
});
