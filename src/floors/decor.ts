import type { Scope } from "../core/scope";
import { fixed, type WallAt } from "./fixtures";

/** Things that only look nice. Nobody bumps into them, nothing hides in them, and all of it is drawn in one go. */

const STEPS = 7;
/** A glow nothing else uses, so only the bulbs go dim. */
const BULB = 0.95;

/** Little flags on a string that sags in the middle, straight along x or z. */
export function garland(scope: Scope, from: readonly [x: number, z: number], to: readonly [x: number, z: number], y: number, colors: readonly string[], flags = 22): void {
  const along = from[1] === to[1];
  for (let i = 0; i < flags; i++) {
    const t = (i + 0.5) / flags;
    const [x, z] = [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t];
    const top = y - 0.9 * t * (1 - t);
    const color = colors[i % colors.length]!;
    // Narrower toward the bottom, in steps small enough to look like a point. Nobody ever sees the edges.
    for (let step = 0; step < STEPS; step++) {
      const half = 0.13 * (1 - (step + 0.4) / STEPS);
      const [maxY, minY] = [top - (step * 0.27) / STEPS, top - ((step + 1) * 0.27) / STEPS];
      if (along) scope.detail({ minX: x - half, maxX: x + half, minY, maxY, minZ: z - 0.005, maxZ: z + 0.005 }, color, 0.1, "ns");
      else scope.detail({ minX: x - 0.005, maxX: x + 0.005, minY, maxY, minZ: z - half, maxZ: z + half }, color, 0.1, "ew");
    }
  }
}

/** One that got away, with its string. `fallen` ones lie on the ground, with the string going up. */
export function balloon(scope: Scope, { x, z }: { x: number; z: number }, ceiling: number, color: string, fallen = false): void {
  const y = (up: number): number => (fallen ? up : ceiling - up);
  const round = (a: number, b: number, atA: number, atB: number): void =>
    scope.round({ x, z, minY: Math.min(y(a), y(b)), maxY: Math.max(y(a), y(b)), low: fallen ? atA : atB, high: fallen ? atB : atA }, color, 0.15);
  round(0, 0.12, 0.1, 0.21);
  round(0.12, 0.28, 0.21, 0.2);
  round(0.28, 0.42, 0.2, 0.05);
  const [low, high] = [y(0.42), y(1.1)].sort((a, b) => a - b) as [number, number];
  scope.detail({ minX: x - 0.006, maxX: x + 0.006, minY: low, maxY: high, minZ: z - 0.006, maxZ: z + 0.006 }, "#f2ead2");
}

/** A ring of little lamps on a chain. */
export function chandelier(scope: Scope, { x, z }: { x: number; z: number }, ceiling: number, metal: string, light: string, drop = 0.8): void {
  const y = ceiling - drop;
  scope.round({ x, z, minY: y, maxY: ceiling, low: 0.02, high: 0.02 }, metal, 0, 6);
  scope.round({ x, z, minY: y - 0.1, maxY: y + 0.06, low: 0.06, high: 0.14 }, metal, 0.1);
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
    const [ax, az] = [x + dx * 0.5, z + dz * 0.5];
    scope.detail({ minX: Math.min(x, ax) - 0.02, maxX: Math.max(x, ax) + 0.02, minY: y - 0.06, maxY: y - 0.02, minZ: Math.min(z, az) - 0.02, maxZ: Math.max(z, az) + 0.02 }, metal);
    scope.round({ x: ax, z: az, minY: y - 0.04, maxY: y + 0.03, low: 0.05, high: 0.08 }, metal);
    scope.round({ x: ax, z: az, minY: y + 0.03, maxY: y + 0.2, low: 0.07, high: 0.03 }, light, BULB, 8);
  }
  // They go dim with the rest of the room.
  scope.dimWithRoom("#ffffff", BULB);
}

/** A long cloth on a rod, high up on a wall. */
export function pennant(scope: Scope, at: WallAt, cloth: string, stripe: string, long = 1.1): void {
  fixed(scope, at, [-0.36, 0.36, 0, 0.05, 0, 0.06], "#5f3d26");
  fixed(scope, at, [-0.3, 0.3, -long, 0, 0.01, 0.03], cloth, 0.08);
  fixed(scope, at, [-0.06, 0.06, -long, 0, 0.03, 0.035], stripe, 0.08);
}

/** Watching. It has never once written anything down. */
export function camera(scope: Scope, at: WallAt): void {
  fixed(scope, at, [-0.03, 0.03, -0.03, 0.03, 0, 0.18], "#3a3a3a");
  fixed(scope, at, [-0.09, 0.09, -0.12, 0.04, 0.16, 0.46], "#5a5f5f");
  fixed(scope, at, [-0.05, 0.05, -0.09, 0.01, 0.46, 0.5], "#1c1c1c");
  fixed(scope, at, [0.05, 0.08, 0, 0.03, 0.46, 0.47], "#d4553f", 0.6);
}
