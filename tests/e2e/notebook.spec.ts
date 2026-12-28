import { expect, test } from "@playwright/test";
import { play, watchErrors } from "./helpers";

test.use({ viewport: { width: 1100, height: 600 } });

/** Small windows are where the end of a note would get cut off. */
test("every note fits in the notebook, on every floor, between floors and in the lobby", async ({ page }) => {
  test.setTimeout(120_000);
  const errors = watchErrors(page);
  await page.goto("./?debug=1&seed=notes");
  await page.evaluate(() => localStorage.setItem("floor-thirteen/progress", JSON.stringify({ practiced: true })));
  await page.reload();
  await play(page);
  const cutOff = () => page.evaluate(() => {
    const book = document.getElementById("notebook")!;
    return book.hidden ? null : book.scrollHeight - book.clientHeight;
  });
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
    expect(await cutOff() ?? 0, floor).toBeLessThanOrEqual(0);
  }
  for (let seed = 0; seed < 6; seed++) {
    await page.evaluate((seed) => {
      const { game } = (window as any).__game;
      game.startRun(`pages-${seed}`);
      game.cleared = game.run.length;
      game.board();
    }, seed);
    await expect(page.locator("#notebook li")).toHaveCount(12);
    expect(await cutOff(), `pages ${seed}`).toBeLessThanOrEqual(0);
    const box = (await page.locator("#notebook").boundingBox())!;
    expect(box.y).toBeGreaterThan(300);
  }
  expect(errors).toEqual([]);
});
