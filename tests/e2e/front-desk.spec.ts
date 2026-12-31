import { expect, test } from "@playwright/test";
import { play, watchErrors } from "./helpers";

test("on Easy, H buys a hint, and only out on a floor", async ({ page }) => {
  const errors = watchErrors(page);
  await page.addInitScript(() => localStorage.setItem("floor-thirteen/progress", JSON.stringify({ practiced: true, difficulty: "easy" })));
  await page.goto("./?debug=1&seed=desk");
  await play(page);
  await expect(page.locator("#desk")).toBeHidden();
  // Free while there is no clock, on the first two floors.
  await page.evaluate(() => (window as any).__game.game.jumpTo("staff-only"));
  await expect(page.locator("#desk span")).toHaveText("H  Ask the front desk (free)", { timeout: 20_000 });
  await page.evaluate(() => {
    const { game } = (window as any).__game;
    game.cleared = 2;
    game.jumpTo("staff-only");
  });
  await expect(page.locator("#desk span")).toHaveText("H  Ask the front desk (-5)", { timeout: 20_000 });
  await page.keyboard.press("KeyH");
  await expect(page.locator("#desk p")).toHaveText("Two the same, side by side? The ones at both ends are the other kind.");
  await expect(page.locator("#desk span")).toHaveText("H  Ask again (-10)");
  // Out of the way of whatever they are looking at.
  const box = (await page.locator("#desk").boundingBox())!;
  const { width, height } = page.viewportSize()!;
  expect(box.x > width * 0.6 && box.y > height * 0.6).toBe(true);
  expect(errors).toEqual([]);
});
