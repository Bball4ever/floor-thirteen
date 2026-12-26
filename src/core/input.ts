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

  constructor() {
    window.addEventListener("keydown", (event) => {
      const code = normalizeKey(event.code);
      const action = this.keys.get(code);
      if (!this.enabled || !action || event.ctrlKey || event.metaKey) return;
      event.preventDefault();
      if (!event.repeat) this.pressed.add(action);
      this.held.add(code);
    });
    window.addEventListener("keyup", (event) => this.held.delete(normalizeKey(event.code)));
    document.addEventListener("pointerlockchange", () => {
      this.ignoreMouseUntil = performance.now() + CONFIG.camera.lockSettleSeconds * 1000;
    });
    document.addEventListener("mousemove", (event) => {
      if (!this.enabled || !document.pointerLockElement) return;
      // timeStamp is when it happened, so a busy page delivering it late changes nothing.
      if (event.timeStamp < this.ignoreMouseUntil) return;
      const max = CONFIG.camera.maxMouseStep;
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
  takeLook(dt: number): { yaw: number; pitch: number } {
    const mouseSensitivity = CONFIG.camera.mouseSensitivity * this.sensitivity;
    const arrowTurnSpeed = CONFIG.camera.arrowTurnSpeed * this.sensitivity;
    const yaw = this.mouseX * mouseSensitivity + this.axis("lookLeft", "lookRight") * arrowTurnSpeed * dt;
    const pitch = this.mouseY * mouseSensitivity + this.axis("lookUp", "lookDown") * arrowTurnSpeed * dt;
    this.mouseX = this.mouseY = 0;
    return { yaw, pitch };
  }

  private isHeld(action: Action): boolean {
    for (const code of this.held) if (this.keys.get(code) === action) return true;
    return false;
  }

  private axis(negative: Action, positive: Action): number {
    return Number(this.isHeld(positive)) - Number(this.isHeld(negative));
  }
}
