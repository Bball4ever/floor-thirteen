import type { Scope } from "./core/scope";

/** The empty room from step 1. The elevator replaces it in step 2. */
export function buildRoom(scope: Scope): void {
  const wall = "#cdbfa6";
  scope.box("floor", { minX: -8, maxX: 8, minY: -0.2, maxY: 0, minZ: -8, maxZ: 8 }, "#7a5c50");
  scope.box("ceiling", { minX: -8, maxX: 8, minY: 3.2, maxY: 3.4, minZ: -8, maxZ: 8 }, "#e9e2d3");
  scope.box("north", { minX: -8, maxX: 8, minY: 0, maxY: 3.2, minZ: 8, maxZ: 8.2 }, wall);
  scope.box("south", { minX: -8, maxX: 8, minY: 0, maxY: 3.2, minZ: -8.2, maxZ: -8 }, wall);
  scope.box("east", { minX: 8, maxX: 8.2, minY: 0, maxY: 3.2, minZ: -8, maxZ: 8 }, wall);
  scope.box("west", { minX: -8.2, maxX: -8, minY: 0, maxY: 3.2, minZ: -8, maxZ: 8 }, wall);
  scope.box("pillar", { minX: 2, maxX: 3, minY: 0, maxY: 3.2, minZ: 2, maxZ: 3 }, "#b7472a");
}
