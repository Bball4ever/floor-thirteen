import { CONFIG } from "../config";
import { sweep, type Box, type Vec3, type World } from "./physics";

/** What the player is asking to do this step, whatever device it came from. */
export interface Intent {
  forward: number;
  strafe: number;
  sprint: boolean;
  jump: boolean;
}

export const IDLE: Intent = { forward: 0, strafe: 0, sprint: false, jump: false };

export class Player {
  /** Position of the feet. */
  readonly pos: Vec3 = { x: 0, y: 0, z: 0 };
  yaw = 0;
  pitch = 0;
  grounded = false;
  /** 1 is a full sprint bar. */
  stamina = 1;
  private readonly vel: Vec3 = { x: 0, y: 0, z: 0 };
  private winded = false;
  private refillWait = 0;

  place(x: number, y: number, z: number, yaw: number): void {
    Object.assign(this.pos, { x, y, z });
    Object.assign(this.vel, { x: 0, y: 0, z: 0 });
    this.yaw = yaw;
    this.pitch = 0;
    this.grounded = false;
  }

  restoreStamina(atLeast = 1): void {
    if (this.stamina < atLeast) this.stamina = atLeast;
    this.winded = false;
    this.refillWait = 0;
  }

  look(dYaw: number, dPitch: number): void {
    const max = CONFIG.camera.maxPitch;
    this.yaw = (this.yaw + dYaw) % (Math.PI * 2);
    this.pitch = Math.max(-max, Math.min(max, this.pitch + dPitch));
  }

  eye(): Vec3 {
    return { x: this.pos.x, y: this.pos.y + CONFIG.player.eyeHeight, z: this.pos.z };
  }

  box(): Box {
    const { halfWidth: w, height } = CONFIG.player;
    const { x, y, z } = this.pos;
    return { minX: x - w, maxX: x + w, minY: y, maxY: y + height, minZ: z - w, maxZ: z + w };
  }

  step(dt: number, intent: Intent, world: World): void {
    const c = CONFIG.player;
    const length = Math.hypot(intent.forward, intent.strafe);
    const moving = length > 0.01;
    // Nobody sprints backward, so keeping your eyes on something costs you speed.
    const sprinting = this.updateSprint(dt, intent.sprint && moving && intent.forward > -0.01);

    const speed = moving ? (sprinting ? c.sprintSpeed : c.walkSpeed) : 0;
    const scale = moving ? speed / Math.max(1, length) : 0;
    const sin = Math.sin(this.yaw);
    const cos = Math.cos(this.yaw);
    const blend = 1 - Math.exp(-c.response * dt);
    this.vel.x += ((intent.forward * sin + intent.strafe * cos) * scale - this.vel.x) * blend;
    this.vel.z += ((intent.forward * cos - intent.strafe * sin) * scale - this.vel.z) * blend;

    if (intent.jump && this.grounded) this.vel.y = Math.sqrt(2 * c.gravity * c.jumpHeight);
    const fall = this.vel.y * dt - 0.5 * c.gravity * dt * dt;
    this.vel.y -= c.gravity * dt;

    this.move("x", this.vel.x * dt, world);
    this.move("z", this.vel.z * dt, world);
    const fell = this.move("y", fall, world);
    this.grounded = fall < 0 && fell > fall + 1e-6;
  }

  private move(axis: "x" | "y" | "z", delta: number, world: World): number {
    const allowed = sweep(this.box(), axis, delta, world);
    this.pos[axis] += allowed;
    if (allowed !== delta) this.vel[axis] = 0;
    return allowed;
  }

  private updateSprint(dt: number, wants: boolean): boolean {
    const c = CONFIG.player;
    const sprinting = wants && !this.winded && this.stamina > 0;
    if (sprinting) {
      this.stamina = Math.max(0, this.stamina - dt / c.sprintSeconds);
      this.refillWait = c.sprintRefillDelay;
      if (this.stamina === 0) this.winded = true;
    } else if (this.refillWait > 0) {
      this.refillWait -= dt;
    } else {
      this.stamina = Math.min(1, this.stamina + dt / c.sprintRefillSeconds);
      if (this.stamina >= c.sprintRestartAt) this.winded = false;
    }
    return sprinting;
  }
}
