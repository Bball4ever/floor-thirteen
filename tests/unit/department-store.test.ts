import { describe, expect, it } from "vitest";
import { CONFIG } from "../../src/config";
import { NavGrid } from "../../src/core/nav";
import { overlaps, sightBlocked } from "../../src/core/physics";
import { canSee } from "../../src/core/view";
import { Mannequins } from "../../src/entities/mannequins";
import store from "../../src/floors/department-store.floor";
import type { FloorDef } from "../../src/floors/types";
import { playFloor } from "./bots";
import { makeGame } from "./harness";

const M = CONFIG.mannequins;

/** An open hall with chosen mannequins, so each rule can be tested alone. */
function hall(homes: { x: number; z: number }[], wall?: { minX: number; maxX: number; minZ: number; maxZ: number }) {
  let crowd!: Mannequins;
  const floor: FloorDef = {
    ...store,
    id: "hall",
    build(ctx) {
      const bounds = { minX: -10, maxX: 10, maxZ: 30 };
      ctx.scope.solid({ minX: -10, maxX: 10, minY: -1, maxY: 0, minZ: 0, maxZ: 30 });
      if (wall) ctx.scope.solid({ ...wall, minY: 0, maxY: 2.3 });
      crowd = new Mannequins(ctx, bounds, homes);
      return { bounds, cardSpots: [{ x: 9, y: 1.3, z: 29 }], update: (dt) => crowd.update(dt), onHit: () => crowd.sendHome() };
    },
  };
  const h = makeGame([floor]);
  h.open();
  /** Puts the player somewhere and waits out the safe start with everyone in view or not yet allowed to move. */
  const start = (x: number, z: number, yaw: number) => {
    h.player.place(x, 0, z, yaw);
    h.run(CONFIG.floor.safeStart - 0.05);
  };
  return { ...h, crowd: () => crowd, start };
}

describe("mannequins", () => {
  it("stay frozen while watched", () => {
    const h = hall([{ x: 0, z: 20 }]);
    h.start(0, 10, 0);
    h.run(5);
    expect(h.crowd().all[0]).toMatchObject({ x: 0, z: 20 });
  });

  it("move at their set speed once unseen for half a second", () => {
    const h = hall([{ x: 0, z: 25 }]);
    h.start(0, 10, Math.PI);
    // Already unseen for the whole safe start, but not allowed to move during it.
    expect(h.crowd().all[0]!.z).toBe(25);
    h.run(1.05);
    // One second of movement at 4.4 m/s: 25 - 4.4 = 20.6.
    expect(h.crowd().all[0]!.z).toBeCloseTo(25 - M.speed, 0);
    h.player.yaw = 0;
    h.run(1 / 60);
    const seenAt = h.crowd().all[0]!.z;
    h.run(1);
    expect(h.crowd().all[0]!.z).toBe(seenAt);
    h.player.yaw = Math.PI;
    h.run(M.wakeDelay - 0.05);
    expect(h.crowd().all[0]!.z).toBe(seenAt);
    h.run(0.2);
    expect(h.crowd().all[0]!.z).toBeLessThan(seenAt);
  });

  it("move when hidden behind a tall shelf, even if you face them", () => {
    const h = hall([{ x: 0, z: 22 }], { minX: -4, maxX: 4, minZ: 16, maxZ: 17 });
    h.start(0, 12, 0);
    h.run(0.6);
    expect(h.crowd().all[0]!.z).not.toBe(22);
  });

  it("cost one hit, then go home", () => {
    const h = hall([{ x: 0, z: 14 }]);
    h.start(0, 10, Math.PI);
    h.run(1.5);
    expect(h.pops).toEqual(["-10"]);
    expect(h.player.pos.z).toBeCloseTo(-0.1, 2);
    expect(h.crowd().all[0]).toMatchObject({ x: 0, z: 14 });
  });

  it("only bump you when watched", () => {
    const h = hall([{ x: 0, z: 14 }]);
    h.start(0, 12, 0);
    h.run(3, { forward: 1 });
    expect(h.pops).toEqual([]);
    expect(h.player.pos.z).toBeCloseTo(14 - M.halfWidth - CONFIG.player.halfWidth, 2);
  });

  it("never come near the doorway, and lose interest while you're there", () => {
    const h = hall([{ x: 0, z: 8 }, { x: 4, z: 8 }, { x: -4, z: 8 }]);
    h.start(0, 5, Math.PI);
    for (let i = 0; i < 60 * 25; i++) {
      // Paces in and out of the safe circle, never looking at them.
      h.player.place(0, 0, i % 240 < 120 ? 2 : 3.4, Math.PI);
      h.run(1 / 60);
      for (const one of h.crowd().all) expect(Math.hypot(one.x, one.z)).toBeGreaterThan(M.doorRadius);
    }
    h.player.place(0, 0, -2, Math.PI);
    h.run(8);
    for (const one of h.crowd().all) expect(Math.hypot(one.x - one.home.x, one.z - one.home.z)).toBeLessThan(0.6);
  });
});

