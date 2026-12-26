import { describe, expect, it } from "vitest";
import { CONFIG } from "../../src/config";
import type { GravityFlip } from "../../src/entities/gravity-flip";
import upsideDown, { LAYOUT } from "../../src/floors/upside-down.floor";
import type { FloorInstance } from "../../src/floors/types";
import { secondsAt } from "../../src/game/run";
import { drive, sweepSpots, type Plan } from "./drive";
import { makeGame } from "./harness";

type Instance = FloorInstance & { flip: GravityFlip };
const G = CONFIG.gravityFlip;
/** The tightest clock this floor can get. */
const SECONDS = secondsAt(12, upsideDown);

const mark = (x: number, z: number): string =>
  LAYOUT[Math.max(0, Math.min(LAYOUT.length - 1, Math.floor(z / 2)))]![Math.max(0, Math.min(6, Math.floor(x / 2 + 3.5)))]!;
const nearMark = (x: number, z: number, spikes: string): boolean =>
  [-0.35, 0.35].some((dx) => [-0.35, 0.35].some((dz) => mark(x + dx, z + dz) === spikes));

/** `heeds` is the chance it takes a flip warning seriously. */
const play = (heeds: number) => (seed: string, spot: number) =>
  drive<Instance>(upsideDown, { seed, spot, seconds: SECONDS }, ({ h, floor, rng }) => {
    let heeding = true;
    let lastLeft = 0;
    return (): Plan => {
      const { flip } = floor;
      const { x, z } = h.player.pos;
      if (flip.left > lastLeft) heeding = rng() < heeds;
      lastLeft = flip.left;
      const onFloor = flip.direction > 0;
      const deadly = onFloor ? "F" : "C";
      const through = onFloor ? [] : floor.gates!;
      const avoid = (cx: number, cz: number): boolean => cz > G.flippedAboveZ && nearMark(cx, cz, deadly);
      const target = h.game.hasCard ? { x: 0, z: 0.25 } : h.game.cardSpot;
      // Something has to be crossed on the other surface first: wait beside it.
      const beyond = (row: number): boolean => (z > row) !== (target.z > row);
      const blocked = onFloor ? beyond(14) : beyond(8);
      if ((heeding && flip.left < G.warning) || blocked) {
        // Someone who isn't listening just stands as close to the way on as they can.
        if (!heeding) return { goal: { x: target.x, z: 11 }, avoid, through, sprint: true };
        let best = target;
        let distance = Infinity;
        for (let row = 0; row < LAYOUT.length; row++) {
          for (let col = 0; col < 7; col++) {
            const pad = { x: (col - 3) * 2, z: row * 2 + 1 };
            if (LAYOUT[row]![col] !== "." || (blocked && onFloor && (pad.z > 14) !== (z > 14))) continue;
            const away = Math.hypot(pad.x - x, pad.z - z) + (blocked ? 3 * Math.abs(pad.z - 11) : 0);
            if (away < distance) [best, distance] = [{ ...pad, y: 0 }, away];
          }
        }
        return { goal: best, avoid, through, sprint: true };
      }
      return { avoid, through, sprint: true };
    };
  });

describe("Upside Down", () => {
  it("flips every 10 seconds, with the warning 2 seconds before", () => {
    const h = makeGame([upsideDown]);
    h.open();
    h.player.place(0, 0, 5, 0);
    h.run(7.9);
    expect(h.hud().alert).toBe(0);
    h.run(0.2);
    expect(h.hud().alert).toBeGreaterThan(0);
    expect(h.player.gravity).toBe(1);
    h.run(1.8);
    h.run(0.1);
    expect(h.player.gravity).toBe(-1);
    h.run(1);
    expect(h.player.pos.y).toBeCloseTo(4.2, 1);
    expect(h.hud().alert).toBe(0);
    h.run(9);
    expect(h.player.gravity).toBe(1);
  });

  it("always has normal gravity at the doorway, so the elevator can be reached from the ceiling", () => {
    const h = makeGame([upsideDown]);
    h.open();
    h.run(10.2);
    expect(h.player.gravity).toBe(1);
    h.run(1.2, { forward: 1 });
    expect(h.player.gravity).toBe(-1);
    expect(h.player.pos.z).toBeGreaterThan(G.flippedAboveZ);
    h.game.takeCard();
    h.player.yaw = Math.PI;
    h.run(2.5, { forward: 1 });
    expect(h.game.cleared).toBe(1);
    expect(h.player.gravity).toBe(1);
  });

  it("lets the player wait out any flip on any clear pad", () => {
    const h = makeGame([upsideDown]);
    h.open();
    h.run(CONFIG.floor.safeStart);
    LAYOUT.forEach((line, row) =>
      [...line].forEach((spot, col) => {
        if (spot !== "." || row < 1) return;
        h.game.timer.reset(60);
        h.player.place((col - 3) * 2, 0, row * 2 + 1, 0);
        // place() turns the player upright, so drop them on whichever surface is live.
        (h.game.instance as Instance).flip.direction = 1;
        (h.game.instance as Instance).flip.left = 0.5;
        h.run(4);
        expect(h.pops, `row ${row} col ${col}`).toEqual([]);
      }),
    );
  });

  it("can't be crossed along the floor, even jumping, but can along the ceiling", () => {
    const h = makeGame([upsideDown]);
    h.open();
    h.player.place(-2, 0, 11, 0);
    h.run(2, { forward: 1, sprint: true, jump: true });
    expect(h.player.pos.z).toBeLessThan(13.6);
    h.player.place(-2, 0, 11, 0);
    (h.game.instance as Instance).flip.left = 0.01;
    h.run(1);
    h.run(1.5, { forward: 1, sprint: true });
    expect(h.player.pos.z).toBeGreaterThan(15);
  });

  it("is fair to someone who listens and rough on someone who doesn't", () => {
    const careful = sweepSpots(5, 10, play(0.85));
    const careless = sweepSpots(5, 10, play(0));
    expect(careful.cleared).toBeGreaterThanOrEqual(0.7);
    expect(careful.unhurt).toBeGreaterThanOrEqual(0.5);
    expect(careless.unhurt).toBeLessThanOrEqual(0.2);
  }, 60_000);
});
