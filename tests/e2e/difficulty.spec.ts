import { expect, test } from "@playwright/test";
import { play, watchErrors } from "./helpers";

test("pick a difficulty on the title, play it, and keep it after a reload", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("./?debug=1&seed=modes");
  const easy = page.locator('[data-difficulty="easy"]');
  await expect(page.locator('[data-difficulty="normal"]')).toHaveAttribute("aria-pressed", "true");
  await easy.click();
  await expect(page.locator("#difficulty-effect")).toContainText("30 more seconds");
  await page.reload();
  await expect(easy).toHaveAttribute("aria-pressed", "true");
  await play(page);
  // Floor 1 starts at 90 seconds, plus 30, plus whatever the floor itself adds.
  expect(await page.evaluate(() => (window as any).__game.game.run[0].seconds)).toBeGreaterThanOrEqual(120);
  await page.keyboard.press("Escape");
  await expect(page.locator("#overlay-title")).toHaveText("Paused");
  await expect(easy).toBeHidden();

  // Switching on the title changes the run that is about to start.
  await page.locator("#overlay-second").click();
  await page.locator("#overlay-second").click();
  await page.locator('[data-difficulty="hard"]').click();
  await expect(page.locator("#difficulty-effect")).toContainText("10 fewer seconds");
  await play(page);
  expect(await page.evaluate(() => (window as any).__game.game.mode.name)).toBe("Hard");
  // No floor in a run ever gets a second rule.
  expect(await page.evaluate(() => (window as any).__game.game.run.map((stop: any) => stop.rules.length))).toEqual(Array(13).fill(0));
  expect(errors).toEqual([]);
});

test("the title still fits a small laptop window", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 560 });
  await page.goto("./");
  const card = (await page.locator("#overlay-main").boundingBox())!;
  expect(card.y).toBeGreaterThanOrEqual(0);
  expect(card.y + card.height).toBeLessThanOrEqual(560);
});
