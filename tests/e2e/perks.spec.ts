import { expect, test, type Page } from "@playwright/test";
import { checkIn, play, watchErrors } from "./helpers";

const SAVE = "floor-thirteen/progress";
const saved = (page: Page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? "null"), SAVE);

test("unlock a perk by playing, wear it, keep it after a reload, and reset the save", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("./?debug=1&seed=perks");
  await page.evaluate((key) => localStorage.setItem(key, JSON.stringify({ floors: 2, wins: 0, equipped: [] })), SAVE);
  await page.reload();
  const shoes = page.locator('[data-perk="good-shoes"]');
  const open = page.locator("#perks-button");
  await open.click();
  await expect(shoes).toBeDisabled();
  await expect(shoes).toContainText("1 more floor");
  await page.locator("#perks-done").click();

  // The third floor cleared unlocks the first perk.
  await play(page);
  await checkIn(page);
  const phase = () => page.evaluate(() => (window as any).__game.game.phase);
  await expect.poll(phase, { timeout: 20_000 }).toBe("floor");
  await page.evaluate(() => (window as any).__game.game.takeCard());
  await expect(page.locator("#line")).toContainText("New perk: Good Shoes", { timeout: 20_000 });
  expect(await saved(page)).toMatchObject({ floors: 3 });

  // Perks can't be changed in the middle of a run.
  await page.keyboard.press("Escape");
  await expect(open).toBeHidden();
  await page.locator("#overlay-second").click();
  await page.locator("#overlay-second").click();
  await open.click();
  await shoes.click();
  await expect(shoes).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("Escape");
  await expect(open).toHaveText("Perks: Good Shoes");
  await page.reload();
  await expect(open).toHaveText("Perks: Good Shoes");
  await play(page);
  await expect.poll(() => page.evaluate(() => (window as any).__game.player.haste)).toBeGreaterThan(1);

  // Resetting asks first, and leaves the settings alone.
  await page.keyboard.press("Escape");
  // Not in the middle of a run, though.
  await page.locator("#settings-button").click();
  await expect(page.locator("#erase-save")).toBeHidden();
  await page.locator("#settings-done").click();
  await page.locator("#overlay-second").click();
  await page.locator("#overlay-second").click();
  await page.locator("#settings-button").click();
  await page.locator('[name="volume"]').fill("0.5");
  const erase = page.locator("#erase-save");
  await erase.click();
  await expect(erase).toHaveText("Erase everything?");
  expect(await saved(page)).toMatchObject({ floors: 3 });
  await erase.click();
  expect(await saved(page)).toEqual({ floors: 0, wins: 0, equipped: [], gifts: [], practiced: false, difficulty: "normal" });
  await expect(page.locator('[name="volume"]')).toHaveValue("0.5");
  await page.locator("#settings-done").click();
  await expect(open).toHaveText("Perks");
  expect(errors).toEqual([]);
});

test("skip a floor with the key", async ({ page }) => {
  const errors = watchErrors(page);
  await page.addInitScript((key) => localStorage.setItem(key, JSON.stringify({ floors: 70, wins: 1, equipped: ["good-eyes", "wrong-floor"] })), SAVE);
  await page.goto("./?debug=1&seed=skip");
  await play(page);
  await checkIn(page);
  await expect(page.locator("#prompt")).toHaveText("Q  Skip this floor", { timeout: 20_000 });
  await page.keyboard.press("KeyQ");
  await expect(page.locator("#place")).toHaveText("Floor 2", { timeout: 20_000 });
  expect(await saved(page)).toMatchObject({ floors: 70 });
  expect(errors).toEqual([]);
});

test("a second tab adds to the same total instead of overwriting it", async ({ context }) => {
  const [first, second] = [await context.newPage(), await context.newPage()];
  for (const page of [first, second]) await page.goto("./?debug=1");
  for (const page of [first, second]) {
    await page.locator("#debug button", { hasText: "Add 10 floors to save" }).dispatchEvent("click");
  }
  const saved = await second.evaluate(() => JSON.parse(localStorage.getItem("floor-thirteen/progress")!).floors);
  expect(saved).toBe(20);
});
