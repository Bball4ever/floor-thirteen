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
  /** Position of the feet, which are on the ceiling while gravity is flipped. */
  readonly pos: Vec3 = { x: 0, y: 0, z: 0 };
  yaw = 0;
  pitch = 0;
  grounded = false;
  /** True for the one step in which a jump starts. */
  jumped = false;
  /** True while really sprinting, not just holding the key. */
  sprinting = false;
  /** 1 is down. -1 is flipped. */
  gravity: 1 | -1 = 1;
  /** How big they are. 1 is normal. Width never changes, so growing can't push them into a wall. */
  size = 1;
  /** From perks: multiplies speed, and how fast sprint refills. */
  haste = 1;
  recovery = 1;
  /** Seconds left of being stuck in place. Looking around still works. */
  heldFor = 0;
  /** For the camera: 0 is upright, 1 is upside down. */
  tilt = 0;
  /** For the camera: how far the view still trails behind the eyes after a flip. */
  eyeLag = 0;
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
    this.gravity = 1;
    this.tilt = this.eyeLag = 0;
    this.size = 1;
    this.heldFor = 0;
  }

  /** Turns the player over where they are. They then fall the new way. */
  setGravity(gravity: 1 | -1): void {
    if (gravity === this.gravity) return;
    const before = this.eye().y;
    this.pos.y += this.gravity * this.height;
    this.gravity = gravity;
    this.grounded = false;
    this.eyeLag += before - this.eye().y;
  }

  restoreStamina(atLeast = 1): void {
    if (this.stamina < atLeast) this.stamina = atLeast;
    this.winded = false;
    this.refillWait = 0;
  }

  /** Turns as the player sees it, which is mirrored in the world while upside down. */
  look(dYaw: number, dPitch: number): void {
    const max = CONFIG.camera.maxPitch;
    this.yaw = (this.yaw + dYaw * this.gravity) % (Math.PI * 2);
    this.pitch = Math.max(-max, Math.min(max, this.pitch + dPitch * this.gravity));
  }

  get height(): number {
    return CONFIG.player.height * this.size;
  }

  /** How fast they go for their size. 1 is normal. */
  get stride(): number {
    return 1 - CONFIG.player.smallSlowdown * (1 - this.size);
  }

  eye(): Vec3 {
    return { x: this.pos.x, y: this.pos.y + this.gravity * CONFIG.player.eyeHeight * this.size, z: this.pos.z };
  }

  box(): Box {
    const w = CONFIG.player.halfWidth;
    const { height } = this;
    const { x, y, z } = this.pos;
    const top = this.gravity > 0 ? y + height : y;
    return { minX: x - w, maxX: x + w, minY: top - height, maxY: top, minZ: z - w, maxZ: z + w };
  }

  step(dt: number, asked: Intent, world: World): void {
    const intent = this.heldFor > 0 ? IDLE : asked;
    this.heldFor = Math.max(0, this.heldFor - dt);
    const c = CONFIG.player;
    const strafe = intent.strafe * this.gravity;
    const length = Math.hypot(intent.forward, intent.strafe);
    const moving = length > 0.01;
    // Nobody sprints backward, so keeping your eyes on something costs you speed.
    const sprinting = (this.sprinting = this.updateSprint(dt, intent.sprint && moving && intent.forward > -0.01));

    const speed = moving ? (sprinting ? c.sprintSpeed : c.walkSpeed) * this.stride * this.haste : 0;
    const scale = moving ? speed / Math.max(1, length) : 0;
    const sin = Math.sin(this.yaw);
    const cos = Math.cos(this.yaw);
    const blend = 1 - Math.exp(-c.response * dt);
    this.vel.x += ((intent.forward * sin + strafe * cos) * scale - this.vel.x) * blend;
    this.vel.z += ((intent.forward * cos - strafe * sin) * scale - this.vel.z) * blend;

    this.jumped = intent.jump && this.grounded;
    if (this.jumped) this.vel.y = this.gravity * Math.sqrt(2 * c.gravity * c.jumpHeight * this.size);
    const pull = c.gravity * this.gravity;
    const fall = this.vel.y * dt - 0.5 * pull * dt * dt;
    this.vel.y -= pull * dt;

    this.move("x", this.vel.x * dt, world);
    this.move("z", this.vel.z * dt, world);
    const fell = this.move("y", fall, world);
    this.grounded = fall * this.gravity < 0 && Math.abs(fell) < Math.abs(fall) - 1e-6;

    const turn = dt / CONFIG.camera.flipSeconds;
    const goal = this.gravity > 0 ? 0 : 1;
    this.tilt += Math.max(-turn, Math.min(turn, goal - this.tilt));
    this.eyeLag *= Math.exp(-dt * CONFIG.camera.flipCatchUp);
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
      this.stamina = Math.min(1, this.stamina + (dt * this.recovery) / c.sprintRefillSeconds);
      if (this.stamina >= c.sprintRestartAt) this.winded = false;
    }
    return sprinting;
  }
}
