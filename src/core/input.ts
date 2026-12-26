import { CONFIG } from "../config";
import type { Intent } from "./player";

export type Action =
  | "forward" | "back" | "left" | "right" | "sprint" | "jump" | "interact"
  | "lookLeft" | "lookRight" | "lookUp" | "lookDown";

/** One table, so remapping keys later only means changing this. */
export const DEFAULT_KEYS: Record<string, Action> = {
  KeyW: "forward",
  KeyS: "back",
  KeyA: "left",
  KeyD: "right",
  ShiftLeft: "sprint",
  ShiftRight: "sprint",
  Space: "jump",
  KeyE: "interact",
  ArrowLeft: "lookLeft",
  ArrowRight: "lookRight",
  ArrowUp: "lookUp",
  ArrowDown: "lookDown",
};

export class Input {
  enabled = false;
  private readonly held = new Set<string>();
  private readonly pressed = new Set<Action>();
  private mouseX = 0;
  private mouseY = 0;
  private ignoreMouseUntil = 0;

  constructor(private readonly keys = DEFAULT_KEYS) {
    window.addEventListener("keydown", (event) => {
      const action = this.keys[event.code];
      if (!this.enabled || !action || event.ctrlKey || event.metaKey) return;
      event.preventDefault();
      if (!event.repeat) this.pressed.add(action);
      this.held.add(event.code);
    });
    window.addEventListener("keyup", (event) => this.held.delete(event.code));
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
    const { mouseSensitivity, arrowTurnSpeed } = CONFIG.camera;
    const yaw = this.mouseX * mouseSensitivity + this.axis("lookLeft", "lookRight") * arrowTurnSpeed * dt;
    const pitch = this.mouseY * mouseSensitivity + this.axis("lookUp", "lookDown") * arrowTurnSpeed * dt;
    this.mouseX = this.mouseY = 0;
    return { yaw, pitch };
  }

  private isHeld(action: Action): boolean {
    for (const code of this.held) if (this.keys[code] === action) return true;
    return false;
  }

  private axis(negative: Action, positive: Action): number {
    return Number(this.isHeld(positive)) - Number(this.isHeld(negative));
  }
}
