import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import { CONFIG } from "../config";
import { overlaps, type Box } from "../core/physics";
import type { FloorContext } from "../floors/types";
import { carry } from "../floors/fixtures";
import { buildFigure, FIGURE_LIFT } from "./figure";
import type { Yard } from "./strongman";

export interface Spot {
  readonly x: number;
  readonly z: number;
}

/** Where someone ends up who moves like this but may not leave the yard or walk through anything. */
export function mimic(at: Spot, dx: number, dz: number, yard: Yard, blocks: readonly Box[], wide: number): Spot {
  const free = (x: number, z: number): boolean =>
    x >= yard.minX + wide && x <= yard.maxX - wide && z >= yard.minZ + wide && z <= yard.maxZ - wide &&
    !blocks.some((box) => overlaps({ minX: x - wide, maxX: x + wide, minY: 0.1, maxY: 1.7, minZ: z - wide, maxZ: z + wide }, box));
  const x = free(at.x + dx, at.z) ? at.x + dx : at.x;
  return { x, z: free(x, at.z + dz) ? at.z + dz : at.z };
}

/** A mime across a line in the floor. It does whatever you do, as in a mirror, until something is in its way. */
export class Mime {
  at: Spot = { x: 0, z: 0 };
  /** Takes a bow once the room is solved. */
  resting = false;
  private last: Spot | null = null;
  private readonly mesh: Mesh;

  constructor(private readonly ctx: FloorContext, private readonly yard: Yard, private readonly blocks: readonly Box[], /** How far back it waits, and how far to the side of whoever comes in. */ private readonly start: { readonly z: number; readonly lead: number }) {
    this.mesh = buildFigure(ctx.scope, "mime", "#f4efe6", { glow: 0.3, eyes: "#17120e" });
    // Black stripes, white gloves, and a small sad hat.
    const part = (minX: number, maxX: number, minY: number, maxY: number, half: number, color: string): Mesh =>
      ctx.scope.box("mime", { minX, maxX, minY: minY - FIGURE_LIFT, maxY: maxY - FIGURE_LIFT, minZ: -half, maxZ: half }, color, { solid: false, glow: 0.05, moves: true });
    carry(this.mesh, ...[0.9, 1.06, 1.22].map((y) => part(-0.175, 0.175, y, y + 0.07, 0.105, "#2a2624")), part(-0.13, 0.13, 1.78, 1.88, 0.13, "#2a2624"));
    this.reset();
  }

  reset(): void {
    this.at = { x: this.start.lead, z: this.start.z };
    this.last = null;
    this.mesh.position.set(this.at.x, FIGURE_LIFT, this.at.z);
    this.mesh.rotation.y = Math.PI;
  }

  update(): void {
    const { player } = this.ctx;
    const { x, z } = player.pos;
    const { minX, maxX, minZ, maxZ } = this.yard;
    const { reach, wide, near, leap } = CONFIG.suite.mime;
    if (this.resting || x < minX || x > maxX || z < minZ || z > maxZ) return void (this.last = null);
    const last = this.last;
    this.last = { x, z };
    if (last) {
      const [dx, dz] = [x - last.x, z - last.z];
      // Being put somewhere isn't walking.
      if (Math.hypot(dx, dz) < leap) this.at = mimic(this.at, dx, -dz, this.yard, this.blocks, wide);
    } else {
      // It takes its place whenever somebody comes in, so there is no trick to where.
      this.at = { x: Math.max(minX + wide, Math.min(maxX - wide, x + this.start.lead)), z: this.start.z };
    }
    this.mesh.position.set(this.at.x, FIGURE_LIFT, this.at.z);
    this.mesh.rotation.y = Math.PI - player.yaw;
    const far = Math.hypot(this.at.x - x, this.at.z - z);
    this.ctx.warn(Math.max(0, 1 - far / near), Math.sin(Math.atan2(this.at.x - x, this.at.z - z) - player.yaw));
    if (far < reach) this.ctx.hit();
  }
}
