import { describe, expect, it } from "vitest";
import { CONFIG } from "../../src/config";
import { makeRng } from "../../src/core/rng";
import wetFloor, { layTiles } from "../../src/floors/wet-floor.floor";
import type { FloorInstance } from "../../src/floors/types";
import { secondsAt } from "../../src/game/run";
import { drive, tally, type Plan } from "./drive";
import { makeGame } from "./harness";

const SECONDS = secondsAt(12, wetFloor);

/** Counts routes from one ledge to the other that share no tile, by pushing flow through split tiles. */
function separateRoutes(tiles: boolean[][]): number {
  const id = (row: number, col: number, out: number): number => (row * 8 + col) * 2 + out;
  const [source, sink] = [200, 201];
  const links = new Map<number, Map<number, number>>();
  const link = (a: number, b: number): void => {
    for (const [from, to, room] of [[a, b, 1], [b, a, 0]] as const) {
      if (!links.has(from)) links.set(from, new Map());
      links.get(from)!.set(to, (links.get(from)!.get(to) ?? 0) + room);
    }
  };
  tiles.forEach((line, row) =>
    line.forEach((exists, col) => {
      if (!exists) return;
      link(id(row, col, 0), id(row, col, 1));
      if (row === 0) link(source, id(row, col, 0));
      if (row === tiles.length - 1) link(id(row, col, 1), sink);
      for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        if (tiles[row + dr]?.[col + dc]) link(id(row, col, 1), id(row + dr, col + dc, 0));
      }
    }),
  );
  for (let routes = 0; ; routes++) {
    const from = new Map<number, number>([[source, source]]);
    const queue = [source];
    while (queue.length && !from.has(sink)) {
      const at = queue.shift()!;
      for (const [to, room] of links.get(at) ?? []) {
        if (room > 0 && !from.has(to)) {
          from.set(to, at);
          queue.push(to);
        }
      }
    }
    if (!from.has(sink)) return routes;
    for (let at = sink; at !== source; at = from.get(at)!) {
      const back = from.get(at)!;
      links.get(back)!.set(at, links.get(back)!.get(at)! - 1);
      links.get(at)!.set(back, links.get(at)!.get(back)! + 1);
    }
  }
}

/** `remembers` knows which tiles are gone. Otherwise it walks back the way it came. */
const play = (remembers: boolean) => (seed: string, spot: number) =>
  drive<FloorInstance>(wetFloor, { seed, spot, seconds: SECONDS }, ({ h }) => {
    const visited: { x: number; z: number }[] = [];
    return (): Plan => {
      const { x, z } = h.player.pos;
      if (!h.game.hasCard) {
        visited.push({ x, z });
        // On the way out, keep to one half so the other is left for the way home.
        const half = h.game.cardSpot.x <= 0 ? -1 : 1;
        return { avoid: (cx, cz) => remembers && cz > 3 && cz < 21 && cx * half < 0 };
      }
      if (remembers) return {};
      const back = visited.filter((spot) => spot.z < z - 0.6).at(-1);
      return back ? { goal: back, blind: true } : { blind: true };
    };
  });

describe("Wet Floor", () => {
  it("always has two separate ways across, and rows where you must choose", () => {
    for (let i = 0; i < 300; i++) {
      const tiles = layTiles(makeRng(`tiles-${i}`), CONFIG.wetFloor.missing);
      expect(separateRoutes(tiles), `seed ${i}`).toBeGreaterThanOrEqual(2);
      for (const row of [3, 7, 10]) expect(tiles[row]!.filter(Boolean).length).toBe(2);
    }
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
    expect(h.pops).toEqual(["-10"]);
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
