import { expect, test } from "@playwright/test";
import { checkIn, openGate, play, watchErrors } from "./helpers";

test("title, pause, quit, game over and the end of a run", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("./?debug=1&seed=screens");
  const second = page.locator("#overlay-second");
  await expect(page.locator("#overlay-title")).toHaveText("Floor Thirteen");
  await expect(second).toBeHidden();
  await play(page);
  await checkIn(page);

  // Quitting asks first, and resuming forgets the question.
  await page.keyboard.press("Escape");
  await second.click();
  await expect(second).toHaveText("Really leave?");
  await play(page);
  await page.keyboard.press("Escape");
  await expect(second).toHaveText("Go to title menu");
  await second.click();
  await second.click();
  await expect(page.locator("#overlay-title")).toHaveText("Floor Thirteen");

  await play(page);
  const phase = () => page.evaluate(() => (window as any).__game.game.phase);
  await page.evaluate(() => (window as any).__game.game.jumpTo("test-room"));
  await expect.poll(phase, { timeout: 20_000 }).toBe("floor");
  await page.evaluate(() => (window as any).__game.game.timer.reset(0.1));
  await expect(page.locator("#overlay-title")).toHaveText("The doors closed", { timeout: 20_000 });
  await expect(page.locator("#overlay-details")).toContainText("screens");
  await expect(page.locator("#overlay-details")).toContainText("0 of");
  await second.click();
  await expect(page.locator("#overlay-title")).toHaveText("Floor Thirteen");
  await expect(page.locator("#overlay-details")).toBeHidden();

  // On Hard, losing the third floor goes back to the second, in the same run.
  await page.locator('[data-difficulty="hard"]').click();
  await play(page);
  const order = () => page.evaluate(() => (window as any).__game.game.run.map((stop: any) => stop.floor.id).join());
  const before = await order();
  await page.evaluate(() => {
    const { game } = (window as any).__game;
    game.inLobby = false;
    game.cleared = 2;
    game.board();
  });
  await expect.poll(phase, { timeout: 20_000 }).toBe("floor");
  await page.evaluate(() => (window as any).__game.game.timer.reset(0.1));
  await expect(page.locator("#overlay-button")).toHaveText("Go back to floor 2", { timeout: 20_000 });
  await play(page);
  await expect(page.locator("#place")).toHaveText("Floor 2");
  expect(await order()).toBe(before);
  await page.keyboard.press("Escape");
  await second.click();
  await second.click();

  // Clear the last floor of a run.
  await play(page);
  await page.evaluate(() => {
    const { game } = (window as any).__game;
    game.inLobby = false;
    game.cleared = game.run.length - 1;
    game.jumpTo("test-room");
    game.run.length = game.cleared + 1;
  });
  await expect.poll(phase, { timeout: 20_000 }).toBe("floor");
  await page.evaluate(() => (window as any).__game.game.takeCard());
  // The last ride ends on the roof. Walk to the balloon.
  await expect.poll(() => page.evaluate(() => (window as any).__game.game.floor.id), { timeout: 20_000 }).toBe("roof");
  await expect.poll(phase, { timeout: 20_000 }).toBe("floor");
  await expect(page.locator("#timer")).toBeHidden();
  await expect(page.locator("#card")).toBeHidden();
  await openGate(page);
  await page.evaluate(() => (window as any).__game.player.place(0, 0, 10, 0));
  await page.keyboard.down("KeyW");
  await expect(page.locator("#overlay-title")).toHaveText("You checked out", { timeout: 20_000 });
  await page.keyboard.up("KeyW");
  await play(page);
  expect(await phase()).toBe("floor");
  expect(await page.evaluate(() => (window as any).__game.game.inLobby)).toBe(true);
  expect(errors).toEqual([]);
});
