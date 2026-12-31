import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import { CONFIG } from "../config";
import type { Scope } from "../core/scope";
import type { FloorContext } from "../floors/types";


/** Where it may walk. */
export interface Yard {
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
}

/** Iron from head to toe. He walks straight at whoever is in his tent, and never thinks further than that. */
export class Strongman {
  x: number;
  z: number;
  /** He stops for good once the room is solved. */
  resting = false;
  /** On top of how fast he walks. */
  hurry = 0;
  private readonly mesh: Mesh;
  private walked = 0;

  constructor(private readonly ctx: FloorContext, private readonly yard: Yard, private readonly home: { readonly x: number; readonly z: number }) {
    this.mesh = buildStrongman(ctx.scope);
    [this.x, this.z] = [home.x, home.z];
    this.show();
  }

  private show(): void {
    this.mesh.position.set(this.x, 1.1 + Math.abs(Math.sin(this.walked * 4)) * 0.05, this.z);
  }

  reset(): void {
    [this.x, this.z] = [this.home.x, this.home.z];
    this.show();
  }

  update(dt: number): void {
    const { player, sound } = this.ctx;
    const { speed, reach, wide, near, stride, doorway } = CONFIG.suite.strongman;
    const { x, z } = player.pos;
    const { minX, maxX, minZ, maxZ } = this.yard;
    if (this.resting || x < minX || x > maxX || z < minZ || z > maxZ) return;
    const [dx, dz] = [x - this.x, z - this.z];
    const far = Math.hypot(dx, dz);
    this.ctx.warn(Math.max(0, 1 - far / near), Math.sin(Math.atan2(dx, dz) + Math.PI - player.yaw));
    if (far < reach) return void this.ctx.hit();
    const step = Math.min(far, (speed + this.hurry) * dt);
    // Heavy feet, one after the other.
    if (Math.floor((this.walked + step) / stride) > Math.floor(this.walked / stride)) sound.crack();
    this.walked += step;
    this.x = Math.max(minX + wide, Math.min(maxX - wide, this.x + (dx / far) * step));
    // Never so near the way in that nobody can come back.
    this.z = Math.max(minZ + doorway, Math.min(maxZ - wide, this.z + (dz / far) * step));
    this.mesh.rotation.y = Math.atan2(dx, dz);
    this.show();
  }
}

function buildStrongman(scope: Scope): Mesh {
  const [skin, iron, stripe, white] = ["#d9a47c", "#4d575e", "#b0413a", "#f4ecdc"];
  return scope.cluster("strongman", { x: 0, y: 1.1, z: 0 }, () => {
    const part = (minX: number, maxX: number, minY: number, maxY: number, minZ: number, maxZ: number, color: string, glow = 0.12): void => scope.detail({ minX, maxX, minY, maxY, minZ, maxZ }, color, glow);
    for (const x of [-0.15, 0.15]) {
      scope.round({ x, z: 0, minY: 0, maxY: 0.16, low: 0.13, high: 0.1 }, "#2a2320", 0.12);
      scope.round({ x, z: 0, minY: 0.16, maxY: 0.75, low: 0.09, high: 0.14 }, skin, 0.12);
    }
    // A striped suit, wide at the shoulders.
    [0.72, 0.86, 1, 1.14, 1.28].forEach((y, i) => scope.round({ x: 0, z: 0, minY: y, maxY: y + 0.14, low: 0.24 + i * 0.025, high: 0.265 + i * 0.025 }, i % 2 ? white : stripe, 0.12));
    part(-0.27, 0.27, 0.72, 0.8, -0.24, 0.27, "#2a2320");
    part(-0.07, 0.07, 0.71, 0.81, 0.27, 0.3, "#e8b04a", 0.12);
    // Arms up, holding a bar with a ball on each end.
    for (const x of [-0.42, 0.42]) {
      scope.round({ x, z: 0, minY: 1.28, maxY: 1.6, low: 0.12, high: 0.1 }, skin, 0.12);
      scope.round({ x, z: 0, minY: 1.6, maxY: 2.02, low: 0.09, high: 0.07 }, skin, 0.12);
      part(Math.min(x, x * 0.6), Math.max(x, x * 0.6), 1.28, 1.42, -0.1, 0.1, skin);
    }
    part(-0.85, 0.85, 2.02, 2.08, -0.03, 0.03, iron);
    for (const x of [-0.85, 0.85]) {
      scope.round({ x, z: 0, minY: 1.86, maxY: 1.97, low: 0.12, high: 0.2 }, iron, 0.12);
      scope.round({ x, z: 0, minY: 1.97, maxY: 2.13, low: 0.2, high: 0.2 }, iron, 0.12);
      scope.round({ x, z: 0, minY: 2.13, maxY: 2.24, low: 0.2, high: 0.12 }, iron, 0.12);
    }
    // A bald head, and a very proud mustache.
    scope.round({ x: 0, z: 0, minY: 1.42, maxY: 1.52, low: 0.1, high: 0.12 }, skin, 0.12);
    scope.round({ x: 0, z: 0, minY: 1.52, maxY: 1.72, low: 0.14, high: 0.14 }, skin, 0.12);
    scope.round({ x: 0, z: 0, minY: 1.72, maxY: 1.8, low: 0.14, high: 0.06 }, skin, 0.12);
    part(-0.13, 0.13, 1.57, 1.61, 0.13, 0.17, "#2a2320");
    for (const x of [-0.15, 0.15]) part(x - 0.03, x + 0.03, 1.59, 1.65, 0.11, 0.16, "#2a2320");
    for (const x of [-0.06, 0.06]) part(x - 0.02, x + 0.02, 1.65, 1.69, 0.13, 0.15, "#17120e");
  });
}
