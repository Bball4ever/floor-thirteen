import { CONFIG } from "../config";
import type { FloorContext } from "../floors/types";

/** Turns the whole floor over on a fixed beat. The doorway always keeps normal gravity. */
export class GravityFlip {
  /** Seconds until the next flip. */
  left: number = CONFIG.gravityFlip.every;
  private warned = false;
  /** Seconds until something else puts everything back. */
  private stopsIn = Infinity;

  constructor(private readonly ctx: FloorContext) {}

  /** Which way things fall now, away from the doorway. */
  get direction(): 1 | -1 {
    return this.ctx.pull.direction;
  }

  set direction(way: 1 | -1) {
    this.ctx.pull.direction = way;
  }

  /** Turns everything over now, then keeps to the beat. Nothing flips again in the last moments before `stop`. */
  start(lasts = Infinity): void {
    this.stopsIn = lasts;
    this.left = 0;
    this.warned = true;
  }

  /** Puts everything back on the floor. */
  stop(): void {
    this.direction = 1;
    this.ctx.player.setGravity(1);
  }

  update(dt: number): void {
    const { player, sound } = this.ctx;
    const c = CONFIG.gravityFlip;
    this.left -= dt;
    this.stopsIn -= dt;
    // A flip this close to the end would be undone at once.
    if (this.stopsIn <= c.warning + 2 * dt) this.left = Math.max(this.left, c.warning + dt);
    if (this.left <= c.warning && !this.warned) {
      this.warned = true;
      sound.warning();
    }
    if (this.left <= 0) {
      this.left += c.every;
      this.warned = false;
      this.direction = this.direction > 0 ? -1 : 1;
      sound.flip();
    }
    if (this.left <= c.warning) this.ctx.alert(0.55 + 0.45 * Math.cos(this.left * Math.PI * 2));

    if (player.pos.z < c.normalBelowZ) player.setGravity(1);
    else if (this.direction > 0 || player.pos.z > c.flippedAboveZ) player.setGravity(this.direction);
  }
}
