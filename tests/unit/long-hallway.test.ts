import { describe, expect, it } from "vitest";
import { CONFIG } from "../../src/config";
import longHallway, { AS_MANY, confused, WALKS, type WalkName } from "../../src/floors/long-hallway.floor";
import type { Usable } from "../../src/floors/types";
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
  const press = (usable: Usable): void => {
    const { x, y, z } = usable.spot;
    h.player.place(x * 0.2, 0, z - 0.6, 0);
    h.run(1 / 60);
    turnTo(h.player, x, y, z);
    h.run(1 / 60);
    expect(h.hud().prompt).toBe(usable.label);
    h.run(1 / 60, {}, true);
  };
  return { h, floor, go, press };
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

  it("shows the picture on both sides of every gate, to whoever comes from either end", () => {
    const { h, floor } = start();
    const pictures = h.scene.meshes.filter((mesh) => mesh.name === "picture" && mesh.position.z > 0 && mesh.position.z < C.stretches[2]!.to + 1);
    expect(pictures.length).toBe(12);
    floor.stretches.forEach(({ from, to }, i) => {
      const [a, b, c, d] = pictures.slice(i * 4, i * 4 + 4) as [typeof pictures[0], typeof pictures[0], typeof pictures[0], typeof pictures[0]];
      for (const near of [a, b]) {
        expect(near.position.z).toBeLessThan(from);
        expect(near.rotation.y).toBe(0);
      }
      for (const far of [c, d]) {
        expect(far.position.z).toBeGreaterThan(to);
        expect(far.rotation.y).toBeCloseTo(Math.PI);
      }
      expect(a.position.x).toBeCloseTo(-b.position.x);
    });
  });

  it("puts two guests on every gate, and only one of them could have written the note", () => {
    const sides = new Set<number>();
    for (let i = 0; i < 80; i++) {
      for (const { name, shown } of start(`gate-${i}`).floor.stretches) {
        expect(new Set(shown).size).toBe(2);
        expect(shown).toContain(name);
        const other = shown.find((one) => one !== name)!;
        expect(confused(name, other)).toBe(false);
        sides.add(shown.indexOf(name));
      }
    }
    expect(sides.size).toBe(2);
  });

  it("asks about the next gate, answers behind it, and keeps it all for the way home", () => {
    const { h, floor, press } = start();
    floor.stretches.forEach(({ to, name }, i) => {
      const line = `Gate ${i + 1}: \u201c${WALKS[name].caption}\u201d`;
      expect(floor.clue).toBe(line);
      const call = floor.nextStep!()!;
      // Past this gate, and before the next.
      expect(call.spot.z).toBeGreaterThan(to + 0.5);
      expect(call.spot.z).toBeLessThan((floor.stretches[i + 1]?.from ?? 99) - 0.5);
      press(call);
      expect(floor.trail!.at).toBe(i + 1);
      expect(floor.notebook!.lines.join("\n")).toContain(line);
    });
    floor.nextStep!()!.use();
    expect(floor.lock.open).toBe(true);
    for (const { name } of floor.stretches) expect(floor.notebook!.lines.join("\n")).toContain(WALKS[name].caption);
    expect(h.pops).toEqual([]);
    for (const { caption } of Object.values(WALKS)) expect(caption.split(" ").length).toBeLessThan(13);
  });

  it("has one key that fits all three numbers, and seven that miss by one thing", () => {
    // Counted by hand, away from the floor.
    const legs: Partial<Record<WalkName, number>> = { ostrich: 2, frog: 4, giraffe: 4 };
    for (let i = 0; i < 60; i++) {
      const { floor } = start(`keys-${i}`);
      const last = legs[floor.stretches[floor.counted]!.name];
      expect(last).toBeDefined();
      floor.trail!.solve(2);
      expect(floor.clue).toContain(`gate ${floor.counted + 1}`);
      const notes = floor.notebook!.lines.join("\n");
      // Nobody hands out the numbers themselves.
      expect(notes).not.toMatch(/number: \d/);
      const said = ["First", "Second"].map((which) => {
        const riddle = notes.match(new RegExp(`${which} number: (.+)\\.`))![1]!;
        return Object.keys(AS_MANY).find((digit) => AS_MANY[digit]!.includes(riddle))!;
      });
      const number = `${said.join("")}${last}`;
      const keys = floor.usables!.map(({ label }) => label.match(/\d+/)![0]);
      expect(new Set(keys).size).toBe(8);
      expect(keys.filter((key) => key === number)).toEqual([number]);
      expect(floor.rooms[0]).toBe(number);
    }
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
    const { h, floor } = start();
    floor.trail!.solve(2);
    const { cardSpot } = h.game;
    expect(floor.outOfReach!()).toBe("Locked");
    floor.nextStep!()!.use();
    expect(floor.outOfReach!()).toBe("");
    h.player.place(cardSpot.x * 0.6, 0, cardSpot.z - 0.9, 0);
    h.run(0.1);
    turnTo(h.player, cardSpot.x, cardSpot.y, cardSpot.z);
    h.run(1 / 60, {}, true);
    expect(h.game.hasCard).toBe(true);
  });
});
