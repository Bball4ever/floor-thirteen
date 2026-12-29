import { CONFIG } from "../config";
import type { FloorContext } from "../floors/types";

/** Keeps the lights on only while the player is going somewhere. */
export class MotionSensor {
  /** True while the lights are off. */
  dark = false;
  /** Seconds it has been dark. */
  still = 0;
  private readonly trail: { time: number; x: number; z: number }[] = [];
  private time = 0;
  private light = 1;
  /** Seconds the lights stay on whatever anyone does. */
  private held = 0;

  constructor(private readonly ctx: FloorContext) {}

  update(dt: number): void {
    const { distance, window, dark, fadeSeconds } = CONFIG.motionLights;
    const { trail } = this;
    const { x, z } = this.ctx.player.pos;
    this.time += dt;
    trail.push({ time: this.time, x, z });
    while (trail[1] && trail[1].time <= this.time - window) trail.shift();
    // Everyone arrives moving, so the lights start on.
    const moving = this.time < window || (this.held -= dt) > 0 || trail.some((at) => Math.hypot(x - at.x, z - at.z) > distance);
    this.dark = !moving;
    this.still = moving ? 0 : this.still + dt;
    this.light = Math.max(dark, Math.min(1, this.light + (moving ? dt : -dt) / fadeSeconds));
    this.ctx.setLight(this.light, true);
  }

  /** Leaves the lights on for a moment, so there is time to read. */
  hold(seconds: number): void {
    this.held = seconds;
  }

  /** Lights fully on, for when this rule begins. */
  start(): void {
    this.light = 1;
    this.reset();
  }

  /** Forgets everything, as if they had just arrived. */
  reset(): void {
    this.trail.length = 0;
    this.time = this.still = this.held = 0;
    this.dark = false;
  }
}
