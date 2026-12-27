import { expect, test } from "@playwright/test";
import { play, watchErrors } from "./helpers";

test("Department Store: a mannequin comes when you look away, and the screen warns you", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("./?debug=1&seed=store");
  // The test room is never part of a run, and the store never opens one.
  const order: string[] = await page.evaluate(() => (window as any).__game.game.run.map((stop: any) => stop.floor.id));
  expect(order).not.toContain("test-room");
  expect(order.indexOf("department-store")).toBeGreaterThan(2);
  await page.evaluate(() => (window as any).__game.game.jumpTo("department-store"));
  await play(page);
  const phase = () => page.evaluate(() => (window as any).__game.game.phase);
  await expect.poll(phase, { timeout: 20_000 }).toBe("floor");
  await expect(page.locator("#riddle")).toHaveText(/^It's rude to stare. Do it anyway.\s+\S/);

  // Turn away from everything in the open cross aisle and wait.
  await page.evaluate(() => (window as any).__game.player.place(2, 0, 3.5, Math.PI));
  await expect
    .poll(() => page.evaluate(() => Number(document.getElementById("near-left")!.style.opacity)), { timeout: 30_000, intervals: [50] })
    .toBeGreaterThan(0.2);
  await expect(page.locator("#pops")).toContainText("-10", { timeout: 20_000 });

  // Kept low so a Chromebook can draw it.
  expect(await page.evaluate(() => (window as any).__game.scene.getActiveMeshes().length)).toBeLessThan(80);
  expect(errors).toEqual([]);
});
