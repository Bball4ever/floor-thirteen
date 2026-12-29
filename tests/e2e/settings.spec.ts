import { expect, test, type Page } from "@playwright/test";
import { play, watchErrors } from "./helpers";

const keyButton = (page: Page, action: string) => page.locator(`[data-action="${action}"]`);
const player = (page: Page) =>
  page.evaluate(() => {
    const { player } = (window as any).__game;
    return { ...player.pos, yaw: player.yaw };
  });

test("changed keys work in the game, show on screen and survive a reload", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("./?debug=1");
  await page.locator("#settings-button").click();
  await keyButton(page, "back").click();
  await expect(keyButton(page, "back")).toHaveText("Press a key");
  await page.keyboard.press("KeyJ");
  await expect(keyButton(page, "back")).toHaveText("J");
  // Space must be taken as the answer, not as another click on the button.
  await keyButton(page, "interact").click();
  await page.keyboard.press("Space");
  await expect(keyButton(page, "interact")).toHaveText("Space");
  await expect(keyButton(page, "jump")).toHaveText("E");
  await expect(page.locator("#key-note")).toHaveText("Jump is now E.");
  await page.locator("#settings-done").click();
  await expect(page.locator("#overlay-keys")).toContainText("Space interact");

  await page.reload();
  await expect(page.locator("#overlay-keys")).toContainText("Space interact");
  await play(page);
  const start = await player(page);
  await page.keyboard.down("KeyS");
  await page.waitForTimeout(500);
  await page.keyboard.up("KeyS");
  expect((await player(page)).z).toBeCloseTo(start.z, 3);
  await page.keyboard.down("KeyJ");
  // A run starts facing the elevator, so backward is toward the front doors.
  await expect.poll(async () => (await player(page)).z).toBeGreaterThan(start.z + 0.3);
  await page.keyboard.up("KeyJ");

  await page.evaluate(() => {
    const { game } = (window as any).__game;
    game.jumpTo("test-room");
  });
  await expect.poll(() => page.evaluate(() => (window as any).__game.game.phase), { timeout: 20_000 }).toBe("floor");
  await page.evaluate(() => {
    const { game, player } = (window as any).__game;
    player.place(game.cardSpot.x, 0, game.cardSpot.z - 1.2, 0);
    player.pitch = 0.2;
  });
  await expect(page.locator("#prompt")).toHaveText("Space  Take keycard");
  await page.keyboard.press("Space");
  await expect(page.locator("#card")).toHaveClass("on");
  expect(errors).toEqual([]);
});

test("Esc cancels a key change, then leaves settings, and reserved keys are refused", async ({ page }) => {
  await page.goto("./");
  await page.locator("#settings-button").click();
  await keyButton(page, "jump").click();
  await page.keyboard.press("F9");
  await expect(page.locator("#key-note")).toHaveText("The browser needs that key. Try another.");
  await page.keyboard.press("Escape");
  await expect(keyButton(page, "jump")).toHaveText("Space");
  await expect(page.locator("#settings")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator("#settings")).toBeHidden();
  await expect(page.locator("#overlay-button")).toBeVisible();
});

test("sliders and the switch take effect from the pause menu, and reset asks first", async ({ page }) => {
  await page.goto("./?debug=1");
  await play(page);
  await page.keyboard.press("Escape");
  await expect(page.locator("#overlay-title")).toHaveText("Paused");
  await page.locator("#settings-button").click();

  const size = () => page.evaluate(() => parseFloat(getComputedStyle(document.getElementById("riddle")!).fontSize));
  const before = await size();
  await page.locator('[name="riddleSize"]').fill("1.5");
  expect(await size()).toBeCloseTo(before * 1.5, 1);
  await page.locator('[name="volume"]').fill("0");
  expect(await page.evaluate(() => (window as any).__game.sound.master.gain.value)).toBe(0);
  await page.locator('[name="reducedMotion"]').check();
  await expect(page.locator("#hud")).toHaveClass("reduced");

  // Twice the sensitivity turns twice as far: 100 px at 0.0022 x 2.
  await page.locator('[name="sensitivity"]').fill("2");
  await page.locator("#settings-done").click();
  await play(page);
  await page.waitForTimeout(400);
  const yaw = (await player(page)).yaw;
  await page.evaluate(() => document.dispatchEvent(new MouseEvent("mousemove", { movementX: 100 })));
  await expect.poll(async () => (await player(page)).yaw - yaw).toBeCloseTo(0.44, 5);

  await page.evaluate(() => (window as any).__game.shell.pause());
  await page.locator("#settings-button").click();
  await page.getByText("Reset settings").click();
  await expect(page.locator('[name="volume"]')).toHaveValue("0");
  await page.getByText("Really reset?").click();
  await expect(page.locator('[name="volume"]')).toHaveValue("0.8");
  await expect(page.locator("#hud")).not.toHaveClass("reduced");
});

