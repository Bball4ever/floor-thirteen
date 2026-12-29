import type { Box } from "../core/physics";
import type { Scope } from "../core/scope";

/** minX, maxX, minY, maxY, minZ, maxZ around the middle of the piece, with its front toward the elevator. */
type Part = readonly [number, number, number, number, number, number];

interface Place {
  readonly x: number;
  readonly z: number;
}

const place = ({ x, z }: Place, [minX, maxX, minY, maxY, minZ, maxZ]: Part): Box => ({ minX: x + minX, maxX: x + maxX, minY, maxY, minZ: z + minZ, maxZ: z + maxZ });

/** From the pot up: bottom, top, and how wide it is at each. */
const PLANT = [
  [0, 0.38, 0.19, 0.27, "#b8693f"], [0.38, 0.46, 0.3, 0.3, "#cf7f50"], [0.46, 0.47, 0.25, 0.25, "#3b2a1f"],
  [0.47, 0.75, 0.04, 0.04, "#6b4a30"], [0.62, 1.05, 0.42, 0.12, "#3f7a45"], [0.88, 1.3, 0.32, 0.06, "#569a55"], [1.14, 1.55, 0.2, 0, "#74b568"],
] as const;

export function plant(scope: Scope, at: Place): void {
  scope.solid(place(at, [-0.24, 0.24, 0, 0.45, -0.24, 0.24]));
  for (const [minY, maxY, low, high, color] of PLANT) scope.round({ x: at.x, z: at.z, minY, maxY, low, high }, color);
}

const CHAIR: readonly (readonly [Part, string])[] = [
  [[-0.44, 0.44, 0.1, 0.36, -0.38, 0.4], "#4a6f73"], [[-0.46, 0.46, 0.36, 1.05, 0.22, 0.42], "#5b868a"],
  [[-0.46, -0.3, 0.1, 0.6, -0.4, 0.3], "#5b868a"], [[0.3, 0.46, 0.1, 0.6, -0.4, 0.3], "#5b868a"],
  ...([[-1, -1], [-1, 1], [1, -1], [1, 1]] as const).map(([x, z]): readonly [Part, string] => [[x * 0.38 - 0.03, x * 0.38 + 0.03, 0, 0.1, z * 0.33 - 0.03, z * 0.33 + 0.03], "#5f3d26"]),
  [[-0.29, 0.29, 0.36, 0.49, -0.37, 0.22], "#d8b45f"],
];

export function armchair(scope: Scope, at: Place): void {
  scope.solid(place(at, [-0.46, 0.46, 0, 0.5, -0.4, 0.42]));
  scope.solid(place(at, [-0.46, 0.46, 0.5, 1.05, 0.24, 0.42]));
  for (const [part, color] of CHAIR) scope.detail(place(at, part), color);
}
