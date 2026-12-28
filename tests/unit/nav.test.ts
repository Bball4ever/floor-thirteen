import { expect, it } from "vitest";
import { NavGrid } from "../../src/core/nav";
import { overlaps } from "../../src/core/physics";
import { makeRng } from "../../src/core/rng";
import { FLOORS } from "../../src/floors";
import { makeGame } from "./harness";

it.each(FLOORS.map((floor) => [floor.id, floor] as const))("knows every open cell of %s, however wide the walker or fine the grid", (_id, floor) => {
  const h = makeGame([floor]);
  const { bounds } = h.game.instance;
  const rng = makeRng("nav");
  // Some more boxes, on the edges of cells and across the walls, where rounding could go wrong.
  const loose = Array.from({ length: 30 }, () => {
    const x = bounds.minX - 1 + Math.round(rng() * (bounds.maxX - bounds.minX + 2) * 4) / 4;
    const z = -1 + Math.round(rng() * (bounds.maxZ + 2) * 4) / 4;
    const y = Math.round(rng() * 8) / 4;
    return { minX: x, maxX: x + Math.round(rng() * 6) / 4, minY: y, maxY: y + 0.4, minZ: z, maxZ: z + rng() };
  });
  const solids = [...h.world.solids, ...h.world.movers, ...loose];
  const allowed = (x: number, z: number): boolean => Math.hypot(x, z) >= 3;
  for (const [half, tall, step] of [[0.25, [0.1, 1.7], 0.5], [0.35, [1.4, 2.6], 0.5], [0.32, [0.1, 1.7], 0.2]] as const) {
    const grid = new NavGrid(bounds, solids, half, allowed, tall, step);
    for (let i = 0; i < grid.size; i++) {
      const { x, z } = grid.center(i);
      const body = { minX: x - half, maxX: x + half, minY: tall[0], maxY: tall[1], minZ: z - half, maxZ: z + half };
      if (Boolean(grid.free[i]) !== (allowed(x, z) && !solids.some((box) => overlaps(body, box)))) expect.fail(`cell ${x}, ${z}`);
    }
  }
});