test("settings fit on a small screen", async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 400 });
  await page.goto("./");
  await page.locator("#settings-button").click();
  const fits = await page.locator("#settings").evaluate((element) => {
    const box = element.getBoundingClientRect();
    return box.top >= 0 && box.bottom <= innerHeight && element.scrollWidth <= element.clientWidth;
  });
  expect(fits).toBe(true);
  await page.locator("#settings-done").scrollIntoViewIfNeeded();
  await expect(page.locator("#settings-done")).toBeInViewport({ ratio: 1 });
});

test("holding a key down doesn't press the button again, close the page or confirm a reset", async ({ page }) => {
  await page.goto("./");
  await page.locator("#settings-button").click();
  // A second down with no up is what a held key sends.
  await keyButton(page, "jump").click();
  await page.keyboard.down("Enter");
  await page.keyboard.down("Enter");
  await page.keyboard.up("Enter");
  await expect(keyButton(page, "jump")).toHaveText("Enter");

  await keyButton(page, "jump").click();
  await page.keyboard.down("Escape");
  await page.keyboard.down("Escape");
  await page.keyboard.up("Escape");
  await expect(page.locator("#settings")).toBeVisible();

  await page.getByText("Reset settings").focus();
  await page.keyboard.down("Enter");
  await page.keyboard.down("Enter");
  await page.keyboard.up("Enter");
  await expect(page.getByText("Really reset?")).toBeVisible();
  await expect(keyButton(page, "jump")).toHaveText("Enter");
});

test("sprint keeps going while either Shift is still down", async ({ page }) => {
  await page.goto("./?debug=1");
  await play(page);
  // Counts game frames inside the page, so a slow computer can't drain the bar between readings.
  const staminaAfter = () =>
    page.evaluate(async () => {
      const { player } = (window as any).__game;
      player.restoreStamina();
      for (let i = 0; i < 30; i++) await new Promise(requestAnimationFrame);
      return player.stamina;
    });
  // Walks into the closed doors, which still counts as sprinting.
  await page.keyboard.down("KeyW");
  await page.keyboard.down("ShiftLeft");
  await page.keyboard.down("ShiftRight");
  await page.keyboard.up("ShiftLeft");
  expect(await staminaAfter()).toBeLessThan(0.95);
  await page.keyboard.up("ShiftRight");
  expect(await staminaAfter()).toBe(1);
});

test("reduced motion follows the computer until the player chooses", async ({ page }) => {
  await page.goto("./");
  await page.locator("#settings-button").click();
  await page.locator('[name="volume"]').fill("0.5");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.reload();
  await expect(page.locator("#hud")).toHaveClass("reduced");
  await page.locator("#settings-button").click();
  await page.locator('[name="reducedMotion"]').uncheck();
  await page.reload();
  await expect(page.locator("#hud")).not.toHaveClass("reduced");
});

test("Tab can sprint and Esc can be the pause key", async ({ page }) => {
  await page.goto("./?debug=1&seed=tab");
  await page.locator("#settings-button").click();
  await keyButton(page, "sprint").click();
  await page.keyboard.press("Tab");
  await expect(keyButton(page, "sprint")).toHaveText("Tab");
  await keyButton(page, "pause").click();
  await page.keyboard.press("Escape");
  await expect(keyButton(page, "pause")).toHaveText("Esc");
  await expect(page.locator("#settings")).toBeVisible();
  await page.locator("#settings-done").click();
  await play(page);
  await page.keyboard.down("KeyW");
  await page.keyboard.down("Tab");
  // Tab must reach the game without moving the browser's focus to a button.
  await expect.poll(() => page.evaluate(() => (window as any).__game.player.sprinting)).toBe(true);
  expect(await page.evaluate(() => document.activeElement?.tagName)).not.toBe("BUTTON");
  await page.keyboard.up("Tab");
  await page.keyboard.up("KeyW");
  await page.keyboard.press("Escape");
  await expect(page.locator("#overlay-title")).toHaveText("Paused");
});
