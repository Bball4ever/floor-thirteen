import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import { CONFIG } from "../config";
import type { Vec3 } from "../core/physics";
import type { FloorContext } from "../floors/types";

/** A glass case over the keycard. The card can be seen, but not taken, until the puzzle is solved. */
export class GlassCase {
  /** Once open, it stays open, even after a hit. */
  open = false;
  private readonly glass: Mesh;

  constructor(private readonly ctx: FloorContext) {
    this.glass = ctx.scope.own(CreateBox("case", { size: CONFIG.puzzle.caseSize }, ctx.scope.scene), "#a9d8e0", 0.2);
    this.glass.material!.alpha = 0.35;
  }

  place({ x, y, z }: Vec3): void {
    this.glass.position.set(x, y, z);
  }

  /** Why the card can't be taken, or nothing. */
  outOfReach(): string {
    return this.open ? "" : "Locked";
  }

  unlock(): void {
    if (this.open) return;
    this.open = true;
    this.glass.setEnabled(false);
    this.ctx.sound.ding();
    this.ctx.say("Something just unlocked.");
  }
}
