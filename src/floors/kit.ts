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
): void {
  const { minX, maxX, maxZ } = bounds;
  const gap = ELEVATOR_FRONT;
  scope.box("ground", { minX, maxX, minY: -T, maxY: 0, minZ: 0, maxZ }, colors.floor);
  scope.box("ceiling", { minX, maxX, minY: height, maxY: height + T, minZ: 0, maxZ }, colors.ceiling);
  scope.box("wall-left", { minX: minX - T, maxX: minX, minY: 0, maxY: height, minZ: 0, maxZ }, colors.wall);
  scope.box("wall-right", { minX: maxX, maxX: maxX + T, minY: 0, maxY: height, minZ: 0, maxZ }, colors.wall);
  scope.box("wall-far", { minX, maxX, minY: 0, maxY: height, minZ: maxZ, maxZ: maxZ + T }, colors.wall);
  scope.box("near-left", { minX, maxX: -gap.halfWidth, minY: 0, maxY: height, minZ: -T, maxZ: 0 }, colors.wall);
  scope.box("near-right", { minX: gap.halfWidth, maxX, minY: 0, maxY: height, minZ: -T, maxZ: 0 }, colors.wall);
  scope.box(
    "near-top",
    { minX: -gap.halfWidth, maxX: gap.halfWidth, minY: gap.height, maxY: height, minZ: -T, maxZ: 0 },
    colors.wall,
  );
}
