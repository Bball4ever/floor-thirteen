import { expect, test, type Page } from "@playwright/test";
import { play, watchErrors } from "./helpers";

const read = (page: Page, path: string) =>
  page.evaluate((p) => p.split(".").reduce((o: any, k) => o[k], (window as any).__game), path);

/** Skips the ride and waits for the doors to finish opening. */
async function openFloor(page: Page, id = "test-room"): Promise<void> {
  await page.evaluate((floor) => (window as any).__game.game.jumpTo(floor), id);
  await expect.poll(() => read(page, "game.phase"), { timeout: 20_000 }).toBe("floor");
}

test("clear a floor with the real keys, then lose the next one and try again", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("./?debug=1&seed=browser");
  await play(page);
  await openFloor(page);
  await expect(page.locator("#riddle")).toBeVisible();

  // Stand in front of the card, looking slightly down at it.
  await page.evaluate(() => {
    const { game, player } = (window as any).__game;
    player.place(game.cardSpot.x, 0, game.cardSpot.z - 1.2, 0);
    player.pitch = 0.2;
  });
  await expect(page.locator("#prompt")).toContainText("Take keycard");
  await page.keyboard.press("KeyE");
  await expect(page.locator("#card")).toHaveClass("on");

  await page.evaluate(() => (window as any).__game.player.place(0, 0, 1, 0));
  await page.keyboard.down("KeyS");
  await expect.poll(() => read(page, "game.cleared"), { timeout: 20_000 }).toBe(1);
  await page.keyboard.up("KeyS");
  await expect(page.locator("#card")).not.toHaveClass("on");

  await openFloor(page);
  await page.evaluate(() => (window as any).__game.game.timer.reset(2));
  await expect(page.locator("#timer")).toHaveClass("urgent");
  await expect(page.locator("#overlay-title")).toHaveText("The doors closed", { timeout: 20_000 });
  await play(page);
  expect(await read(page, "game.phase")).toBe("ride");
  // A debug jump starts the same floor again. screens.spec.ts loses a normal one.
  expect(await read(page, "game.cleared")).toBe(1);
  expect(errors).toEqual([]);
});

test("timer and riddle stay visible and clear of the middle of the screen", async ({ page }) => {
  await page.goto("./?debug=1");
  await play(page);
  await openFloor(page);
  for (const size of [{ width: 1366, height: 768 }, { width: 640, height: 400 }]) {
    await page.setViewportSize(size);
    // Three lines is the most a riddle can ever take.
    const longest = "The most dangerous word here is \"hey.\"\nMaintenance knows about the lights. Maintenance is scared.\nSomeone here really admires your footsteps.";
    const box = await page.evaluate((text) => {
      const riddle = document.getElementById("riddle")!;
      const before = riddle.textContent;
      // The largest size the settings menu allows.
      document.getElementById("read")!.style.setProperty("--size", "1.5");
      riddle.textContent = text;
      const box = riddle.getBoundingClientRect();
      riddle.textContent = before;
      return { right: box.right, bottom: box.bottom };
    }, longest);
    // It sits in the top left corner now, so it stays to the side of the middle, however long it gets.
    expect(box.right).toBeLessThan(size.width * 0.42);
    expect(box.bottom).toBeLessThan(size.height * 0.8);
    for (const id of ["#timer", "#riddle", "#card"]) await expect(page.locator(id)).toBeInViewport({ ratio: 1 });
  }
});

test("debug menu jumps, freezes the timer and takes hits", async ({ page }) => {
  await page.goto("./?debug=1");
  await page.locator("#debug select").selectOption("test-room");
  await page.getByText("Go to floor").click();
  await page.getByText("Freeze timer").click();
  await play(page);
  await expect.poll(() => read(page, "game.phase"), { timeout: 20_000 }).toBe("floor");
  await page.waitForTimeout(1500);
  expect(await read(page, "game.timer.left")).toBe(90);
  await expect(page.locator("#debug")).toContainText("FPS");
});

test("debug hit and keycard buttons work, and the lost time shows", async ({ page }) => {
  await page.goto("./?debug=1");
  await play(page);
  await openFloor(page);
  // The first 4 seconds are safe, so wait them out away from the doorway.
  await page.evaluate(() => (window as any).__game.player.place(0, 0, 9, 0));
  await expect.poll(() => read(page, "game.timer.left"), { timeout: 30_000 }).toBeLessThan(85);
  const before = await read(page, "game.timer.left");
  const press = (label: string) =>
    page.evaluate((text) => {
      for (const button of document.querySelectorAll<HTMLElement>("#debug button")) if (button.textContent === text) button.click();
    }, label);
  await press("Give keycard");
  await expect(page.locator("#card")).toHaveClass("on");
  await press("Hit me");
  await expect(page.locator("#pops")).toContainText("-5");
  // A hit costs you the card too.
  await expect(page.locator("#card")).not.toHaveClass("on");
  expect(await read(page, "game.timer.left")).toBeLessThanOrEqual(before - 5);
  expect(await read(page, "player.pos.z")).toBeCloseTo(-0.1, 1);
});

test("jumping between floors leaves no textures, materials or page listeners behind", async ({ page }) => {
  await page.addInitScript(() => {
    (window as any).__listeners = 0;
    for (const target of [window, document]) {
      const add = target.addEventListener.bind(target);
      const remove = target.removeEventListener.bind(target);
      target.addEventListener = (...args: any[]) => ((window as any).__listeners++, (add as any)(...args));
      target.removeEventListener = (...args: any[]) => ((window as any).__listeners--, (remove as any)(...args));
    }
  });
  await page.goto("./?debug=1");
  const counts = await page.evaluate(async () => {
    const { game, scene } = (window as any).__game;
    const seen = [];
    for (let i = 0; i < 4; i++) {
      game.jumpTo(game.run[0].floor.id);
      await new Promise((done) => setTimeout(done, 200));
      seen.push([scene.textures.length, scene.materials.length, scene.meshes.length, (window as any).__listeners].join());
    }
    return seen;
  });
  expect(new Set(counts).size).toBe(1);
});
