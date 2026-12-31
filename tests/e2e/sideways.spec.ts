import { expect, test } from "@playwright/test";
import { play, watchErrors } from "./helpers";

test("looking down while gravity flips never leaves the view sideways", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("./?debug=1&seed=sideways");
  await play(page);
  await page.evaluate(() => {
    const { game } = (window as any).__game;
    // The one floor that can still be turned over.
    game.jumpTo("copycat", game.parts.rules.filter((rule: any) => rule.id === "gravity-flip"));
    game.timer.frozen = true;
  });
  await expect.poll(() => page.evaluate(() => (window as any).__game.game.phase), { timeout: 15_000 }).toBe("floor");

  /** Stands on a safe spot looking down, flips, waits for the roll to finish, then turns. Returns the lean in degrees. */
  const leanAfter = async (way: 1 | -1): Promise<number> => {
    await page.evaluate((direction) => {
      const { game, player } = (window as any).__game;
      game.protection = 1000;
      if (direction < 0) player.place(0, 0, 3, 0);
      player.pitch = 0.8;
      game.live[0].left = 9;
      game.live[0].direction = direction;
    }, way);
    await expect.poll(() => page.evaluate(() => (window as any).__game.player.tilt)).toBe(way > 0 ? 0 : 1);
    return page.evaluate(async () => {
      const { player, scene } = (window as any).__game;
      // Let the finished roll be drawn before turning.
      const drawn = () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
      await drawn();
      [player.yaw, player.pitch] = [Math.PI / 2, 0];
      await drawn();
      const { m } = scene.activeCamera.getViewMatrix();
      return Math.abs((Math.atan2(m[4], m[5]) * 180) / Math.PI);
    });
  };
  expect(await leanAfter(-1)).toBeCloseTo(180, 0);
  expect(await leanAfter(1)).toBeCloseTo(0, 0);
  expect(errors).toEqual([]);
});
