import { CreateCylinder } from "@babylonjs/core/Meshes/Builders/cylinderBuilder";
import type { Scope } from "../core/scope";

/** Everything that changes with the time of day, inside and out. */
export interface Look {
  readonly sky: string; readonly skyTop: string; readonly grass: string; readonly marble: string; readonly carpet: string; readonly ceiling: string; readonly wall: string;
  readonly wood: string; readonly glass: string; readonly leaves: string; readonly path: string; readonly sun: string;
  /** How much things shine by themselves. */
  readonly glow: number;
  readonly cloud: string;
  /** Across, up, and half as wide as it is. */
  readonly clouds: readonly (readonly [number, number, number])[];
}

export const DAY: Look = {
  sky: "#a9d8f0", skyTop: "#bfe6fa", grass: "#cfe0b0", marble: "#f1e6cf", carpet: "#b0413a", ceiling: "#fff6e0", wall: "#f3e3c0",
  wood: "#8a5a3c", glass: "#dff4ff", leaves: "#4f9a4a", path: "#e6d9b8", sun: "#ffe27a",
  glow: 1,
  cloud: "#ffffff",
  clouds: [[-3.6, 5.4, 1.5], [-0.6, 7, 1], [5.6, 4.6, 0.9]],
};
export const NIGHT: Look = {
  sky: "#0f1830", skyTop: "#0b1224", grass: "#1c2a24", marble: "#4a4658", carpet: "#6b2329", ceiling: "#2c2940", wall: "#45405a",
  wood: "#3f2a1e", glass: "#5a6f9a", leaves: "#1f3d27", path: "#4b4a5c", sun: "#e6ecff",
  glow: 0.2,
  cloud: "#1d2946",
  clouds: [[-3.6, 5.4, 1.5], [5.6, 4.6, 0.9]],
};

/** The sun or the moon, and some clouds, on the far wall of the sky. */
export function hangSky(scope: Scope, look: Look, maxZ: number): void {
  const sun = scope.own(CreateCylinder("sun", { diameter: 3, height: 0.05, tessellation: 40 }, scope.scene), look.sun, 1);
  sun.rotation.x = Math.PI / 2;
  sun.position.set(2.5, 6, maxZ - 0.05);
  for (const [x, y, wide] of look.clouds) {
    for (const [dx, dy, half] of [[0, 0, 1], [-0.45, 0.22, 0.5], [0.35, 0.3, 0.45]] as const) {
      scope.detail({ minX: x + (dx - half) * wide, maxX: x + (dx + half) * wide, minY: y + dy * wide * 0.8, maxY: y + (dy + 0.3) * wide * 0.8, minZ: maxZ - 0.12 - half * 0.04, maxZ: maxZ - 0.02 }, look.cloud, 0.5 * look.glow, "s");
    }
  }
}
