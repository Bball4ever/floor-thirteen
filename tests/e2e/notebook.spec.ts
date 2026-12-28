import { expect, test, type Page } from "@playwright/test";
import { play, watchErrors } from "./helpers";

test.use({ viewport: { width: 1100, height: 600 } });

/** Small windows are where the end of a note would get cut off. */
const cutOff = (page: Page) => page.evaluate(() => {
  const book = document.getElementById("notebook")!;
  return book.hidden ? null : book.scrollHeight - book.clientHeight;
});

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("floor-thirteen/progress", JSON.stringify({ practiced: true })));
  await page.goto("./?debug=1&seed=notes");
  await play(page);
});

test("every note fits in the notebook, on every floor", async ({ page }) => {
  const errors = watchErrors(page);
  const floors: string[] = await page.evaluate(() => (window as any).__game.game.run.map((stop: any) => stop.floor.id));
  for (const [i, floor] of floors.entries()) {
    await page.evaluate(([id, seed]) => {
      const { game } = (window as any).__game;
      game.startRun(`notes-${seed}`);
      game.jumpTo(id);
      game.phase = "floor";
      for (const { usable } of game.instance.hunt?.places ?? []) usable.use();
      // Nobody can run out of time while being measured.
      game.timer.frozen = true;
    }, [floor, i] as const);
    await page.waitForTimeout(150);
    expect(await cutOff(page) ?? 0, floor).toBeLessThanOrEqual(0);
  }
  expect(errors).toEqual([]);
});

test("the pages about the manager fit in the notebook, on the roof", async ({ page }) => {
  const errors = watchErrors(page);
  for (let seed = 0; seed < 6; seed++) {
    await page.evaluate((seed) => {
      const { game } = (window as any).__game;
      game.startRun(`pages-${seed}`);
      game.inLobby = false;
      game.cleared = game.run.length;
      game.board();
    }, seed);
    await expect(page.locator("#notebook li")).toHaveCount(12);
    expect(await cutOff(page), `pages ${seed}`).toBeLessThanOrEqual(0);
    const box = (await page.locator("#notebook").boundingBox())!;
    expect(box.y).toBeGreaterThan(300);
  }
  expect(errors).toEqual([]);
});

test("every note fits in the notebook, in the lobby", async ({ page }) => {
  const errors = watchErrors(page);
  for (let seed = 0; seed < 4; seed++) {
    for (const [label, at] of [["Read the guest book", [3.5, 6.3]], ["Look behind the plant", [-4.6, 6]], ["Read yesterday's paper", [-4.6, 9.8]]] as const) {
      await page.evaluate(([seed, label, at]) => {
        const { game, player } = (window as any).__game;
        game.startRun(`lobby-${seed}`, true);
        for (const usable of game.instance.usables.filter((one: any) => one.label === label)) usable.use();
        player.place(at[0], 0, at[1], 0);
      }, [seed, label, at] as const);
      await expect(page.locator("#notebook")).toBeVisible();
      expect(await cutOff(page), label).toBeLessThanOrEqual(0);
    }
  }
  expect(errors).toEqual([]);
});
