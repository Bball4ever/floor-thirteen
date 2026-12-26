import { expect, test } from "@playwright/test";
import { play, watchErrors } from "./helpers";

// Every finished floor opens, draws and runs in a real browser without a single error.
test("every floor loads and runs", async ({ page }) => {
  test.setTimeout(120_000);
  const errors = watchErrors(page);
  await page.goto("./?debug=1&seed=floors");
  await play(page);
  const ids: string[] = await page.evaluate(() => {
    const { game } = (window as any).__game;
    return game.parts.floors.map((floor: { id: string }) => floor.id);
  });
  expect(ids.length).toBeGreaterThan(3);
  for (const id of ids) {
    await page.evaluate((floor) => (window as any).__game.game.jumpTo(floor), id);
    await expect.poll(() => page.evaluate(() => (window as any).__game.game.phase), { timeout: 20_000 }).toBe("floor");
    // A slow computer may not draw a single frame in a fixed time, so walk until it shows.
    await page.keyboard.down("KeyW");
    await expect.poll(() => page.evaluate(() => (window as any).__game.player.pos.z), { message: id, timeout: 10_000 }).toBeGreaterThan(-1.3);
    await page.keyboard.up("KeyW");
    const state = await page.evaluate(() => {
      const { game, scene } = (window as any).__game;
      return { floor: game.floor.id, calls: scene.getActiveMeshes().length };
    });
    expect(state.floor).toBe(id);
    // Each mesh is at least one draw. Too many and a Chromebook can't keep up.
    expect(state.calls, id).toBeLessThan(200);
  }
  expect(errors).toEqual([]);
});

test("reduced motion replaces the gravity roll with a blink", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("./?debug=1&seed=flip");
  await play(page);
  await page.evaluate(() => (window as any).__game.game.jumpTo("upside-down"));
  await expect.poll(() => page.evaluate(() => (window as any).__game.game.phase), { timeout: 20_000 }).toBe("floor");
  const rolls = await page.evaluate(async () => {
    const { game, player, scene } = (window as any).__game;
    player.place(0, 0, 5, 0);
    game.instance.flip.left = 0.5;
    const seen = new Set<number>();
    for (const start = performance.now(); performance.now() - start < 1500; ) {
      await new Promise(requestAnimationFrame);
      seen.add(Math.round(scene.activeCamera.rotation.z * 1000));
    }
    return [...seen];
  });
  expect(rolls.sort()).toEqual([0, 3142]);
});
