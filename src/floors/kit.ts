import { CONFIG } from "../config";
import type { Box } from "../core/physics";
import type { Scope } from "../core/scope";
import type { FloorInstance } from "./types";

const T = 0.2;
/** Outer half-width and height of the elevator front, which fills the gap in the near wall. */
export const ELEVATOR_FRONT = { halfWidth: 1.5, height: 2.6 };

/** Floor, ceiling and four walls, with a gap in the near wall for the elevator. */
export function buildShell(
  scope: Scope,
  bounds: FloorInstance["bounds"],
  height: number,
  colors: { floor: string; wall: string; ceiling: string },
  /** Leaves the ground out between two distances from the elevator. */
  pit?: { from: number; to: number; depth: number },
): void {
  const { minX, maxX, maxZ } = bounds;
  const gap = ELEVATOR_FRONT;
  const bottom = pit ? -pit.depth : 0;
  if (pit) {
    scope.box("ledge-near", { minX, maxX, minY: bottom, maxY: 0, minZ: 0, maxZ: pit.from }, colors.floor);
    scope.box("ledge-far", { minX, maxX, minY: bottom, maxY: 0, minZ: pit.to, maxZ }, colors.floor);
  } else {
    scope.box("ground", { minX, maxX, minY: -T, maxY: 0, minZ: 0, maxZ }, colors.floor);
  }
  scope.box("ceiling", { minX, maxX, minY: height, maxY: height + T, minZ: 0, maxZ }, colors.ceiling);
  scope.box("wall-left", { minX: minX - T, maxX: minX, minY: bottom, maxY: height, minZ: 0, maxZ }, colors.wall);
  scope.box("wall-right", { minX: maxX, maxX: maxX + T, minY: bottom, maxY: height, minZ: 0, maxZ }, colors.wall);
  scope.box("wall-far", { minX, maxX, minY: 0, maxY: height, minZ: maxZ, maxZ: maxZ + T }, colors.wall);
  scope.box("near-left", { minX, maxX: -gap.halfWidth, minY: 0, maxY: height, minZ: -T, maxZ: 0 }, colors.wall);
  scope.box("near-right", { minX: gap.halfWidth, maxX, minY: 0, maxY: height, minZ: -T, maxZ: 0 }, colors.wall);
  scope.box(
    "near-top",
    { minX: -gap.halfWidth, maxX: gap.halfWidth, minY: gap.height, maxY: height, minZ: -T, maxZ: 0 },
    colors.wall,
  );
}

/**
 * A rope across the way in that drops when the safe start ends.
 * Without it, a full sprint crosses most of a floor before anything may hit the player.
 */
export function buildRope(scope: Scope, bounds: FloorInstance["bounds"], z: number, color: string): { box: Box; update(dt: number): void } {
  const { minX, maxX } = bounds;
  const { height, dropSeconds } = CONFIG.rope;
  const box: Box = { minX, maxX, minY: 0, maxY: height, minZ: z - 0.05, maxZ: z + 0.05 };
  const ropes = [0.45, 0.95].map((y) =>
    scope.box("rope", { minX, maxX, minY: y - 0.04, maxY: y + 0.04, minZ: z - 0.04, maxZ: z + 0.04 }, color, { solid: false, moves: true }),
  );
  scope.solid(box);
  let time = 0;
  return {
    box,
    update(dt) {
      time += dt;
      if (time < CONFIG.floor.safeStart) return;
      scope.world.solids.delete(box);
      const left = 1 - (time - CONFIG.floor.safeStart) / dropSeconds;
      ropes.forEach((rope, i) => (left > 0 ? (rope.position.y = [0.45, 0.95][i]! * left) : rope.setEnabled(false)));
    },
  };
}
