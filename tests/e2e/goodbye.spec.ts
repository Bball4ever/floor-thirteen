import { expect, test } from "@playwright/test";
import { openGate, play, rideToRoof, watchErrors } from "./helpers";

test("the best ending: everyone in the balloon, and everything found on the end screen", async ({ page }) => {
  test.slow();
  const errors = watchErrors(page);
  await page.goto("./?debug=1&seed=goodbye");
  await play(page);
  await page.evaluate(() => {
    const { game } = (window as any).__game;
    game.metGuest = true;
    for (let floor = 1; floor <= 13; floor++) for (const kind of ["ink", "panel", "cat"]) if ((kind !== "ink" || (floor >= 4 && floor <= 12)) && (kind !== "panel" || floor >= 7)) game.found.add(`${kind}-${floor}`);
  });
  await rideToRoof(page);
  const height = () => page.evaluate(() => (window as any).__game.scene.meshes.find((mesh: any) => mesh.name === "last-guest").getAbsolutePosition().y);
  const before = await height();
  await openGate(page);
  await page.evaluate(() => (window as any).__game.player.place(0, 0, 14.6, 0));
  await page.keyboard.down("KeyW");
  await expect.poll(height, { timeout: 20_000 }).toBeGreaterThan(before + 0.5);
  await page.keyboard.up("KeyW");
  await expect(page.locator("#overlay")).toContainText("Nobody left behind", { timeout: 30_000 });
  await expect(page.locator("#overlay-details")).toContainText("Pages 9 of 9, panels 7 of 7, safes 0 of 13, cat 13 of 13");
  await expect(page.locator("#overlay")).toContainText("The cat came too.");
  // The button is still on the screen, on a Chromebook's too.
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.screenshot({ path: "test-results/goodbye.png" });
  await expect(page.locator("#overlay button:visible").first()).toBeInViewport({ ratio: 1 });
  // In a very short window all of it can still be reached.
  await page.setViewportSize({ width: 1366, height: 480 });
  const card = (await page.locator("#overlay-main").boundingBox())!;
  expect(card.y).toBeGreaterThanOrEqual(0);
  expect(card.y + card.height).toBeLessThanOrEqual(480);
  for (const part of ["#overlay-title", "#overlay-keys"]) {
    await page.locator(part).hover();
    await expect(page.locator(part)).toBeInViewport({ ratio: 1 });
  }
  expect(errors).toEqual([]);
});
