import { describe, expect, it } from "vitest";
import { CONFIG } from "../../src/config";
import type { Box } from "../../src/core/physics";
import type { Stalker } from "../../src/entities/stalker";
import motionLights from "../../src/floors/motion-lights.floor";
import type { FloorInstance } from "../../src/floors/types";
import { secondsAt } from "../../src/game/run";
import { drive, tally, type Plan } from "./drive";
import { makeGame } from "./harness";

interface Door { x: number; z: number; box: Box; open: boolean }
type Instance = FloorInstance & { doors: Door[]; shapes: { stalker: Stalker; home: { x: number; z: number } }[]; dark: boolean };
const SECONDS = secondsAt(12, motionLights);
const C = CONFIG.motionLights;

/** `lingers` is how long it stays put after a door has opened. */
const play = (lingers: number) => (seed: string, spot: number) =>
  drive<Instance>(motionLights, { seed, spot, seconds: SECONDS }, (state) => {
    const { h, floor, rng } = state;
    let goAt = 0;
    return (): Plan => {
      const { x, z } = h.player.pos;
      const target = h.game.hasCard ? { x: 0, z: 0.25 } : h.game.cardSpot;
      const avoid = (cx: number, cz: number): boolean => floor.shapes.some(({ stalker }) => Math.hypot(stalker.x - cx, stalker.z - cz) < 1);
      const wall = [8.5, 16].filter((at) => (z < at) !== (target.z < at)).sort((a, b) => Math.abs(a - z) - Math.abs(b - z))[0];
      if (wall === undefined) return { avoid };
      const door = floor.doors
        .filter((d) => d.z === wall)
        .sort((a, b) => Math.hypot(a.x - x, wall - z) + Math.hypot(a.x - target.x, wall - target.z) - Math.hypot(b.x - x, wall - z) - Math.hypot(b.x - target.x, wall - target.z))[0]!;
      const side = z < wall ? -1 : 1;
      if (door.open) {
        if (!goAt) goAt = state.time + lingers * (0.5 + rng());
        return state.time < goAt ? { wait: true } : { goal: { x: door.x, z: wall - side * 1.5 }, avoid };
      }
      goAt = 0;
      const waitAt = { x: door.x, z: wall + side * 1 };
      return Math.hypot(waitAt.x - x, waitAt.z - z) < 0.5 ? { wait: true } : { goal: waitAt, avoid };
    };
  });

function start() {
  const h = makeGame([motionLights]);
  h.open();
  return { h, floor: h.game.instance as Instance };
}

describe("Motion Lights", () => {
  it("turns the lights off when you stop, and on when you walk", () => {
    const { h, floor } = start();
    h.run(1.2, { forward: 1 });
    expect(h.game.light).toBe(1);
    h.run(1.5);
    expect(floor.dark).toBe(true);
    expect(h.game.light).toBeCloseTo(C.dark);
    h.run(1, { strafe: 1 });
    expect(h.game.light).toBe(1);
  });

  it("isn't fooled by turning, jumping, jiggling or walking into a wall", () => {
    const { h, floor } = start();
    h.player.place(0, 0, 2, 0);
    h.run(2);
    for (let i = 0; i < 20; i++) {
      h.player.look(1, 0);
      h.run(0.1, { strafe: i % 2 ? 1 : -1, jump: true });
    }
    expect(floor.dark).toBe(true);
    h.player.place(-9.7, 0, 2, -Math.PI / 2);
    h.run(2, { forward: 1 });
    expect(floor.dark).toBe(true);
  });

  it("stays lit for someone who turns around without stopping", () => {
    const { h, floor } = start();
    h.player.place(-8, 0, 1.5, Math.PI / 2);
    h.run(2, { forward: 1 });
    for (let i = 0; i < 40; i++) {
      h.run(1 / 60, { forward: -1 });
      expect(floor.dark).toBe(false);
    }
  });

  it("hurts to walk into a shape, even with the lights on", () => {
    const { h, floor } = start();
    h.run(CONFIG.floor.safeStart);
    floor.shapes[0]!.stalker.place(-3, 1.6);
    h.player.place(-8, 0, 1.6, Math.PI / 2);
    h.run(1.9, { forward: 1 });
    expect(floor.dark).toBe(false);
    expect(h.pops).toEqual(["-10"]);
  });

  it("moves the shapes only in the dark, never on their own in the light", () => {
    const { h, floor } = start();
    h.run(CONFIG.floor.safeStart);
    const where = () => floor.shapes.map(({ stalker }) => `${stalker.x.toFixed(3)},${stalker.z.toFixed(3)}`).join();
    h.player.place(0, 0, 1, 0);
    h.run(2);
    const before = where();
    h.run(1);
    expect(where()).not.toBe(before);
    h.player.place(-8, 0, 1.5, Math.PI / 2);
    h.run(1, { forward: 1 });
    const lit = where();
    h.run(2, { forward: 1 });
    expect(where()).toBe(lit);
  });

  it("opens a door only for someone standing still beside it, and shuts it behind them", () => {
    const { h, floor } = start();
    const door = floor.doors[0]!;
    h.player.place(door.x, 0, door.z - 1, 0);
    h.run(0.5, { forward: 1 });
    expect(door.open).toBe(false);
    h.run(2.2);
    expect(door.open).toBe(true);
    h.run(1.4, { forward: 1 });
    expect(h.player.pos.z).toBeGreaterThan(door.z + 1);
    h.player.place(0, 0, 1, 0);
    h.run(0.1);
    expect(door.open).toBe(false);
  });

  it.each([0, 1, 2, 3, 4])("is fair to the quick and rough on the slow, keycard spot %i", (spot) => {
    const careful = tally(10, spot, play(0.25));
    const slow = tally(10, spot, play(2.5));
    expect(careful.cleared).toBeGreaterThanOrEqual(0.7);
    expect(slow.unhurt).toBeLessThanOrEqual(0.3);
  }, 60_000);
});
