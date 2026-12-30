import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import { CONFIG } from "../config";
import type { Scope } from "../core/scope";
import type { FloorContext } from "../floors/types";
import { carry } from "../floors/fixtures";

/** Where it may walk. */
export interface Yard {
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
}

/** An empty suit of armor. It sees whoever is in its room, and walks straight at them. It never thinks further than that. */
export class Armor {
  x: number;
  z: number;
  /** It stops for good once the room is solved. */
  resting = false;
  private readonly mesh: Mesh;
  private walked = 0;

  constructor(private readonly ctx: FloorContext, private readonly yard: Yard, private readonly home: { readonly x: number; readonly z: number }) {
    this.mesh = buildArmor(ctx.scope);
    [this.x, this.z] = [home.x, home.z];
    this.show();
  }

  private show(): void {
    this.mesh.position.set(this.x, 1.1 + Math.abs(Math.sin(this.walked * 4)) * 0.04, this.z);
  }

  reset(): void {
    [this.x, this.z] = [this.home.x, this.home.z];
    this.show();
  }

  update(dt: number): void {
    const { player, sound } = this.ctx;
    const { speed, reach, wide, near, stride } = CONFIG.possible.armor;
    const { x, z } = player.pos;
    const { minX, maxX, minZ, maxZ } = this.yard;
    if (this.resting || x < minX || x > maxX || z < minZ || z > maxZ) return;
    const [dx, dz] = [x - this.x, z - this.z];
    const far = Math.hypot(dx, dz);
    this.ctx.warn(Math.max(0, 1 - far / near), Math.sin(Math.atan2(dx, dz) + Math.PI - player.yaw));
    if (far < reach) return void this.ctx.hit();
    const step = Math.min(far, speed * dt);
    // Metal feet, one after the other.
    if (Math.floor((this.walked + step) / stride) > Math.floor(this.walked / stride)) sound.crack();
    this.walked += step;
    this.x = Math.max(minX + wide, Math.min(maxX - wide, this.x + (dx / far) * step));
    this.z = Math.max(minZ + wide, Math.min(maxZ - wide, this.z + (dz / far) * step));
    this.mesh.rotation.y = Math.atan2(dx, dz);
    this.show();
  }
}

function buildArmor(scope: Scope): Mesh {
  const part = (minX: number, maxX: number, minY: number, maxY: number, minZ: number, maxZ: number, color = "#9aa5ab", glow = 0.12): Mesh =>
    scope.box("armor", { minX, maxX, minY, maxY, minZ, maxZ }, color, { solid: false, glow, moves: true });
  const body = part(-0.27, 0.27, 0.85, 1.45, -0.17, 0.17);
  carry(body,
    part(-0.22, -0.04, 0, 0.85, -0.12, 0.12, "#7f8a90"), part(0.04, 0.22, 0, 0.85, -0.12, 0.12, "#7f8a90"),
    part(-0.42, -0.27, 0.7, 1.4, -0.1, 0.1, "#7f8a90"), part(0.27, 0.42, 0.7, 1.4, -0.1, 0.1, "#7f8a90"),
    part(-0.46, -0.24, 1.32, 1.52, -0.15, 0.15, "#b7c1c6"), part(0.24, 0.46, 1.32, 1.52, -0.15, 0.15, "#b7c1c6"),
    part(-0.17, 0.17, 1.5, 1.88, -0.17, 0.17, "#b7c1c6"), part(-0.13, 0.13, 1.7, 1.75, 0.17, 0.18, "#17120e", 0),
    // A feather, for style.
    part(-0.04, 0.04, 1.88, 2.1, -0.2, 0.06, "#b0413a", 0.3));
  return body;
}
