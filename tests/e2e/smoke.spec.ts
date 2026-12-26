import { expect, test } from "@playwright/test";
import { play, watchErrors } from "./helpers";

// This file also runs against the live site after every deploy.
test("loads, starts and pauses with no console errors", async ({ page }) => {
  test.setTimeout(150_000);
  const errors = watchErrors(page);
  const build = process.env.EXPECT_BUILD;
  await expect(async () => {
    // Right after a deploy the old page may load once with its files already gone.
    errors.length = 0;
    await page.goto("./");
    if (build) await expect(page.locator("html")).toHaveAttribute("data-build", build, { timeout: 2000 });
  }).toPass({ timeout: 80_000, intervals: [3000] });
  await play(page);
  await page.waitForTimeout(1000);
  await page.keyboard.press("Escape");
  await page.evaluate(() => document.exitPointerLock());
  await expect(page.locator("#overlay-title")).toHaveText("Paused");
  await play(page);
  expect(errors).toEqual([]);
});
