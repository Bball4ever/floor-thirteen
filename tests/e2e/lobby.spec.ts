import { expect, test } from "@playwright/test";
import { play, watchErrors } from "./helpers";

test("solving the lobby's puzzles gives free perks for the next run", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("./?debug=1&seed=gifts");
  await page.evaluate(() => localStorage.setItem("floor-thirteen/progress", JSON.stringify({ practiced: true })));
  await page.reload();
  await play(page);
  const phase = () => page.evaluate(() => (window as any).__game.game.phase);
  await page.evaluate(() => {
    const { game } = (window as any).__game;
    game.cleared = game.run.length;
    game.board();
  });
  await expect.poll(phase, { timeout: 20_000 }).toBe("floor");

  // Read the guest book, then ring as often as it says.
  await page.evaluate(() => {
    const { game, player } = (window as any).__game;
    game.instance.usables.find((one: any) => one.label === "Read the guest book").use();
    player.place(3.5, 0, 6.4, 0);
    player.pitch = 0.35;
  });
  await expect(page.locator("#notebook b")).toHaveText("The guest book");
  await expect(page.locator("#prompt")).toContainText("Ring the bell");
  const rings: number = await page.evaluate(() => (window as any).__game.game.instance.puzzles.bell.verse.rings);
  for (let i = 1; i <= rings; i++) {
    await page.keyboard.press("KeyE");
    await expect(page.locator("#prompt")).toContainText(`(${i} so far)`);
  }
  await expect(page.locator("#notebook b")).toHaveText("The bell was answered.", { timeout: 10_000 });

  await page.evaluate(() => (window as any).__game.player.place(0, 0, 10, 0));
  await page.keyboard.down("KeyW");
  const details = page.locator("#overlay-details");
  await expect(details).toContainText("1 of 3", { timeout: 20_000 });
  await page.keyboard.up("KeyW");
  await expect(details).toContainText("Thick Skin");
  await page.locator("#perks-button").click();
  await expect(page.locator('[data-perk="thick-skin"]')).toContainText("Free next run");
  await page.locator("#perks-done").click();
  await play(page);
  await expect(page.locator("#line")).toHaveText("From the lobby: Thick Skin.");

  // Still there after a reload, until the run has cleared a floor.
  const gifts = () => page.evaluate(() => JSON.parse(localStorage.getItem("floor-thirteen/progress")!).gifts);
  expect(await gifts()).toEqual(["thick-skin"]);
  await page.evaluate(() => {
    const { game } = (window as any).__game;
    game.cleared = 1;
    game.board();
  });
  expect(await gifts()).toEqual([]);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("floor-thirteen/run")!).gifts)).toEqual(["thick-skin"]);
  expect(errors).toEqual([]);
});
