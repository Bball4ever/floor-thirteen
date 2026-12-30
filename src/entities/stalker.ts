import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import { CONFIG } from "../config";
import { NavGrid, type Field } from "../core/nav";
import { overlaps, type Box } from "../core/physics";
import type { FloorContext, FloorInstance } from "../floors/types";
import { avoidTheirEyes } from "./ambush";
import { FIGURE_LIFT } from "./figure";

export interface StalkerOptions {
  speed: number;
  halfWidth: number;
  earshot: number;
  /** Stays at least this far from the doorway. */
  doorRadius: number;
  /** Solids it walks straight through. */
  ignores?: readonly Box[];
  /** How much longer a step in plain view feels to it. With this it comes around behind. Without, it walks straight at you. */
  sneakCost?: number;
  /** How wide a circle it walks around you to get there, in meters. */
  circles?: number;
}

/** Something that walks the shortest way to the player. It never blocks them, it only catches them. */
export class Stalker {
  x = 0;
  z = 0;
  private readonly nav: NavGrid;
  private readonly field: Field;
  private readonly cost: Uint8Array | undefined;
  private untilReplan = 0;
  /** Comes straight at you, this fast, for as long as it is set. */
  charge = 0;

  constructor(
    private readonly ctx: FloorContext,
    bounds: FloorInstance["bounds"],
    readonly mesh: Mesh,
    private readonly options: StalkerOptions,
  ) {
    const ignores = new Set(options.ignores);
    const solids = [...ctx.scope.world.solids].filter((solid) => !ignores.has(solid));
    this.nav = new NavGrid(bounds, solids, options.halfWidth, (x, z) => Math.hypot(x, z) >= options.doorRadius);
    this.field = this.nav.fieldTo(0, options.doorRadius + 1);
    if (options.sneakCost) this.cost = new Uint8Array(this.nav.size);
  }

  place(x: number, z: number): void {
    Object.assign(this, { x, z, charge: 0 });
    this.untilReplan = 0;
    this.mesh.position.set(x, FIGURE_LIFT, z);
  }

  /** How far it is to walk from here to there. */
  distanceFrom(x: number, z: number): number {
    const { player } = this.ctx;
    const field = this.nav.fieldTo(player.pos.x, player.pos.z);
    if (field[this.nav.cell(x, z)]! < 0) return 0;
    // Follow the same steps chase() takes, corners cut and all.
    let walked = 0;
    let at = { x, z };
    for (let to = this.nav.next(field, x, z); to; to = this.nav.next(field, at.x, at.z)) {
      walked += Math.hypot(to.x - at.x, to.z - at.z);
      at = to;
    }
    return walked;
  }

  /** Takes a step toward the player and says how close it is. */
  chase(dt: number): void {
    const { pos } = this.ctx.player;
    this.untilReplan -= dt;
    if (this.untilReplan <= 0) {
      this.untilReplan = CONFIG.stalkerReplanSeconds;
      if (this.cost && !this.charge) avoidTheirEyes(this.ctx, this.nav, this.cost, this.options.sneakCost!, this.options.circles);
      this.nav.fieldTo(pos.x, pos.z, this.field, this.charge ? undefined : this.cost);
    }
    const near = Math.hypot(pos.x, pos.z) >= this.options.doorRadius;
    const to = this.nav.next(this.field, this.x, this.z) ?? (near ? pos : null);
    if (to) {
      const distance = Math.hypot(to.x - this.x, to.z - this.z);
      if (distance > 1e-3) {
        const step = Math.min(distance, (this.charge || this.options.speed) * dt) / distance;
        this.x += (to.x - this.x) * step;
        this.z += (to.z - this.z) * step;
        this.mesh.rotation.y = Math.atan2(to.x - this.x, to.z - this.z);
      }
    }
    this.mesh.position.set(this.x, FIGURE_LIFT, this.z);
  }

  touching(): boolean {
    const w = this.options.halfWidth;
    const body: Box = { minX: this.x - w, maxX: this.x + w, minY: 0, maxY: CONFIG.mannequins.height, minZ: this.z - w, maxZ: this.z + w };
    return overlaps(this.ctx.player.box(), body);
  }

  /** Lets the player hear and see that it is close. */
  warn(): void {
    const { player } = this.ctx;
    const [dx, dz] = [this.x - player.pos.x, this.z - player.pos.z];
    const distance = Math.hypot(dx, dz);
    if (distance < this.options.earshot) this.ctx.warn(1 - distance / this.options.earshot, Math.sin(Math.atan2(dx, dz) - player.yaw));
  }
}
