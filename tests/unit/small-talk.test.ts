import { describe, expect, it } from "vitest";
import { CONFIG } from "../../src/config";
import { NavGrid } from "../../src/core/nav";
import { sightBlocked } from "../../src/core/physics";
import smallTalk from "../../src/floors/small-talk.floor";
import type { FloorInstance } from "../../src/floors/types";
import { secondsAt } from "../../src/game/run";
import { drive, tally, type Plan } from "./drive";
import { makeGame } from "./harness";

interface Coworker { x: number; z: number; yaw: number; talking: number; done: boolean; route: readonly (readonly [number, number])[]; next: number; pause: number }
type Instance = FloorInstance & { coworkers: Coworker[] };
const SECONDS = secondsAt(12, smallTalk);
const C = CONFIG.smallTalk;

/** `sneaks` keeps out of the views it can see. */
const play = (sneaks: boolean, sprint: boolean) => (seed: string, spot: number) =>
  drive<Instance>(smallTalk, { seed, spot, seconds: SECONDS }, ({ h, floor }) => {
    let hiding = 0;
    return (): Plan => {
      if (!sneaks) return { sprint };
      const inView = (x: number, z: number, extra: number): boolean =>
        z > C.doorway - 0.3 &&
        floor.coworkers.some((one) => {
          const [dx, dz] = [x - one.x, z - one.z];
          const distance = Math.hypot(dx, dz);
          if (distance > C.sees + extra) return false;
          if (distance > C.tooClose + 0.3 && Math.cos(Math.atan2(dx, dz) - one.yaw) < Math.cos((C.halfAngle * Math.PI) / 180 + extra)) return false;
          return !sightBlocked({ x: one.x, y: C.eyeLine, z: one.z }, { x, y: C.eyeLine, z }, h.world);
        });
      const { x, z } = h.player.pos;
      const avoid = (cx: number, cz: number): boolean => inView(cx, cz, 0.25);
      // Nobody hides forever: after a couple of seconds they just walk for it.
      hiding = Math.max(0, hiding - 0.05);
      if (hiding > 2) return {};
      if (!avoid(x, z)) return { avoid, sprint, patient: true };
      hiding += 0.3;
      // About to be seen: get to the nearest spot that isn't watched.
      let best: { x: number; z: number } | undefined;
      let distance = 4;
      const grid = new NavGrid(floor.bounds, h.world.solids, 0.35);
      for (let cell = 0; cell < grid.size; cell++) {
        const to = grid.center(cell);
        const away = Math.hypot(to.x - x, to.z - z);
        if (grid.free[cell] && away < distance && !avoid(to.x, to.z)) [best, distance] = [to, away];
      }
      return best ? { goal: best } : {};
    };
  });

function start() {
  const h = makeGame([smallTalk]);
  h.open();
  return { h, floor: h.game.instance as Instance };
}

