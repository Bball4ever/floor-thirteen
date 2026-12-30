import { describe, expect, it } from "vitest";
import { CONFIG } from "../../src/config";
import store from "../../src/floors/department-store.floor";
import nobodyHere from "../../src/floors/nobody-here.floor";
import { NavGrid } from "../../src/core/nav";
import type { Stalker } from "../../src/entities/stalker";
import { makeGame } from "./harness";

const HUNTED = [store, nobodyHere];

it("Easy has no clock on its first two floors, and hits still send you back", () => {
  const h = makeGame([store, nobodyHere, store], { seed: "calm", difficulty: "easy" });
  h.open();
  expect(h.hud().time).toBe("");
  h.run(CONFIG.floor.safeStart + 0.1);
  const { left } = h.game.timer;
  h.player.place(0, 0, 8, 0);
  expect(h.game.hit()).toBe(true);
  expect([h.game.timer.left, h.pops, h.player.pos.z < 0]).toEqual([left, [], true]);
  h.game.cleared = 2;
  (h.game as unknown as { board(): void }).board();
  h.open();
  expect(h.hud().time).not.toBe("");
});

describe.each(HUNTED)("room to think on $name", (floor) => {
  /** Stands right in front of whatever comes next. */
  const start = () => {
    const h = makeGame([floor], { seed: "think" });
    h.open();
    h.run(CONFIG.floor.safeStart + 0.1);
    h.game.timer.reset(500);
    return { h, trail: h.game.instance.trail! };
  };
  const standAt = (h: ReturnType<typeof makeGame>, spot: { x: number; z: number }): void => {
    const { instance } = h.game;
    const grid = new NavGrid(instance.bounds, h.world.solids, CONFIG.player.halfWidth + 0.05);
    const field = grid.fieldTo(0, 0.7);
    let best = { x: 0, z: 0.7, away: Infinity };
    for (let cell = 0; cell < grid.size; cell++) {
      const { x, z } = grid.center(cell);
      const away = Math.hypot(x - spot.x, z - spot.z);
      if (grid.free[cell] && field[cell]! >= 0 && away > 0.6 && away < best.away) best = { x, z, away };
    }
    h.player.place(best.x, 0, best.z, 0);
  };

  it("nobody bothers someone at the next wall puzzle for a while, but it never lasts forever", () => {
    const { h, trail } = start();
    const at = trail.links.findIndex(({ calm }) => calm);
    if (at > 0) {
      trail.solve(at - 1);
      h.run(CONFIG.breather.seconds + 0.1);
    }
    expect(trail.at).toBe(at);
    standAt(h, trail.step!.spot);
    // The store's staff wait longer for anyone adding up prices.
    h.run((floor === store ? CONFIG.breather.long : CONFIG.breather.patience) - 0.5);
    expect(h.pops).toEqual([]);
    h.run(1);
    expect(h.hud().line).not.toBe("");
    expect(h.hud().line.split(" ").length).toBeLessThan(15);
    h.run(25);
    expect(h.pops.length).toBeGreaterThan(0);
    expect(trail.at).toBe(at);
  });

  it("takes a break after a clue, says so in a few words, and never on the way home", () => {
    const { h, trail } = start();
    trail.solve(0);
    h.run(1 / 60);
    expect(h.hud().line.split(" ").length).toBeLessThan(15);
    expect(h.hud().line).not.toBe("");
    expect(trail.links.at(-1)!.calm).toBeUndefined();
  });
});

it("the store's staff hunt again once the break is over", () => {
  const h = makeGame([store], { seed: "think" });
  h.open();
  h.game.timer.reset(500);
  h.run(CONFIG.floor.safeStart + 0.1);
  h.game.instance.trail!.solve(2);
  h.player.place(0, 0, 13.5, 0);
  h.run(CONFIG.breather.seconds - 0.5);
  expect(h.pops.length).toBe(0);
  h.run(25);
  expect(h.pops.length).toBeGreaterThan(0);
});

it("nobody strikes without a warning when a break ends", () => {
  const h = makeGame([store], { seed: "think" });
  h.open();
  h.game.timer.reset(500);
  h.run(CONFIG.floor.safeStart + 0.1);
  h.game.instance.trail!.solve(2);
  h.player.place(0, 0, 13.5, 0);
  h.run(CONFIG.breather.seconds);
  h.run(CONFIG.mannequins.wakeDelay - 0.1);
  expect(h.pops).toEqual([]);
});

it("Nobody shows footprints first when a break ends, wherever you wait", () => {
  for (const [x, z] of [[0, 21], [0, 10], [0, 15.5], [-6, 16], [6, 11]] as const) {
    const h = makeGame([nobodyHere], { seed: "think" });
    h.open();
    h.game.timer.reset(500);
    h.run(CONFIG.floor.safeStart + 0.1);
    const { nobody, prints } = h.game.instance as unknown as { nobody: Stalker; prints: { prints: { mesh: { isEnabled(): boolean } }[] } };
    h.game.instance.trail!.solve(2);
    h.player.place(x, 0, z, 0);
    h.run(CONFIG.breather.seconds + 0.1);
    expect(Math.hypot(nobody.x - x, nobody.z - z), `${x}, ${z}`).toBeGreaterThan(4);
    h.run(1);
    expect(h.pops).toEqual([]);
    expect(prints.prints.filter(({ mesh }) => mesh.isEnabled()).length).toBeGreaterThan(2);
    // And it does come.
    h.run(20);
    expect(h.pops.length).toBeGreaterThan(0);
  }
});