describe("seeing", () => {
  it("never misses one right in front of you, at any pitch or window shape", () => {
    for (const aspect of [0.6, 1, 16 / 9, 3.5]) {
      const h = makeGame([store], { aspect });
      const box = { minX: -M.halfWidth, maxX: M.halfWidth, minY: 0, maxY: M.height, minZ: 10.52, maxZ: 11.08 };
      h.world.solids.clear();
      h.player.place(0, 0, 10, 0);
      // Straight at it from 0.8 m away, from the floor to over its head.
      for (let pitch = -0.6; pitch <= 1.2; pitch += 0.05) {
        h.player.pitch = pitch;
        expect(canSee(h.player, box, aspect, h.world), `aspect ${aspect} pitch ${pitch}`).toBe(true);
      }
      h.player.yaw = Math.PI;
      h.player.pitch = 0;
      expect(canSee(h.player, box, aspect, h.world)).toBe(false);
    }
  });
});

describe("Department Store layout", () => {
  it("hides every keycard spot from the doorway, at least 14 m away", () => {
    const h = makeGame([store]);
    for (const spot of h.game.instance.cardSpots) {
      expect(Math.hypot(spot.x, spot.z)).toBeGreaterThan(14);
      for (const x of [-0.5, 0, 0.5]) {
        for (const z of [-1.6, 0, 1]) {
          expect(sightBlocked({ x, y: 1.6, z }, spot, h.world), `${spot.x},${spot.z} from ${x},${z}`).toBe(true);
        }
      }
    }
  });

  it("starts every mannequin on open floor, away from the doorway and the cards", () => {
    const h = makeGame([store]);
    expect(h.world.movers.size).toBe(7);
    for (const mover of h.world.movers) {
      const x = (mover.minX + mover.maxX) / 2;
      const z = (mover.minZ + mover.maxZ) / 2;
      expect(Math.hypot(x, z)).toBeGreaterThan(5);
      for (const solid of h.world.solids) expect(overlaps(mover, solid)).toBe(false);
      for (const spot of h.game.instance.cardSpots) expect(Math.hypot(spot.x - x, spot.z - z)).toBeGreaterThan(1.5);
    }
  });

  it("has nothing low enough to climb", () => {
    const h = makeGame([store]);
    for (const solid of [...h.world.solids, ...h.world.movers]) {
      expect(solid.maxY <= 0 || solid.maxY > CONFIG.player.jumpHeight + 0.2).toBe(true);
    }
  });

  it("always leaves a way through, wherever the mannequins freeze", () => {
    let checked = 0;
    for (let seed = 0; seed < 6; seed++) {
      const h = makeGame([store], { seed: `freeze-${seed}` });
      h.open();
      h.game.timer.frozen = true;
      const targets = [...h.game.instance.cardSpots, { x: 0, z: 0.25 }];
      // Wander between spots without looking, then freeze everyone and look for a path.
      for (let i = 0; i < 24; i++) {
        const at = targets[(seed + i) % targets.length]!;
        h.player.place(at.x + 0.9, 0, Math.max(3.5, at.z - 0.9), i);
        h.run(0.7);
        const { x, z } = h.player.pos;
        if (z < 0.5) continue;
        const grid = new NavGrid(h.game.instance.bounds, [...h.world.solids, ...h.world.movers], CONFIG.player.halfWidth);
        const reached = grid.fieldTo(x, z);
        for (const target of targets) {
          // Somewhere within arm's reach of the target must be connected to the player.
          const close = [...reached.keys()].filter((cell) => {
            const at = grid.center(cell);
            return Math.hypot(at.x - target.x, at.z - target.z) < 1.4;
          });
          expect(close.some((cell) => reached[cell]! >= 0), `seed ${seed} step ${i} to ${target.x},${target.z}`).toBe(true);
          checked++;
        }
      }
    }
    expect(checked).toBeGreaterThan(300);
  });
});

// Bounds were chosen before tuning. Each spot is checked, so no seed is secretly unfair.
describe.each([0, 1, 2, 3, 4])("Department Store balance, keycard spot %i", (spot) => {
  const runs = 14;
  it("a careful but imperfect player usually makes it", () => {
    let wins = 0;
    for (let i = 0; i < runs; i++) wins += Number(playFloor(store, `s${i}`, { knowsSpot: false, looksBack: 0.75 }, spot).cleared);
    expect(wins / runs).toBeGreaterThanOrEqual(0.7);
  });

  it("a sprinter who never looks back gets caught", () => {
    let caught = 0;
    for (let i = 0; i < runs; i++) caught += Number(playFloor(store, `s${i}`, { knowsSpot: true, looksBack: 0 }, spot).hits > 0);
    expect(caught / runs).toBeGreaterThanOrEqual(0.9);
  });
});

it("simulates fast enough for a slow laptop", () => {
  const h = makeGame([store]);
  h.open();
  h.run(4);
  h.player.place(0, 0, 14, 0);
  const steps = 600;
  const start = performance.now();
  for (let i = 0; i < steps; i++) {
    if (i % 60 === 0) h.player.place((i / 60) % 5, 0, 13.5, i);
    h.run(1 / 60);
  }
  // A 60 FPS frame is 16.7 ms. This leaves wide room for a much slower machine.
  expect((performance.now() - start) / steps).toBeLessThan(2);
});
