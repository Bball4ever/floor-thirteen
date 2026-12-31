import { expect, test } from "@playwright/test";
import { watchErrors } from "./helpers";

const NOTE = "This is not the actual game. Only Zane should be on this.";
const game = (page: import("@playwright/test").Page, what: string) => page.evaluate((path) => path.split(".").reduce((at: any, key) => at[key], (window as any).__game), what);

test.use({ viewport: { width: 1100, height: 600 } });

test("the possible rooms have their own door, and say what they are before anything else", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("./?debug=1&seed=rooms");
  await page.locator("#rooms-button").click();
  await expect(page.locator("#rooms-note")).toHaveText(NOTE);
  await expect(page.locator(".room-list")).toBeHidden();
  // Anyone who isn't Zane goes back to the title, and nothing has happened.
  await page.locator("#rooms-back").click();
  await expect(page.locator("#overlay-button")).toHaveText("Play");
  await page.locator("#rooms-button").click();
  await page.locator("#rooms-sure").click();
  await expect(page.locator(".room-list button")).toHaveCount(8);

  await page.locator('[data-room="possible-kitchen"]').click();
  await expect(page.locator("#overlay")).toBeHidden();
  await expect(page.locator("#hud")).toContainText(NOTE);
  expect(await game(page, "game.floor.id")).toBe("possible-kitchen");
  // Pressed from inside the page, a few frames apart: the second one only counts for a few seconds, and a busy computer can take longer than that to pass it on.
  const presses = await page.evaluate(async () => {
    const { game } = (window as any).__game;
    const seen: { phase: string; asked: boolean }[] = [];
    for (let i = 0; i < 2; i++) {
      window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyQ", bubbles: true }));
      window.dispatchEvent(new KeyboardEvent("keyup", { code: "KeyQ", bubbles: true }));
      for (let frame = 0; frame < 3; frame++) await new Promise(requestAnimationFrame);
      seen.push({ phase: game.phase, asked: document.getElementById("hud")!.textContent!.includes("Press it again to leave this room.") });
    }
    return seen;
  });
  // The first one only asks.
  expect(presses[0]).toEqual({ phase: "floor", asked: true });
  expect(presses[1]!.phase).not.toBe("floor");
  await expect(page.locator("#rooms-news")).toContainText("You left the Kitchen", { timeout: 20_000 });
  // Nothing about it is remembered as a run.
  expect(await page.evaluate(() => Object.keys(localStorage).filter((key) => key.includes("run")))).toEqual([]);
  await page.locator("#rooms-back").click();
  await page.locator("#overlay-button").click();
  await expect(page.locator("#overlay")).toBeHidden();
  expect(await game(page, "game.floor.id")).toBe("lobby");
  expect(errors).toEqual([]);
});

test("a possible room can be finished, and says so on the list", async ({ page }) => {
  await page.goto("./?debug=1&seed=rooms");
  await page.locator("#rooms-button").click();
  await page.locator("#rooms-sure").click();
  await page.locator('[data-room="possible-greenhouse"]').click();
  await expect(page.locator("#overlay")).toBeHidden();
  await page.evaluate(() => {
    const { game, player } = (window as any).__game;
    game.takeCard();
    player.place(0, 0, -1.6, 0);
  });
  await expect(page.locator("#rooms-news")).toContainText("Greenhouse: solved.", { timeout: 20_000 });
  await expect(page.locator('[data-room="possible-greenhouse"]')).toContainText("✓");
});

test("every note in the possible rooms fits in the notebook", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("./?debug=1&seed=notes");
  await page.locator("#rooms-button").click();
  await page.locator("#rooms-sure").click();
  const rooms = await page.locator(".room-list button").evaluateAll((all) => all.map((one) => (one as HTMLElement).dataset.room!));
  for (const room of rooms) {
    if (!(await page.locator("#rooms").isVisible())) {
      await page.evaluate(() => {
        const { game, player } = (window as any).__game;
        player.place(0, 0, -1.6, 0);
        game.takeCard();
      });
      await expect(page.locator("#rooms")).toBeVisible({ timeout: 20_000 });
    }
    await page.locator(`[data-room="${room}"]`).click();
    await expect(page.locator("#overlay")).toBeHidden();
    const { length } = await page.evaluate(() => (window as any).__game.game.instance.rooms);
    for (let at = 0; at < length; at++) {
      const title = await page.evaluate((at) => {
        const { game } = (window as any).__game;
        // Finished some other way: only what is written matters here.
        if (at) Object.defineProperty(game.instance.rooms[at - 1], "done", { get: () => true });
        game.protection = 1000;
        return game.instance.rooms[at].notebook.title;
      }, at);
      await expect(page.locator("#notebook")).toContainText(title);
      expect(await page.evaluate(() => {
        const book = document.getElementById("notebook")!;
        return book.scrollHeight - book.clientHeight;
      }), `${room}: ${title}`).toBeLessThanOrEqual(0);
    }
  }
  expect(errors).toEqual([]);
});
