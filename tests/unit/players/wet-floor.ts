import type { FloorInstance } from "../../../src/floors/types";
import wetFloor, { type Layout } from "../../../src/floors/wet-floor.floor";
import { secondsAt } from "../../../src/game/run";
import { drive, type Extra, type Plan } from "../drive";

export const SECONDS = secondsAt(12, wetFloor);

/** Counts routes from one ledge to the other that share no tile, by pushing flow through split tiles. */
export function separateRoutes(tiles: boolean[][]): number {
  const id = (row: number, col: number, out: number): number => (row * 8 + col) * 2 + out;
  const [source, sink] = [1000, 1001];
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

export type Instance = FloorInstance & {
  layout: Layout;
  tiles: { x: number; z: number; mark: { right: boolean; done: boolean } | null }[];
  levels: number[];
  flow: { up: boolean };
  numbers: string[];
  pile: { riddle: string; sink: readonly string[]; keep: readonly string[] };
  lock: { open: boolean };
};
export const at = ([row, col]: readonly [number, number]) => ({ x: -6 + (col + 0.5) * 1.5, z: 3 + (row + 0.5) * 1.5 });

/** `remembers` knows which tiles are gone. Otherwise it walks back the way it came. */
export const play = (remembers: boolean) => (seed: string, spot: number, extra: Extra = {}) =>
  drive<Instance>(wetFloor, { seed, spot, seconds: SECONDS, ...extra }, ({ h, floor }) => {
    const out = floor.layout.ways[0].map(at);
    // Reads what to sink on solid ground, never on a tile.
    let read = 6.5;
    const visited: { x: number; z: number }[] = [];
    return (): Plan => {
      const { x, z } = h.player.pos;
      if (floor.trail!.at < 2) return {};
      if ((read -= 0.25) > 0) return { wait: true };
      if (!h.game.hasCard) {
        visited.push({ x, z });
        // Out along the way with everything to sink, so the other is left for the way home.
        const avoid = (cx: number, cz: number): boolean => cz > 3 && cz < 27 && !out.some((tile) => Math.abs(tile.x - cx) < 0.75 && Math.abs(tile.z - cz) < 0.75);
        // The rest of the way passes every target by itself. Only the first row can be entered past one.
        const next = floor.tiles.find((tile) => tile.z < 4 && tile.mark?.right && !tile.mark.done && !floor.lock.open);
        const { cardSpot } = h.game;
        return { avoid, goal: next ? { x: next.x, z: next.z } : { x: cardSpot.x, z: cardSpot.z - 0.8 } };
      }
      if (remembers) return {};
      const back = visited.filter((spot) => spot.z < z - 0.6).at(-1);
      return back ? { goal: back, blind: true } : { blind: true };
    };
  });
