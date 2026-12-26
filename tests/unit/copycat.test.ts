import { describe, expect, it } from "vitest";
import { CONFIG } from "../../src/config";
import type { Copycat } from "../../src/entities/copycat";
import copycat from "../../src/floors/copycat.floor";
import type { FloorInstance } from "../../src/floors/types";
import { secondsAt } from "../../src/game/run";
import { drive, tally, type Plan } from "./drive";
import { makeGame } from "./harness";

type Instance = FloorInstance & { copy: Copycat };
const SECONDS = secondsAt(12, copycat);

/** `minds` keeps clear of where the copy is about to walk. Otherwise it just goes. */
const play = (minds: boolean, sprint = false) => (seed: string, spot: number) =>
  drive<Instance>(copycat, { seed, spot, seconds: SECONDS }, ({ h, floor, rng }) => {
    const wait = rng() * 0.6;
    let since = 0;
    return (): Plan => {
      since += 0.25;
      if (!h.game.hasCard) since = 0;
      if (since > 0 && since < wait) return { wait: true };
      const { copy } = floor;
      if (!minds || !copy.visible || !h.game.hasCard) return { sprint };
      const { x, z } = h.player.pos;
      const now = copy.path[0]!.time;
      const soon = copy.path.filter((at, i) => i % 6 === 0 && at.time < now + 2.2);
      const near = (px: number, pz: number, gap: number): boolean => soon.some((at) => Math.hypot(at.x - px, at.z - pz) < gap);
      if (!near(x, z, 1)) return { avoid: (cx, cz) => near(cx, cz, 0.95), sprint };
      // In its way: step to the nearest spot it won't walk through.
      let best = { x, z };
      let distance = Infinity;
      for (let dx = -3; dx <= 3; dx += 0.5) {
        for (let dz = -3; dz <= 3; dz += 0.5) {
          const away = Math.hypot(dx, dz);
          if (away >= distance || near(x + dx, z + dz, 1.1)) continue;
          const body = { minX: x + dx - 0.35, maxX: x + dx + 0.35, minZ: z + dz - 0.35, maxZ: z + dz + 0.35 };
          const clear = Math.abs(x + dx) < 7.6 && z + dz < 23.6 &&
            ![...h.world.solids].some((s) => s.maxY > 0.1 && s.minY < 1.7 && s.minX < body.maxX && s.maxX > body.minX && s.minZ < body.maxZ && s.maxZ > body.minZ);
          if (clear) [best, distance] = [{ x: x + dx, z: z + dz }, away];
        }
      }
      return { goal: best, sprint: true };
    };
  });

function start() {
  const h = makeGame([copycat]);
  h.open();
  return { h, copy: (h.game.instance as Instance).copy };
}

describe("Copycat", () => {
  it("walks exactly where you were 5 seconds ago", () => {
    const { h, copy } = start();
    h.player.place(-7, 0, 4.2, 0);
    const trail: { x: number; z: number }[] = [];
    for (let i = 0; i < 60 * 9; i++) {
      trail.push({ x: h.player.pos.x, z: h.player.pos.z });
      h.player.look(0.004, 0);
      h.run(1 / 60, { forward: i % 200 < 140 ? 0.6 : 0 });
      if (i > 60 * 6) {
        const then = trail[trail.length - 1 - 60 * CONFIG.copycat.delay]!;
        expect(Math.hypot(copy.path[0]!.x - then.x, copy.path[0]!.z - then.z)).toBeLessThan(0.1);
      }
    }
  });

  it("never bothers someone reading the riddle, but catches anyone who stands still out there", () => {
    const { h, copy } = start();
    h.run(12);
    h.player.place(0, 0, 2, 0);
    h.run(12);
    expect(copy.visible).toBe(false);
    h.player.place(-7, 0, 9, 0);
    h.run(CONFIG.copycat.delay - 0.5);
    expect(h.pops).toEqual([]);
    h.run(1);
    expect(h.pops).toEqual(["-10"]);
    expect(copy.visible).toBe(false);
    expect(copy.path.length).toBe(0);
  });

  it("always shows itself for a second before it can hurt anyone", () => {
    for (const z of [4.05, 4.3, 5, 5.6]) {
      const { h, copy } = start();
      h.player.place(-1, 0, z, 0);
      let shown = 0;
      let warned = 0;
      for (let i = 0; i < 60 * 9 && !h.pops.length; i++) {
        h.run(1 / 60);
        shown += Number(copy.visible);
        warned += Number(h.hud().shadowLeft + h.hud().shadowRight > 0);
      }
      expect(h.pops).toEqual(["-10"]);
      expect(shown).toBeGreaterThan(60);
      expect(warned).toBeGreaterThan(60);
    }
  });

  it("never lets two people pass in the narrow way", () => {
    // The gap is 1.1 m and two bodies need 0.6 + 0.56.
    expect(1.1).toBeLessThan(CONFIG.player.halfWidth * 2 + CONFIG.copycat.halfWidth * 2);
  });

  it.each([0, 1, 2, 3, 4])("is fair to someone who makes way and rough on someone who doesn't, keycard spot %i", (spot) => {
    const careful = tally(10, spot, play(true));
    const careless = tally(10, spot, play(false));
    const sprinter = tally(10, spot, play(false, true));
    expect(careful.cleared).toBeGreaterThanOrEqual(0.7);
    expect(careful.unhurt).toBeGreaterThanOrEqual(0.5);
    expect(careless.unhurt).toBeLessThanOrEqual(0.3);
    expect(sprinter.unhurt).toBeLessThanOrEqual(0.3);
  }, 60_000);
});
