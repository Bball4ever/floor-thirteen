import { expect, test, type Page } from "@playwright/test";
import { checkIn, openGate, play, watchErrors } from "./helpers";

const phaseOf = (page: Page) => () => page.evaluate(() => (window as any).__game.game.phase);

// Three tests, so a slow computer never has to play all of it before the time is up.
test("title, pause, quit and game over", async ({ page }) => {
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
  const phase = phaseOf(page);
  await page.evaluate(() => (window as any).__game.game.jumpTo("test-room"));
  await expect.poll(phase, { timeout: 20_000 }).toBe("floor");
  await page.evaluate(() => (window as any).__game.game.timer.reset(0.1));
  await expect(page.locator("#overlay-title")).toHaveText("The doors closed", { timeout: 20_000 });
  await expect(page.locator("#overlay-details")).toContainText("screens");
  await expect(page.locator("#overlay-details")).toContainText("0 of");
  await second.click();
  await expect(page.locator("#overlay-title")).toHaveText("Floor Thirteen");
  await expect(page.locator("#overlay-details")).toBeHidden();
  expect(errors).toEqual([]);
});

test("on Hard, losing the third floor goes back to the second, in the same run", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("./?debug=1&seed=screens");
  const second = page.locator("#overlay-second");
  const phase = phaseOf(page);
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
  await expect(page.locator("#overlay-title")).toHaveText("Floor Thirteen");
  expect(errors).toEqual([]);
});

test("clearing the last floor of a run leads to the roof, the balloon and a new day", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("./?debug=1&seed=screens");
  const phase = phaseOf(page);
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

test("the scene behind a menu is only drawn now and then", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("./?debug=1&seed=screens");
  await expect(page.locator("#overlay-title")).toHaveText("Floor Thirteen");
  const draws = await page.evaluate(() => new Promise<number>((done) => {
    let count = 0;
    (window as any).__game.scene.onAfterRenderObservable.add(() => count++);
    setTimeout(() => done(count), 2000);
  }));
  expect(draws).toBeGreaterThan(0);
  // Ten a second at most, and a little room for a slow timer.
  expect(draws).toBeLessThan(30);
  expect(errors).toEqual([]);
});
