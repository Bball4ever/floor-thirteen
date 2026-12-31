import { describe, expect, it } from "vitest";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import { CONFIG } from "../../src/config";
import type { Box } from "../../src/core/physics";
import { makeRng } from "../../src/core/rng";
import wetFloor, { layTiles, PILES, pickLockers } from "../../src/floors/wet-floor.floor";
import { tally } from "./drive";
import { makeGame } from "./harness";
import { play, separateRoutes, type Instance } from "./players/wet-floor";

describe("Wet Floor", () => {
  it("can always be solved: a way out past every target, and another way home, without a wrong tile", () => {
    let wandering = 0;
    for (let i = 0; i < 300; i++) {
      const { tiles, ways, targets, others } = layTiles(makeRng(`tiles-${i}`), CONFIG.wetFloor.missing);
      expect(separateRoutes(tiles), `seed ${i}`).toBeGreaterThanOrEqual(2);
      for (const row of [3, 7, 11]) expect(tiles[row]!.filter(Boolean).length).toBe(2);
      for (const way of ways) {
        expect(way[0]![0]).toBe(0);
        expect(way.at(-1)![0]).toBe(15);
        way.forEach(([row, col], n) => {
          expect(tiles[row]![col]).toBe(true);
          if (n) expect(Math.abs(row - way[n - 1]![0]) + Math.abs(col - way[n - 1]![1])).toBe(1);
        });
        expect(new Set(way.map(String)).size).toBe(way.length);
        // No tile touches one from earlier or from the other way, except the one before it.
        way.forEach(([row, col], n) => way.slice(n + 2).forEach(([r, c]) => expect(Math.abs(row - r) + Math.abs(col - c), `seed ${i}`).toBeGreaterThan(1)));
        wandering += Number(way.length > 18);
      }
      const [out, home] = ways.map((way) => new Set(way.map(String))) as [Set<string>, Set<string>];
      expect([...out].filter((tile) => home.has(tile))).toEqual([]);
      expect(new Set(targets.map(String)).size).toBe(CONFIG.wetFloor.targets);
      for (const tile of targets) expect(out.has(String(tile))).toBe(true);
      expect(others.length).toBe(CONFIG.wetFloor.others);
      for (const tile of others) expect(out.has(String(tile)) || home.has(String(tile))).toBe(false);
    }
    expect(wandering).toBeGreaterThan(200);
  });

  it("has riddles that never fit something they should leave alone", () => {
    for (const { riddle, sink, keep } of PILES) {
      expect(riddle.split(" ").length).toBeLessThan(15);
      expect(sink.length).toBeGreaterThanOrEqual(CONFIG.wetFloor.targets);
      expect(keep.length).toBeGreaterThanOrEqual(CONFIG.wetFloor.others);
      expect(new Set([...sink, ...keep]).size).toBe(sink.length + keep.length);
    }
    expect(new Set(PILES.map(({ riddle }) => riddle)).size).toBe(PILES.length);
  });

  it("opens the case once the right four are gone, and charges only for standing on a wrong one", () => {
    const h = makeGame([wetFloor]);
    h.open();
    const floor = h.game.instance as Instance;
    const right = floor.tiles.filter(({ mark }) => mark?.right);
    const wrong = floor.tiles.filter(({ mark }) => mark && !mark.right);
    expect([right.length, wrong.length]).toEqual([4, 5]);
    while (floor.trail!.at < 2) floor.nextStep!()!.use();
    expect(floor.clue).toBe(floor.pile.riddle);
    expect(floor.notebook!.lines).toContain(`In the locker: ${floor.pile.riddle}\nFour pictures. Step on them, and let them go down.`);
    // Touching the edge of a wrong one from beside it.
    h.player.place(wrong[0]!.x - 0.95, 0, wrong[0]!.z, 0);
    h.run(1 / 60);
    expect(h.pops).toEqual([]);
    for (const [i, tile] of [wrong[1]!, ...right].entries()) {
      expect(h.game.instance.outOfReach!()).toBe("Locked");
      h.player.place(tile.x, 0, tile.z, 0);
      h.run(1 / 30);
      expect(h.pops).toEqual(["-5"]);
      expect(floor.lock.open).toBe(i === 4);
    }
    expect(h.game.instance.outOfReach!()).toBe("");
    // Falling brings the tiles back, but the case stays open and nothing is charged anymore.
    h.run(3);
    expect(h.player.pos.z).toBeLessThan(0.1);
    h.player.place(wrong[1]!.x, 0, wrong[1]!.z, 0);
    const pops = h.pops.length;
    h.run(0.1);
    expect(h.pops.length).toBe(pops);
    expect(floor.lock.open).toBe(true);
  });

  it("has five pipes with their own water, and a clue that says which end to start from", () => {
    const ways = new Set<boolean>();
    for (let i = 0; i < 30; i++) {
      const h = makeGame([wetFloor], { seed: `pipes-${i}` });
      h.open();
      const floor = h.game.instance as Instance;
      expect([...floor.levels].sort()).toEqual([0, 1, 2, 3, 4]);
      ways.add(floor.flow.up);
      expect(floor.clue!.indexOf("driest") < floor.clue!.indexOf("fullest")).toBe(floor.flow.up);
      // Pressing them in that order works, and nothing else is needed.
      const order = [0, 1, 2, 3, 4].map((level) => floor.levels.indexOf(floor.flow.up ? level : 4 - level));
      const valves = floor.usables!.filter(({ label }) => label === "Open the valve");
      for (const at of order) valves[at]!.use();
      expect(floor.trail!.at).toBe(1);
      expect(h.pops).toEqual([]);
    }
    expect(ways.size).toBe(2);
  });

  it("has a mirror that shows exactly one locker, and another that looks like it to anyone who forgets", () => {
    for (let i = 0; i < 50; i++) {
      const numbers = pickLockers(makeRng(`lockers-${i}`));
      expect(new Set(numbers).size).toBe(5);
      const [right, turned] = numbers as [string, string];
      expect(turned).toBe([...right].reverse().join(""));
      expect(turned).not.toBe(right);
      // Nothing that could be read either way.
      for (const number of numbers) expect(number).not.toMatch(/[018]/);
    }
  });

  it("puts every tile back after a fall, and never asks for the same picture twice", () => {
    const h = makeGame([wetFloor]);
    h.open();
    const floor = h.game.instance as Instance;
    const [first] = floor.tiles.filter(({ mark }) => mark?.right);
    h.player.place(first!.x, 0, first!.z, 0);
    h.run(0.1);
    expect(first!.mark!.done).toBe(true);
    h.run(3);
    expect(h.player.pos.z).toBeLessThan(0.1);
    expect(floor.tiles.filter(({ mark }) => mark?.done)).toEqual([first]);
    expect((first as unknown as { mark: { mesh: Mesh } }).mark.mesh.isEnabled()).toBe(false);
    expect((floor.tiles as unknown as { box: Box }[]).every(({ box }) => h.world.solids.has(box))).toBe(true);
    expect(floor.lock.open).toBe(false);
  });

  it("drops a tile soon after it is stepped on, but not under someone who keeps walking", () => {
    const h = makeGame([wetFloor]);
    h.open();
    const solids = h.world.solids.size;
    const { ground } = h.game.instance;
    const x = [-5.25, -3.75, -2.25, -0.75, 0.75, 2.25, 3.75, 5.25].find((at) => ground!(at, 3.75) && ground!(at, 5.25))!;
    h.player.place(x, 0, 2.6, 0);
    h.run(0.5, { forward: 1 });
    expect(h.world.solids.size).toBe(solids);
    h.run(0.5, { forward: 1 });
    expect(h.player.grounded).toBe(true);
    expect(h.world.solids.size).toBeLessThan(solids);
    expect(ground!(x, 3.75)).toBe(false);
  });

  it("costs 10 seconds to fall, then puts every tile back", () => {
    const h = makeGame([wetFloor]);
    h.open();
    h.run(CONFIG.floor.safeStart);
    const solids = h.world.solids.size;
    const { ground } = h.game.instance;
    const x = [-5.25, -3.75, -2.25, -0.75, 0.75, 2.25, 3.75, 5.25].find((at) => ground!(at, 3.75))!;
    h.player.place(x, 0, 3.75, 0);
    h.run(2.5);
    expect(h.pops).toEqual(["-5"]);
    expect(h.player.pos.z).toBeLessThan(0.1);
    expect(h.world.solids.size).toBe(solids);
  });

  it("starts the crossing over for free if you fall while nothing can hurt you", () => {
    const h = makeGame([wetFloor]);
    h.open();
    const solids = h.world.solids.size;
    const { ground } = h.game.instance;
    const x = [-5.25, -3.75, -2.25, -0.75, 0.75, 2.25, 3.75, 5.25].find((at) => ground!(at, 3.75))!;
    h.player.place(x, 0, 3.75, 0);
    h.run(2.5);
    expect(h.pops).toEqual([]);
    expect(h.player.pos.z).toBeLessThan(0.1);
    expect(h.world.solids.size).toBe(solids);
  });

  it.each([0, 1, 2, 3, 4])("is fair to someone who plans and rough on someone who retraces, keycard spot %i", (spot) => {
    const careful = tally(12, spot, play(true));
    const retraces = tally(12, spot, play(false));
    expect(careful.cleared).toBeGreaterThanOrEqual(0.7);
    expect(retraces.unhurt).toBeLessThanOrEqual(0.2);
  }, 60_000);
});
