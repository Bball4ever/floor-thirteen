import { expect, test } from "@playwright/test";
import { play, watchErrors } from "./helpers";

const phase = () => (window as any).__game.game.phase;
const state = () => (window as any).__game.game.floor.id;

test.describe("someone new", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("learns on the practice floor once, then goes straight to Floor 1", async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto("./?debug=1&seed=new");
    await play(page);
    await expect(page.locator("#place")).toHaveText("Practice");
    await expect.poll(() => page.evaluate(phase), { timeout: 20_000 }).toBe("floor");
    await page.evaluate(() => (window as any).__game.game.takeCard());
    await expect(page.locator("#place")).toHaveText("Floor 1", { timeout: 20_000 });
    await expect(page.locator("#line")).toContainText("That was practice");
    await page.reload();
    await play(page);
    await expect(page.locator("#place")).toHaveText("Floor 1");
    expect(errors).toEqual([]);
  });

  test("gets it again after erasing the save", async ({ page }) => {
    await page.goto("./?debug=1&seed=new");
    await page.evaluate(() => localStorage.setItem("floor-thirteen/progress", '{"floors":5}'));
    await page.reload();
    await page.locator("#settings-button").click();
    await page.locator("#erase-save").click();
    await page.locator("#erase-save").click();
    await page.locator("#settings-done").click();
    await play(page);
    await expect(page.locator("#place")).toHaveText("Practice");
  });
});

test("anyone can pick practice from the title, but not in the middle of a run", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("./?debug=1&seed=again");
  const practice = page.locator("#practice-button");
  await practice.click();
  await expect(page.locator("#overlay")).toBeHidden();
  await expect(page.locator("#place")).toHaveText("Practice");
  await page.keyboard.press("Escape");
  await expect(practice).toBeHidden();
  await page.locator("#overlay-second").click();
  await page.locator("#overlay-second").click();
  await expect(practice).toBeVisible();
  await play(page);
  await expect(page.locator("#place")).toHaveText("Floor 1");
  expect(await page.evaluate(state)).not.toBe("practice");
  expect(errors).toEqual([]);
});
