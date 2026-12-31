import { expect, test } from "@playwright/test";
import { play, rideToRoof, watchErrors } from "./helpers";

test("a run survives closing the page, until it's erased", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("./?debug=1");
  const main = page.locator("#overlay-button");
  const fresh = page.locator("#fresh-button");
  await expect(main).toHaveText("Play");
  await expect(fresh).toBeHidden();
  await play(page);
  const order = () => page.evaluate(() => (window as any).__game.game.run.map((stop: any) => stop.floor.id).join());
  const before = await order();
  await page.evaluate(() => {
    const { game } = (window as any).__game;
    game.inLobby = false;
    game.cleared = 4;
    game.board();
  });

  await page.reload();
  await expect(main).toHaveText("Continue");
  await expect(page.locator("#overlay-text")).toContainText("Floor 5");
  await play(page);
  await expect(page.locator("#place")).toHaveText("Floor 5");
  expect(await order()).toBe(before);

  // The clock is where it was, also after closing the page.
  await expect.poll(() => page.evaluate(() => (window as any).__game.game.phase), { timeout: 20_000 }).toBe("floor");
  await page.evaluate(() => (window as any).__game.game.timer.reset(33.5));
  await page.reload();
  await expect(page.locator("#overlay-text")).toContainText(/Floor 5 is still waiting, with 3[0-4] seconds/);
  await play(page);
  expect(await page.evaluate(() => (window as any).__game.game.timer.left)).toBeLessThanOrEqual(33.5);

  // Starting something new doesn't throw it away yet.
  await page.keyboard.press("Escape");
  await page.locator("#overlay-second").click();
  await page.locator("#overlay-second").click();
  await expect(main).toHaveText("Continue");
  await fresh.click();
  await expect(page.locator("#overlay")).toBeHidden();
  await expect.poll(order).not.toBe(before);
  await page.reload();
  await expect(main).toHaveText("Continue");

  // Erasing everything does.
  await page.locator("#settings-button").click();
  await page.getByRole("button", { name: "Reset whole game" }).click();
  await page.getByRole("button", { name: "Erase everything?" }).click();
  await page.getByRole("button", { name: "Done" }).click();
  await expect(main).toHaveText("Play");
  await expect(fresh).toBeHidden();
  expect(errors).toEqual([]);
});

test("what is solved on the roof stays solved after closing the page", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("./?debug=1&seed=roof");
  await play(page);
  await rideToRoof(page);
  const at = () => page.evaluate(() => (window as any).__game.game.instance.escape.trail.at);
  await expect.poll(() => page.evaluate(() => {
    const { trail } = (window as any).__game.game.instance.escape;
    if (trail.at < 3) trail.step?.use();
    return trail.at;
  }), { timeout: 30_000, intervals: [100] }).toBe(3);
  await page.reload();
  await expect(page.locator("#overlay-text")).toContainText("The roof is still waiting, and remembers what you solved");
  await play(page);
  expect(await at()).toBe(3);
  expect(errors).toEqual([]);
});
