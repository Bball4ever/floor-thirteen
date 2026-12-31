import { expect, test } from "@playwright/test";
import { play, watchErrors } from "./helpers";

// Every finished floor opens, draws and runs in a real browser without a single error.
// In parts, because loading every floor in one go takes a slow computer minutes.
const PARTS = 6;
for (let part = 0; part < PARTS; part++) test(`every floor loads and runs, part ${part + 1} of ${PARTS}`, async ({ page }) => {
  test.setTimeout(120_000);
  const errors = watchErrors(page);
  await page.goto("./?debug=1&seed=floors");
  await play(page);
  const ids: string[] = await page.evaluate(() => {
    const { game } = (window as any).__game;
    return game.parts.floors.map((floor: { id: string }) => floor.id);
  });
  expect(ids.length).toBeGreaterThan(3);
  for (const id of ids.filter((_, i) => i % PARTS === part)) {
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
  await page.evaluate(() => {
    const { game } = (window as any).__game;
    game.jumpTo("copycat", game.parts.rules.filter((rule: any) => rule.id === "gravity-flip"));
  });
  await expect.poll(() => page.evaluate(() => (window as any).__game.game.phase), { timeout: 20_000 }).toBe("floor");
  const rolls = await page.evaluate(async () => {
    const { game, player, scene } = (window as any).__game;
    player.place(0, 0, 5, 0);
    game.live[0].left = 0.5;
    const seen = new Set<number>();
    for (const start = performance.now(); performance.now() - start < 1500; ) {
      await new Promise(requestAnimationFrame);
      seen.add(Math.round(scene.activeCamera.rotation.z * 1000));
    }
    return [...seen];
  });
  expect(rolls.sort()).toEqual([0, 3142]);
});

const STACKED = [
  "chess-club", "motion-lights", "wet-floor", "budget-cuts",
  "copycat", "long-hallway", "lost-and-found", "nobody-here",
];

// Two extra rules where the floor allows them, in a real browser. One page each, so a slow computer
// can't run down one floor's clock while testing the next.
for (const id of STACKED) {
  test(`${id} runs with its stacked rules`, async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto("./?debug=1&seed=stacked");
    await play(page);
    const added: number = await page.evaluate((floor) => {
      const { game } = (window as any).__game;
      const { floors, rules } = game.parts;
      const picks = floors.find((f: any) => f.id === floor).allows.slice(0, 2);
      game.jumpTo(floor, rules.filter((rule: any) => picks.includes(rule.id)));
      return picks.length;
    }, id);
    await expect.poll(() => page.evaluate(() => (window as any).__game.game.phase), { timeout: 20_000 }).toBe("floor");
    await page.keyboard.down("KeyW");
    await page.waitForTimeout(500);
    await page.keyboard.up("KeyW");
    const state = await page.evaluate(() => {
      const { game, scene } = (window as any).__game;
      return { live: game.live.length, meshes: scene.getActiveMeshes().length, riddle: document.getElementById("riddle")!.textContent };
    });
    expect(state.live).toBe(added);
    expect(state.meshes).toBeLessThan(200);
    expect(state.riddle!.split("\n").length).toBeGreaterThan(added);
    expect(errors).toEqual([]);
  });
}

test("reduced motion turns flickering lights into a slow drift", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("./?debug=1&seed=flicker");
  await play(page);
  await page.evaluate(() => {
    const { game } = (window as any).__game;
    game.jumpTo("wet-floor", game.parts.rules.filter((rule: any) => rule.id === "bad-lights"));
  });
  await expect.poll(() => page.evaluate(() => (window as any).__game.game.phase), { timeout: 20_000 }).toBe("floor");
  const fastest = await page.evaluate(async () => {
    const { game, scene } = (window as any).__game;
    let last = scene.lights[0].intensity;
    let at = performance.now();
    let most = 0;
    let dimmed = false;
    const end = at + 20_000;
    while (performance.now() < end && !(dimmed && most > 0)) {
      await new Promise(requestAnimationFrame);
      dimmed ||= game.light < 1;
      const now = performance.now();
      // Compared over a tenth of a second, so one uneven frame can't matter.
      if (now - at < 100) continue;
      const { intensity } = scene.lights[0];
      most = Math.max(most, Math.abs(intensity - last) / ((now - at) / 1000));
      [last, at] = [intensity, now];
    }
    return most;
  });
  expect(fastest).toBeGreaterThan(0);
  expect(fastest).toBeLessThan(1);
});

test("the debug menu offers only the rules a floor allows, two at most", async ({ page }) => {
  await page.goto("./?debug=1&seed=menu");
  const panel = page.locator("#debug");
  await panel.locator("select").selectOption("copycat");
  await expect(panel.getByLabel("Copycat", { exact: true })).toBeDisabled();
  await panel.getByLabel("Mannequins").check();
  await panel.getByLabel("Gravity Flip").check();
  await expect(panel.getByLabel("Bad Lights")).toBeDisabled();
  await panel.getByRole("button", { name: "Go to floor" }).click();
  expect(await page.evaluate(() => (window as any).__game.game.live.length)).toBe(2);
  await panel.locator("select").selectOption("perfectly-normal-office");
  await expect(panel.getByLabel("Mannequins")).not.toBeChecked();
  await expect(panel.getByLabel("Mannequins")).toBeDisabled();
});

test("surfaces are painted, and lamps go dark with the room", async ({ page }) => {
  await page.goto("./?debug=1");
  await play(page);
  const look = await page.evaluate(async () => {
    const { game, scene } = (window as any).__game;
    game.jumpTo("motion-lights");
    const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
    while (game.phase !== "floor") await wait(50);
    const painted = ["ground", "wall-left", "ceiling", "wall"].filter((name) => scene.getMeshByName(name)?.material.diffuseTexture);
    const colors = scene.getMeshByName("details")?.getVerticesData("color") ?? [];
    const furniture = new Set(Array.from({ length: colors.length / 4 }, (_, i) => Array.from(colors.slice(i * 4, i * 4 + 3)).join())).size;
    const lamp = () => scene.getMeshByName("lamp").material.emissiveColor.r;
    const lit = lamp();
    // Standing still turns the lights off here.
    game.parts.player.place(0, 0, 2, 0);
    for (let i = 0; i < 100 && game.light > 0.3; i++) await wait(100);
    await wait(200);
    return { painted, furniture, lit, dark: lamp(), light: game.light };
  });
  expect(look.painted).toEqual(["ground", "wall-left", "ceiling", "wall"]);
  // Furniture is drawn together, each piece in its own colors.
  expect(look.furniture).toBeGreaterThan(5);
  expect(look.lit).toBeGreaterThan(0.5);
  expect(look.dark).toBeLessThan(look.lit / 2);
});
