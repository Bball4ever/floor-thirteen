import { describe, expect, it } from "vitest";
import { CONFIG } from "../../src/config";
import longHallway, { WALKS, type WalkName } from "../../src/floors/long-hallway.floor";
import { sweepSpots } from "./drive";
import { makeGame, turnTo } from "./harness";
import { type Instance, MOVES, play } from "./players/long-hallway";

const C = CONFIG.hallway;
const NAMES = Object.keys(WALKS) as WalkName[];

function start(seed = "test") {
  const h = makeGame([longHallway], { seed });
  h.open();
  h.game.timer.frozen = true;
  const floor = h.game.instance as Instance;
  /** Moves toward +z or -z with someone's walk. */
  const go = (name: WalkName, toward: 1 | -1, seconds: number, sprint = false): void => {
    const { turn = 0, pitch = 0, jump = false } = MOVES[name];
    h.player.yaw = (toward > 0 ? 0 : Math.PI) + turn;
    h.player.pitch = pitch;
    for (let i = 0; i < seconds * 60; i++) h.run(1 / 60, { forward: Math.cos(turn), strafe: -Math.sin(turn), jump, sprint });
  };
  return { h, floor, go };
}

describe("The Long Hallway", () => {
  it("asks for three different walks, always including the rower, and all five turn up", () => {
    const seen = new Set<string>();
    const orders = new Set<string>();
    for (let i = 0; i < 60; i++) {
      const names = start(`walk-${i}`).floor.stretches.map((stretch) => stretch.name);
      expect(new Set(names).size).toBe(3);
      expect(names).toContain("rower");
      names.forEach((name) => seen.add(name));
      orders.add(names.join());
    }
    expect(seen.size).toBe(5);
    expect(orders.size).toBeGreaterThan(15);
  });

  it("lets only the right walk through each stretch, both ways, however fast someone goes", () => {
    for (const name of NAMES) {
      for (const right of [name, ...NAMES.filter((other) => other !== name)]) {
        for (const toward of [1, -1] as const) {
          for (const sprint of [false, true]) {
            const { h, floor, go } = start();
            const { from, to } = floor.stretches[0]!;
            floor.stretches[0]!.name = right;
            h.player.place(0, 0, toward > 0 ? from + 0.6 : to - 0.6, 0);
            h.run(0.1);
            go(name, toward, 7, sprint);
            const passed = toward > 0 ? h.player.pos.z > to : h.player.pos.z < from;
            expect(passed, `${name} on ${right}, ${toward}`).toBe(name === right);
          }
        }
      }
    }
    // Twenty-five pairs, both ways, twice.
  }, 60_000);

  it("isn't fooled by doing everything at once", () => {
    for (const name of NAMES) {
      const { h, floor } = start();
      floor.stretches[0]!.name = name;
      h.player.place(0, 0, floor.stretches[0]!.from + 0.6, 0);
      h.run(0.1);
      // Backward, hopping, and staring at the ceiling.
      h.player.yaw = Math.PI;
      h.player.pitch = -1.2;
      h.run(10, { forward: -1, jump: true });
      expect(h.player.pos.z, name).toBeLessThan(floor.stretches[0]!.to);
    }
  });

  it("never ends for someone who just walks or runs forward", () => {
    for (let seed = 0; seed < 5; seed++) {
      for (const sprint of [false, true]) {
        const { h } = start(`forward-${seed}`);
        h.player.yaw = 0;
        h.run(40, { forward: 1, sprint });
        expect(h.player.pos.z).toBeLessThan(C.stretches[0]!.from + 0.5);
        expect(h.pops).toEqual([]);
      }
    }
  });

  it("can be cleared from every keycard spot by someone who reads the pictures", () => {
    const { cleared, took } = sweepSpots(4, 15, play);
    expect(cleared).toBeGreaterThanOrEqual(0.9);
    // Long enough to be a puzzle.
    expect(took).toBeGreaterThan(30);
  }, 60_000);

  it("shows the right picture and caption to whoever comes, on both ends of every stretch", () => {
    const { h, floor } = start();
    const pictures = h.scene.meshes.filter((mesh) => mesh.name === "picture");
    expect(pictures.length).toBe(6);
    floor.stretches.forEach(({ from, to }, i) => {
      const [near, far] = [pictures[i * 2]!, pictures[i * 2 + 1]!];
      expect(near.position.z).toBeLessThan(from);
      expect(near.rotation.y).toBe(0);
      expect(far.position.z).toBeGreaterThan(to);
      expect(far.rotation.y).toBeCloseTo(Math.PI);
      // On the reader's left, both times.
      expect(near.position.x).toBeLessThan(0);
      expect(far.position.x).toBeGreaterThan(0);
    });
    for (const { caption } of Object.values(WALKS)) expect(caption.split(" ").length).toBeLessThan(15);
  });

  it("slides the walls past, without a gap, and never moves anything solid", () => {
    const { h, floor } = start();
    const { from, to, sliding } = floor.stretches[0]!;
    h.player.place(0, 0, from + 2, 0);
    h.run(0.1);
    const solids = JSON.stringify([...h.world.solids]);
    const at = () => sliding.map(({ mesh }) => mesh.position.z);
    const before = at();
    // Forward is wrong on every walk but the hop, which this isn't.
    h.run(0.5, { forward: 1 });
    const after = at();
    expect(after).not.toEqual(before);
    expect(h.player.pos.z).toBeCloseTo(from + 2, 1);
    expect(after.every((z) => z >= from && z < to)).toBe(true);
    expect(JSON.stringify([...h.world.solids])).toBe(solids);
  });

  it("always lets you walk out of either end", () => {
    for (const { from, to } of C.stretches) {
      const { h } = start();
      h.player.place(0, 0, to - 0.2, 0);
      h.run(1, { forward: 1 });
      expect(h.player.pos.z).toBeGreaterThan(to + 0.5);
      h.player.place(0, 0, from + 0.2, Math.PI);
      h.run(1, { forward: 1 });
      expect(h.player.pos.z).toBeLessThan(from - 0.5);
    }
  });

  it("lets you pick up the keycard in the last room", () => {
    const { h } = start();
    const { cardSpot } = h.game;
    h.player.place(cardSpot.x * 0.6, 0, cardSpot.z - 0.9, 0);
    h.run(0.1);
    turnTo(h.player, cardSpot.x, cardSpot.y, cardSpot.z);
    h.run(1 / 60, {}, true);
    expect(h.game.hasCard).toBe(true);
  });
});
