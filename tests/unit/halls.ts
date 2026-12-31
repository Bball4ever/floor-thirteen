import type { Box } from "../../src/core/physics";
import { GravityFlip } from "../../src/entities/gravity-flip";
import { Librarian } from "../../src/entities/librarian";
import { Mannequins } from "../../src/entities/mannequins";
import type { FloorDef } from "../../src/floors/types";

// Plain places that only the tests visit, for whatever turns up on more than one floor.

const plain = { number: 1, riddle: "Nothing to see here.", accent: "#1fa79b", allows: [] as const };
const block = ([minX, maxX, minZ, maxZ]: readonly [number, number, number, number], maxY: number): Box => ({ minX, maxX, minY: 0, maxY, minZ, maxZ });

/** Aisles between shelves, each at least 2.4 m wide, with no dead ends. */
const SHELVES = [
  [-8.5, -7.5, 5, 11], [-4.5, -3.5, 6, 12], [-0.5, 0.5, 7, 12], [3.5, 4.5, 5, 11], [7.5, 8.5, 6, 12],
  [-9.5, -5.5, 15, 16], [-2.5, 2.5, 15, 16], [5.5, 9.5, 15, 16],
  [-9, -4.5, 19.5, 20.5], [-1.2, 3.5, 19.5, 20.5], [6.5, 9.5, 19.5, 20.5],
] as const;
const COUNTERS = [[-3, 3, 23.2, 24], [-9, -6, 23.2, 24], [6, 9, 23.2, 24]] as const;
const CARDS = [[10.8, 26.6], [0.5, 26.8], [7.5, 26.8], [-2.5, 26.8], [4, 26.4]] as const;
const HOMES = [[2, 7], [-6, 9], [6, 13.4], [-2, 13.6], [10, 18], [-10, 18], [0, 22]].map(([x, z]) => ({ x: x!, z: z! }));

/** Seven mannequins between shelves, and every card far from the door. */
export const shop: FloorDef = {
  ...plain, id: "shop", name: "Shop",
  build(ctx) {
    const { scope } = ctx;
    const bounds = { minX: -12, maxX: 12, maxZ: 28 };
    scope.solid({ minX: -12, maxX: 12, minY: -1, maxY: 0, minZ: 0, maxZ: 28 });
    for (const shelf of SHELVES) scope.solid(block(shelf, 2.3));
    for (const counter of COUNTERS) scope.solid(block(counter, 1.1));
    const cardSpots = CARDS.map(([x, z]) => {
      scope.solid(block([x - 0.25, x + 0.25, z - 0.25, z + 0.25], 1.1));
      return { x, y: 1.3, z };
    });
    const crowd = new Mannequins(ctx, bounds, HOMES, { height: 3.4 });
    return { bounds, height: 3.4, cardSpots, crowd, update: (dt: number) => crowd.update(dt), onHit: () => crowd.sendHome() };
  },
};

/** An open hall with chosen mannequins, so each rule can be tested alone. */
export function hallWith(homes: readonly { x: number; z: number }[], made: (crowd: Mannequins) => void, wall?: { minX: number; maxX: number; minZ: number; maxZ: number }): FloorDef {
  return {
    ...plain, id: "hall", name: "Hall",
    build(ctx) {
      const bounds = { minX: -10, maxX: 10, maxZ: 30 };
      ctx.scope.solid({ minX: -10, maxX: 10, minY: -1, maxY: 0, minZ: 0, maxZ: 30 });
      if (wall) ctx.scope.solid({ ...wall, minY: 0, maxY: 2.3 });
      const crowd = new Mannequins(ctx, bounds, homes);
      made(crowd);
      return { bounds, height: 3.4, cardSpots: [{ x: 9, y: 1.3, z: 29 }], update: (dt) => crowd.update(dt), onHit: () => crowd.sendHome() };
    },
  };
}

/** Three rows of bookcases, and somebody who likes them quiet. */
export const library: FloorDef = {
  ...plain, id: "library", name: "Library",
  build(ctx) {
    const bounds = { minX: -10, maxX: 10, maxZ: 27 };
    ctx.scope.solid({ minX: -10, maxX: 10, minY: -1, maxY: 0, minZ: 0, maxZ: 27 });
    for (const [z, gap] of [[7, -3], [12, 3], [18, -3]] as const) {
      ctx.scope.solid(block([-7.6, gap - 0.8, z - 0.4, z + 0.4], 2.5));
      ctx.scope.solid(block([gap + 0.8, 7.6, z - 0.4, z + 0.4], 2.5));
    }
    const librarian = new Librarian(ctx, bounds, [{ x: 0, z: 25 }, { x: -8.8, z: 2 }, { x: 8.8, z: 2 }, { x: 8.8, z: 25 }]);
    return { bounds, height: 3.6, cardSpots: [{ x: 9, y: 1.3, z: 26 }], librarian, update: (dt: number) => librarian.update(dt), onHit: () => librarian.reset() };
  },
};

/** A bare room that turns over. The barrier can only be crossed along the ceiling. */
export const flipping: FloorDef = {
  ...plain, id: "flipping", name: "Flipping",
  build(ctx) {
    const bounds = { minX: -7, maxX: 7, maxZ: 26 };
    for (const [minY, maxY] of [[-1, 0], [4.2, 5.2]] as const) ctx.scope.solid({ minX: -7, maxX: 7, minY, maxY, minZ: 0, maxZ: 26 });
    ctx.scope.solid({ minX: -7, maxX: 7, minY: 0, maxY: 2.2, minZ: 14, maxZ: 14.6 });
    const flip = new GravityFlip(ctx);
    return { bounds, height: 4.2, cardSpots: [{ x: 0, y: 2.1, z: 24 }], flip, update: (dt: number) => flip.update(dt) };
  },
};
