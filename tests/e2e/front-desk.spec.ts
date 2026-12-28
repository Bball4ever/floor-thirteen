import { expect, test } from "@playwright/test";
import { play, watchErrors } from "./helpers";

test("on Easy, H buys a hint, and only out on a floor", async ({ page }) => {
  const errors = watchErrors(page);
  await page.addInitScript(() => localStorage.setItem("floor-thirteen/progress", JSON.stringify({ practiced: true, difficulty: "easy" })));
  await page.goto("./?debug=1&seed=desk");
  await play(page);
  await expect(page.locator("#desk")).toBeHidden();
  await page.evaluate(() => (window as any).__game.game.jumpTo("upside-down"));
  await expect(page.locator("#desk span")).toHaveText("H  Ask the front desk (-5)", { timeout: 20_000 });
  await page.keyboard.press("KeyH");
  await expect(page.locator("#desk p")).toHaveText("2 still hidden. Anything you can open or move might have one.");
  await expect(page.locator("#desk span")).toHaveText("H  Ask again (-10)");
  // Out of the way of whatever they are looking at.
  const box = (await page.locator("#desk").boundingBox())!;
  const { width, height } = page.viewportSize()!;
  expect(box.x > width * 0.6 && box.y > height * 0.6).toBe(true);
  expect(errors).toEqual([]);
});
