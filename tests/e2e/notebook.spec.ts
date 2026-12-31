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

// In parts, like the floors, because building this many in one go takes a slow computer minutes.
const PARTS = 3;
for (let part = 0; part < PARTS; part++) test(`every note fits in the notebook, on every floor, part ${part + 1} of ${PARTS}`, async ({ page }) => {
  const errors = watchErrors(page);
  const floors: string[] = await page.evaluate(() => (window as any).__game.game.run.map((stop: any) => stop.floor.id));
  expect(floors.length).toBeGreaterThan(PARTS);
  for (const [i, floor] of floors.entries()) {
    if (i % PARTS !== part) continue;
    await page.evaluate(([id, seed]) => {
      const { game } = (window as any).__game;
      game.startRun(`notes-${seed}`);
      game.jumpTo(id);
      game.phase = "floor";
      const { trail } = game.instance;
      if (trail) trail.at = trail.links.length - 1;
      // Nobody can run out of time while being measured.
      game.timer.frozen = true;
    }, [floor, i] as const);
    await page.waitForTimeout(150);
    expect(await cutOff(page) ?? 0, floor).toBeLessThanOrEqual(0);
  }
  expect(errors).toEqual([]);
});

for (const seeds of [[0, 1, 2], [3, 4, 5]]) test(`the pages about the manager fit in the notebook, on the roof, seeds ${seeds.join()}`, async ({ page }) => {
  const errors = watchErrors(page);
  for (const seed of seeds) {
    await page.evaluate((seed) => {
      const { game, player } = (window as any).__game;
      game.startRun(`pages-${seed}`);
      game.inLobby = false;
      game.cleared = game.run.length;
      game.board();
      player.place(-5.5, 0, 3.7, -Math.PI / 2);
      game.phase = "floor";
    }, seed);
    await expect(page.locator("#notebook li")).toHaveCount(12);
    expect(await cutOff(page), `pages ${seed}`).toBeLessThanOrEqual(0);
    const box = (await page.locator("#notebook").boundingBox())!;
    expect(box.y).toBeGreaterThan(300);
  }
  expect(errors).toEqual([]);
});

for (const seeds of [[0, 1, 2], [3, 4, 5]]) test(`everything the machine on the roof says fits in the notebook, seeds ${seeds.join()}`, async ({ page }) => {
  const errors = watchErrors(page);
  // The machine on the roof, before and after it has what it wants.
  for (const seed of seeds) {
    await page.evaluate((seed) => {
      const { game, player } = (window as any).__game;
      game.startRun(`machine-${seed}`);
      game.cleared = game.run.length;
      game.board();
      game.phase = "floor";
      player.place(-4, 0, 5, 0);
    }, seed);
    // A slow machine can take a while to build the roof, and shows the old page until then.
    await expect(page.locator("#notebook li")).toHaveCount(3, { timeout: 20_000 });
    expect(await cutOff(page), `machine ${seed}`).toBeLessThanOrEqual(0);
  }
  expect(errors).toEqual([]);
});

for (let seed = 0; seed < 4; seed++) test(`every note fits in the notebook, in the lobby, seed ${seed}`, async ({ page }) => {
  const errors = watchErrors(page);
  for (const [label, at] of [["Read the guest book", [3.5, 6.3]], ["Look behind the plant", [-4.6, 3.75]], ["Read yesterday's paper", [-4.6, 9.8]]] as const) {
    await page.evaluate(([seed, label, at]) => {
      const { game, player } = (window as any).__game;
      game.startRun(`lobby-${seed}`, true);
      for (const usable of game.instance.usables.filter((one: any) => one.label === label)) usable.use();
      player.place(at[0], 0, at[1], 0);
    }, [seed, label, at] as const);
    await expect(page.locator("#notebook")).toBeVisible();
    expect(await cutOff(page), label).toBeLessThanOrEqual(0);
  }
  expect(errors).toEqual([]);
});
