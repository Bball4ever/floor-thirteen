import { describe, expect, it } from "vitest";
import { CONFIG } from "../../src/config";
import type { Box } from "../../src/core/physics";
import type { Stalker } from "../../src/entities/stalker";
import quietPlease from "../../src/floors/quiet-please.floor";
import type { FloorInstance } from "../../src/floors/types";
import { secondsAt } from "../../src/game/run";
import { drive, tally, type Plan } from "./drive";
import { makeGame } from "./harness";

type Instance = FloorInstance & { noise: number; chasing: boolean; librarian: Stalker; piles: { box: Box; down: boolean }[] };
const SECONDS = secondsAt(12, quietPlease);
const C = CONFIG.library;

/** Sprints until the meter reaches `limit`, and avoids piles unless `barges`. */
const play = (limit: number, barges: boolean) => (seed: string, spot: number) =>
  drive<Instance>(quietPlease, { seed, spot, seconds: SECONDS }, ({ floor, rng }) => {
    // Everyone judges the meter a little differently.
    const mine = limit * (0.8 + rng() * 0.4);
    let resting = false;
    return (): Plan => {
      if (floor.noise > mine) resting = true;
      if (floor.noise < mine / 2) resting = false;
      return {
        sprint: limit > 0 && (!resting || floor.chasing),
        avoid: (x, z) =>
          !barges && floor.piles.some(({ box, down }) => !down && Math.abs(x - (box.minX + box.maxX) / 2) < 0.8 && Math.abs(z - (box.minZ + box.maxZ) / 2) < 0.8),
      };
    };
  });

function start() {
  const h = makeGame([quietPlease]);
  h.open();
  return { h, floor: h.game.instance as Instance };
}

describe("Quiet Please", () => {
  it("fills the meter by sprinting and jumping, never by walking, and drains it slowly", () => {
    const { h, floor } = start();
    h.player.place(8, 0, 2, -Math.PI / 2);
    h.run(2, { forward: 1 });
    expect(floor.noise).toBe(0);
    h.run(1, { forward: 1, sprint: true });
    expect(floor.noise).toBeCloseTo(1 / C.sprintFills, 1);
    const before = floor.noise;
    h.run(1 / 60, { jump: true });
    expect(floor.noise).toBeCloseTo(before + C.jump, 1);
    const full = floor.noise;
    h.run(C.drainDelay + 1);
    expect(floor.noise).toBeCloseTo(full - 1 / C.drains, 1);
    expect(h.hud().meter).toEqual({ label: "Noise", value: floor.noise });
  });

  it("counts each pile once, and hides the meter on other floors", () => {
    const { h, floor } = start();
    const { box } = floor.piles[0]!;
    h.player.place((box.minX + box.maxX) / 2, 0, box.minZ - 0.8, 0);
    h.run(0.6, { forward: 1 });
    expect(floor.piles[0]!.down).toBe(true);
    expect(floor.noise).toBeCloseTo(C.pile, 1);
    h.run(0.8, { forward: -1 });
    expect(floor.noise).toBeLessThan(C.pile + 0.01);
    h.game.startRun("next");
    h.run(0.1);
    expect(h.hud().meter).toBeNull();
  });

  it("sends the Librarian from far away, and she gives up when it's quiet again", () => {
    for (const [x, z] of [[0, 3], [-8, 9], [8, 9], [0, 15], [0, 24], [8, 22]] as const) {
      const { h, floor } = start();
      h.run(CONFIG.floor.safeStart);
      h.player.place(x, 0, z, 0);
      h.run(0.1);
      floor.noise = 0.9;
      h.run(1 / 60, { jump: true });
      expect(floor.chasing).toBe(true);
      expect(floor.librarian.distanceFrom(floor.librarian.x, floor.librarian.z), `${x},${z}`).toBeGreaterThanOrEqual(C.startsAway - 1);
      expect(h.pops).toEqual([]);
      floor.noise = 0.01;
      h.run(1);
      expect(floor.chasing).toBe(false);
      expect(floor.librarian.mesh.isEnabled()).toBe(false);
    }
  });

  it("catches someone who just stands there, then resets everything", () => {
    const { h, floor } = start();
    h.run(CONFIG.floor.safeStart);
    h.player.place(0, 0, 9, 0);
    h.run(0.1);
    floor.noise = 0.9;
    h.run(1 / 60, { jump: true });
    h.run(8);
    expect(h.pops).toEqual(["-10"]);
    expect(floor.noise).toBe(0);
    expect(floor.chasing).toBe(false);
    expect(floor.piles.every((pile) => !pile.down)).toBe(true);
  });

  it.each([0, 1, 2, 3, 4])("is fair to the quiet and rough on the loud, keycard spot %i", (spot) => {
    const careful = tally(8, spot, play(0.6, false));
    const loud = tally(8, spot, play(2, true));
    expect(careful.cleared).toBeGreaterThanOrEqual(0.7);
    expect(loud.unhurt).toBeLessThanOrEqual(0.3);
    // Tiptoeing through every pile of books isn't quiet either.
    expect(tally(4, spot, play(0, true)).unhurt).toBeLessThanOrEqual(0.3);
  }, 60_000);
});
