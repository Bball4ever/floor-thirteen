import { expect, test } from "@playwright/test";
import { play, watchErrors } from "./helpers";

test("the second win ends somewhere else", async ({ page }) => {
  const errors = watchErrors(page);
  await page.addInitScript(() => localStorage.setItem("floor-thirteen/progress", '{"floors":13,"wins":1}'));
  await page.goto("./?debug=1&seed=again");
  await play(page);
  await page.evaluate(() => {
    const { game } = (window as any).__game;
    game.cleared = game.run.length;
    game.board();
  });
  await expect(page.locator("#place")).toHaveText("Lobby");
  await expect.poll(() => page.evaluate(() => (window as any).__game.game.phase), { timeout: 20_000 }).toBe("floor");
  expect(await page.evaluate(() => (window as any).__game.game.floor.id)).toBe("night-lobby");
  await page.evaluate(() => (window as any).__game.player.place(0, 0, 18, 0));
  await page.keyboard.down("KeyW");
  await expect(page.locator("#overlay-title")).toHaveText("You got the job", { timeout: 20_000 });
  await page.keyboard.up("KeyW");
  expect(errors).toEqual([]);
});
