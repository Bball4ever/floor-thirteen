import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import { CONFIG } from "../config";
import type { Vec3 } from "../core/physics";
import type { FloorContext } from "../floors/types";

const COLORS = ["#e8402f", "#f2c230", "#4f9a52", "#4f86b8", "#ef9ab8"];

/** Paper that rains down once, for whoever finished the last room. */
export class Confetti {
  private readonly sheets: readonly { readonly mesh: Mesh; readonly from: Vec3; readonly speed: number; readonly turn: number }[];
  private time = -1;

  constructor({ scope, rng }: FloorContext, at: Vec3) {
    const { clumps, papers, wide, spread, falls, turn, glow } = CONFIG.confetti;
    const some = (most: number): number => (rng() * 2 - 1) * most;
    this.sheets = Array.from({ length: clumps }, () => {
      const from = { x: at.x + some(wide), y: at.y, z: at.z + some(wide * 0.5) };
      const mesh = scope.cluster("confetti", from, () => {
        for (let i = 0; i < papers; i++) {
          const [x, y, z] = [from.x + some(spread.flat), from.y + some(spread.high), from.z + some(spread.flat)];
          scope.detail({ minX: x - 0.035, maxX: x + 0.035, minY: y - 0.004, maxY: y + 0.004, minZ: z - 0.025, maxZ: z + 0.025 }, COLORS[i % COLORS.length]!, glow);
        }
      });
      mesh.setEnabled(false);
      return { mesh, from, speed: falls.least + rng() * falls.more, turn: some(turn) };
    });
  }

  start(): void {
    this.time = 0;
    for (const { mesh } of this.sheets) mesh.setEnabled(true);
  }

  update(dt: number): void {
    if (this.time < 0) return;
    this.time += dt;
    for (const { mesh, from, speed, turn } of this.sheets) {
      const y = from.y - this.time * speed;
      mesh.position.y = y;
      mesh.rotation.y = this.time * turn;
      if (y < 0.1) mesh.setEnabled(false);
    }
    if (this.time <= CONFIG.confetti.seconds) return;
    this.time = -1;
    for (const { mesh } of this.sheets) mesh.setEnabled(false);
  }
}
