import { CONFIG } from "../config";
import type { Intent } from "./player";
import { normalizeKey, type Action, type Settings } from "./settings";

export class Input {
  enabled = false;
  private keys = new Map<string, Action>();
  private sensitivity = 1;
  private readonly held = new Set<string>();
  private readonly pressed = new Set<Action>();
  private mouseX = 0;
  private mouseY = 0;
  private ignoreMouseUntil = 0;
  private dropJumpsUntil = 0;
  /** Browsers that never lock the mouse still turn the view as it moves over the page. */
  private canLock = false;

  constructor() {
    window.addEventListener("keydown", (event) => {
      const action = this.keys.get(normalizeKey(event.code));
      if (!this.enabled || !action || event.ctrlKey || event.metaKey) return;
      event.preventDefault();
      if (!event.repeat) this.pressed.add(action);
      this.held.add(event.code);
    });
    window.addEventListener("keyup", (event) => this.held.delete(event.code));
    document.addEventListener("pointerlockchange", () => {
      if (document.pointerLockElement) this.canLock = true;
      this.ignoreMouseUntil = performance.now() + CONFIG.camera.lockSettleSeconds * 1000;
      this.dropJumpsUntil = performance.now() + CONFIG.camera.lateJumpSeconds * 1000;
    });
    document.addEventListener("mousemove", (event) => {
      if (!this.enabled || (this.canLock && !document.pointerLockElement)) return;
      // timeStamp is when it happened, so a busy page delivering it late changes nothing.
      if (event.timeStamp < this.ignoreMouseUntil) return;
      const max = CONFIG.camera.maxMouseStep;
      if (event.timeStamp < this.dropJumpsUntil && Math.max(Math.abs(event.movementX), Math.abs(event.movementY)) >= max) return;
      this.mouseX += Math.max(-max, Math.min(max, event.movementX));
      this.mouseY += Math.max(-max, Math.min(max, event.movementY));
    });
  }

  apply(settings: Settings): void {
    this.keys = new Map(Object.entries(settings.keys).map(([action, code]) => [code, action as Action]));
    this.sensitivity = settings.sensitivity;
    this.clear();
  }

  /** Forget everything held or queued, so nothing sticks across a pause. */
  clear(): void {
    this.held.clear();
    this.pressed.clear();
    this.mouseX = this.mouseY = 0;
  }

  intent(): Intent {
    return {
      forward: this.axis("back", "forward"),
      strafe: this.axis("left", "right"),
      sprint: this.isHeld("sprint"),
      jump: this.take("jump"),
    };
  }

  /** True once per key press. */
  take(action: Action): boolean {
    return this.pressed.delete(action);
  }

  /** Turn since the last call, in radians. */
  takeLook(): { yaw: number; pitch: number } {
    const turn = CONFIG.camera.mouseSensitivity * this.sensitivity;
    const look = { yaw: this.mouseX * turn, pitch: this.mouseY * turn };
    this.mouseX = this.mouseY = 0;
    return look;
  }

  private isHeld(action: Action): boolean {
    for (const code of this.held) if (this.keys.get(normalizeKey(code)) === action) return true;
    return false;
  }

  private axis(negative: Action, positive: Action): number {
    return Number(this.isHeld(positive)) - Number(this.isHeld(negative));
  }
}
