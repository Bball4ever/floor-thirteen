import { CONFIG } from "../config";

/** Counts a floor down. The time left is also the player's health. */
export class FloorTimer {
  left = 0;
  /** Debug only: nothing takes time away. */
  frozen = false;

  reset(seconds: number): void {
    this.left = seconds;
  }

  get urgent(): boolean {
    return this.left <= CONFIG.floor.urgentAt;
  }

  /** The whole seconds shown on screen. */
  get shown(): number {
    return Math.ceil(this.left - 1e-9);
  }

  /** Returns true when a new second starts inside the final stretch. */
  tick(dt: number): boolean {
    const before = this.shown;
    this.take(dt);
    return this.shown < before && this.urgent && this.left > 0;
  }

  give(seconds: number): void {
    this.left += seconds;
  }

  take(seconds: number): void {
    if (!this.frozen) this.left = Math.max(0, this.left - seconds);
  }
}