describe("Small Talk", () => {
  it("costs 5 seconds to be seen, holds you a moment, then lets you go", () => {
    const { h, floor } = start();
    h.run(CONFIG.floor.safeStart);
    const one = floor.coworkers[2]!;
    // Keep everyone else out of it.
    for (const other of floor.coworkers) if (other !== one) Object.assign(other, { x: 9.5, z: 25.5, pause: 99 });
    Object.assign(one, { x: 0, z: 10.2, yaw: 0, pause: 99 });
    h.player.place(0.5, 0, 11.4, 0);
    h.run(C.notice - 0.1);
    expect(h.pops).toEqual([]);
    h.run(0.2);
    expect(h.pops).toEqual(["-5"]);
    expect(h.hud().line).toMatch(/^hey\./);
    const { x } = h.player.pos;
    h.run(C.hold - 0.3, { strafe: 1 });
    expect(h.player.pos.x).toBeCloseTo(x, 1);
    h.run(0.8, { strafe: 1 });
    expect(h.player.pos.x).toBeGreaterThan(x + 0.5);
  });

  it("doesn't charge twice for staying in the same person's sight", () => {
    const { h, floor } = start();
    h.run(CONFIG.floor.safeStart);
    for (const other of floor.coworkers) Object.assign(other, { x: 9.5, z: 25.5, pause: 99 });
    Object.assign(floor.coworkers[2]!, { x: 0, z: 10.2, yaw: 0 });
    h.player.place(0.5, 0, 11.4, 0);
    h.run(10);
    expect(h.pops).toEqual(["-5"]);
  });

  it("can't see through partitions, behind their backs, or during the safe start", () => {
    const { h, floor } = start();
    for (const other of floor.coworkers) Object.assign(other, { x: 9.5, z: 25.5, yaw: 0, pause: 99 });
    const one = floor.coworkers[0]!;
    Object.assign(one, { x: 0, z: 11, yaw: 0 });
    h.player.place(0, 0, 10, 0);
    h.run(6);
    expect(h.pops).toEqual([]);
    h.player.place(0, 0, 13, 0);
    h.run(3);
    expect(h.pops).toEqual([]);
    const early = start();
    for (const other of early.floor.coworkers) Object.assign(other, { x: 0, z: 10, yaw: 0, pause: 99 });
    early.h.player.place(0, 0, 11.4, 0);
    early.h.run(CONFIG.floor.safeStart - 1);
    expect(early.h.pops).toEqual([]);
  });

  it("draws every view as far as it really reaches, also over desks", () => {
    const { h, floor } = start();
    h.run(CONFIG.floor.safeStart);
    for (const other of floor.coworkers) Object.assign(other, { x: 9.5, z: 25.5, yaw: 0, pause: 99 });
    const one = floor.coworkers[0]! as Coworker & { view: { getVerticesData(kind: string): Float32Array } };
    Object.assign(one, { x: 3, z: 22, yaw: 0 });
    h.run(0.1);
    const data = one.view.getVerticesData("position");
    let far = 0;
    for (let i = 3; i < data.length; i += 3) far = Math.max(far, data[i + 2]!);
    // The desk at z 24.5 is lower than their eyes, so it hides nobody.
    expect(far).toBeGreaterThan(25.5);
  });

  it("never says more than 14 words", () => {
    const { h, floor } = start();
    const lines = new Set<string>();
    h.game.timer.frozen = true;
    for (let i = 0; i < 40; i++) {
      Object.assign(floor.coworkers[0]!, { x: 0, z: 10.2, yaw: 0, pause: 99, done: false });
      h.player.place(0, 0, 11.3, 0);
      h.run(1);
      if (h.hud().line) lines.add(h.hud().line);
      h.player.place(0, 0, 1, 0);
      h.run(3.5);
    }
    expect(lines.size).toBeGreaterThan(3);
    for (const line of lines) expect(line.split(" ").length).toBeLessThan(15);
  });

  it("makes people turn to look at someone running past", () => {
    for (const sprint of [false, true]) {
      const { h, floor } = start();
      h.run(CONFIG.floor.safeStart);
      for (const other of floor.coworkers) Object.assign(other, { x: 9.5, z: 25.5, yaw: 0, pause: 99 });
      const one = floor.coworkers[0]!;
      Object.assign(one, { x: 4, z: 9.5, yaw: 0 });
      h.player.place(1, 0, 6, 0);
      h.run(0.5, { forward: 1, sprint });
      expect(one.yaw < -0.5).toBe(sprint);
    }
  });

  const cleared = { sneaking: 0, sprinting: 0 };
  const caught = { sneaking: 0, walking: 0, sprinting: 0 };
  it.each([0, 1, 2, 3, 4])("can be cleared by a sneaker, keycard spot %i", (spot) => {
    const sneaker = tally(10, spot, play(true, false));
    expect(sneaker.cleared).toBeGreaterThanOrEqual(0.7);
    caught.sneaking += sneaker.mistakes / 5;
    caught.walking += tally(10, spot, play(false, false)).mistakes / 5;
    const sprinter = tally(10, spot, play(false, true));
    caught.sprinting += sprinter.mistakes / 5;
    cleared.sneaking += sneaker.cleared / 5;
    cleared.sprinting += sprinter.cleared / 5;
  }, 60_000);

  it("stops people who don't sneak about twice as often", () => {
    expect(caught.sneaking).toBeLessThan(caught.walking * 0.65);
    expect(caught.sneaking).toBeLessThan(caught.sprinting * 0.65);
    // Running through without looking mostly fails.
    expect(cleared.sprinting).toBeLessThanOrEqual(0.5);
    expect(cleared.sneaking).toBeGreaterThan(cleared.sprinting + 0.25);
  });
});
