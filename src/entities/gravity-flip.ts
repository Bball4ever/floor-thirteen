import { CONFIG } from "../config";
import type { FloorContext } from "../floors/types";

/** Turns the whole floor over on a fixed beat. The doorway always keeps normal gravity. */
export class GravityFlip {
  /** Which way things fall now, away from the doorway. */
  direction: 1 | -1 = 1;
  /** Seconds until the next flip. */
  left: number = CONFIG.gravityFlip.every;
  private warned = false;

  constructor(private readonly ctx: FloorContext) {}

  update(dt: number): void {
    const { player, sound } = this.ctx;
    const c = CONFIG.gravityFlip;
    this.left -= dt;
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
