import type { FloorInstance } from "../../../src/floors/types";
import wetFloor from "../../../src/floors/wet-floor.floor";
import { secondsAt } from "../../../src/game/run";
import { drive, type Extra, type Plan } from "../drive";

export const SECONDS = secondsAt(12, wetFloor);

/** Counts routes from one ledge to the other that share no tile, by pushing flow through split tiles. */
export function separateRoutes(tiles: boolean[][]): number {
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
export const play = (remembers: boolean) => (seed: string, spot: number, extra: Extra = {}) =>
  drive<FloorInstance>(wetFloor, { seed, spot, seconds: SECONDS, ...extra }, ({ h }) => {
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
