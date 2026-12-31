import { expect, test } from "@playwright/test";
import { play, watchErrors } from "./helpers";

const game = (page: import("@playwright/test").Page, what: string) => page.evaluate((path) => path.split(".").reduce((at: any, key) => at[key], (window as any).__game), what);

// The floors that are several rooms in a row. One page each, so a slow computer never has to build all of them before the time is up.
for (const [id, riddle] of [["dinner-theater", /^Dinner is a show/], ["carnival", /^Every game here is fair/], ["staff-only", /^Guests aren't allowed back here/]] as const) {
  test(`every note in ${id} fits in the notebook, and it stays light`, async ({ page }) => {
    const errors = watchErrors(page);
    await page.setViewportSize({ width: 1100, height: 600 });
    await page.goto("./?debug=1&seed=notes");
    await page.evaluate((id) => (window as any).__game.game.jumpTo(id), id);
    await play(page);
    await expect.poll(() => game(page, "game.phase"), { timeout: 20_000 }).toBe("floor");
    await expect(page.locator("#riddle")).toHaveText(riddle);
    const rooms: number = await page.evaluate(() => {
      const { game } = (window as any).__game;
      game.timer.frozen = true;
      return game.instance.rooms.length;
    });
    for (let at = 0; at < rooms; at++) {
      const title = await page.evaluate((at) => {
        const { game } = (window as any).__game;
        if (at) game.instance.trail.solve(at - 1);
        return game.instance.rooms[at].notebook.title;
      }, at);
      await expect(page.locator("#notebook")).toContainText(title);
      expect(await page.evaluate(() => {
        const book = document.getElementById("notebook")!;
        return book.scrollHeight - book.clientHeight;
      }), title).toBeLessThanOrEqual(1);
    }
    // Every wall is down: the most there is to draw, from the door and from the far end.
    await expect.poll(() => page.evaluate(() => (window as any).__game.game.instance.gates.filter((gate: any) => (window as any).__game.game.parts.world.solids.has(gate)).length)).toBe(0);
    for (const [z, yaw] of [[1, 0], [0, Math.PI]] as const) {
      const meshes = await page.evaluate(async ([z, yaw]) => {
        const { game, player, scene } = (window as any).__game;
        player.place(0, 0, z || game.instance.bounds.maxZ - 1.5, yaw);
        for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame);
        return scene.getActiveMeshes().length;
      }, [z, yaw] as const);
      expect(meshes).toBeLessThan(200);
    }
    expect(errors).toEqual([]);
  });
}

test("the cups can be watched, mixed and lifted", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("./?debug=1&seed=cups");
  await page.evaluate(() => (window as any).__game.game.jumpTo("carnival"));
  await play(page);
  await expect.poll(() => game(page, "game.phase"), { timeout: 20_000 }).toBe("floor");
  await page.evaluate(() => {
    const { game, player } = (window as any).__game;
    game.timer.frozen = true;
    player.place(0, 0, 3.6, 0);
  });
  const cups = () => page.evaluate(() => (window as any).__game.game.instance.usables.filter((one: any) => one.label.startsWith("Lift cup")).length);
  await expect.poll(cups, { timeout: 30_000 }).toBe(3);
  await page.evaluate(() => (window as any).__game.game.instance.nextStep().use());
  // The next round has one more.
  await expect.poll(cups, { timeout: 40_000 }).toBe(4);
  expect(errors).toEqual([]);
});
