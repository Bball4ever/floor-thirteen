import { CONFIG } from "../config";
import { overlaps, type Box } from "../core/physics";
import type { FloorContext } from "../floors/types";
import { buildFigure, FIGURE_LIFT } from "./figure";

interface Moment {
  time: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  gravity: 1 | -1;
}

/** Repeats the player's exact path a few seconds late. */
export class Copycat {
  /** Where the copy will walk, oldest first. The first entries are where it is now. */
  readonly path: Moment[] = [];
  /** True while the copy is on the floor. */
  visible = false;
  private readonly mesh;
  private time = 0;

  constructor(private readonly ctx: FloorContext, color: string, /** How far behind it walks. Only change it right before a reset. */ public delay: number = CONFIG.copycat.delay) {
    this.mesh = buildFigure(ctx.scope, "copy", color, { glow: 0.35 });
    this.mesh.setEnabled(false);
  }

  /** Where it is, once it is really walking. Nothing while it is only fading in. */
  get at(): Readonly<Moment> | null {
    return this.visible && this.path[0]!.time <= this.time - this.delay ? this.path[0]! : null;
  }

  reset(): void {
    this.path.length = 0;
    this.visible = false;
    this.mesh.setEnabled(false);
  }

  update(dt: number): void {
    const { player } = this.ctx;
    const c = CONFIG.copycat;
    // Someone being held can't get out of the way, so it waits for them.
    if (player.heldFor > 0) return;
    const { x, y, z } = player.pos;
    this.time += dt;
    if (!this.path.length && Math.hypot(x, z) < c.doorRadius) return;
    this.path.push({ time: this.time, x, y, z, yaw: player.yaw, gravity: player.gravity });

    const now = this.time - this.delay;
    while (this.path.length > 1 && this.path[1]!.time <= now) this.path.shift();
    const at = this.path[0]!;
    if (at.time > now + c.appears) return;
    if (!this.visible) {
      this.visible = true;
      this.mesh.setEnabled(true);
    }
    this.mesh.position.set(at.x, at.y + FIGURE_LIFT * at.gravity, at.z);
    this.mesh.rotation.set(0, at.yaw, at.gravity > 0 ? 0 : Math.PI);

    const harmless = Math.hypot(at.x, at.z) < c.doorRadius;
    if (harmless) return;
    const w = c.halfWidth;
    const top = at.gravity > 0 ? at.y + CONFIG.player.height : at.y;
    const body: Box = { minX: at.x - w, maxX: at.x + w, minY: top - CONFIG.player.height, maxY: top, minZ: at.z - w, maxZ: at.z + w };
    const distance = Math.hypot(at.x - x, at.z - z);
    if (distance < c.earshot) {
      this.ctx.warn(1 - distance / c.earshot, Math.sin(Math.atan2(at.x - x, at.z - z) - player.yaw));
    }
    // Until its first step it only stands there, so nobody is hit by something they never saw.
    if (at.time > now) return;
    // A hit sends the player home, and the floor then calls reset().
    if (overlaps(player.box(), body)) this.ctx.hit();
  }
}
