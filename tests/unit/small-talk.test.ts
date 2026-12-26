import { describe, expect, it } from "vitest";
import { CONFIG } from "../../src/config";
import { tally } from "./drive";
import { C, play, start } from "./players/small-talk";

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
    early.h.player.place(0.9, 0, 11.4, 0);
    early.h.run(CONFIG.floor.safeStart - 1);
    expect(early.h.pops).toEqual([]);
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

  const caught = { sneaking: 0, walking: 0, sprinting: 0 };
  it.each([0, 1, 2, 3, 4])("can be cleared by a sneaker, keycard spot %i", (spot) => {
    const sneaker = tally(10, spot, play(true, false));
    expect(sneaker.cleared).toBeGreaterThanOrEqual(0.7);
    caught.sneaking += sneaker.mistakes / 5;
    caught.walking += tally(10, spot, play(false, false)).mistakes / 5;
    caught.sprinting += tally(10, spot, play(false, true)).mistakes / 5;
  }, 60_000);

  it("stops people who don't sneak about twice as often", () => {
    expect(caught.sneaking).toBeLessThan(caught.walking * 0.65);
    expect(caught.sneaking).toBeLessThan(caught.sprinting * 0.65);
  });
});
