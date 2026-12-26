import "@babylonjs/core/Meshes/instancedMesh";
import { CONFIG } from "../config";
import { World, type Box } from "../core/physics";
import type { Scope } from "../core/scope";
import { TextPanel } from "../core/text-panel";
import { canSee } from "../core/view";
import { buildPose, POSES } from "../entities/poses";
import { ELEVATOR_FRONT } from "./kit";
import type { FloorContext } from "./types";

/**
 * The staff, lined up along the carpet. They can't hurt anyone. But whenever you aren't
 * looking they turn to face you, and the ones you have passed step in behind you.
 */
export class Staff {
  readonly all: { x: number; z: number; side: number; box: Box; mesh: { position: { x: number }; rotation: { y: number } } }[] = [];
  /** Nothing blocks the view here: the lobby's front is glass. */
  private readonly clearView = new World();

  constructor(private readonly ctx: FloorContext) {
    const { scope } = ctx;
    const { rows, aside } = CONFIG.nightShift;
    // The reaching pose is left out. That would look like a threat.
    const models = POSES.slice(1).map((pose) => buildPose(scope, pose));
    for (const z of rows) {
      for (const side of [-1, 1]) {
        const mesh = models[this.all.length % models.length]!.createInstance("staff");
        scope.onDispose(() => mesh.dispose());
        const one = { x: side * aside, z, side, box: { minX: 0, maxX: 0, minY: 0, maxY: 0, minZ: 0, maxZ: 0 }, mesh };
        mesh.position.set(one.x, 0, z);
        // They start out facing each other across the carpet.
        mesh.rotation.y = (-side * Math.PI) / 2;
        this.stand(one, one.x);
        scope.solid(one.box);
        this.all.push(one);
      }
    }
  }

  private spaceAt(x: number, z: number): Box {
    const { halfWidth: w, height } = CONFIG.mannequins;
    return { minX: x - w, maxX: x + w, minY: 0, maxY: height, minZ: z - w, maxZ: z + w };
  }

  private stand(one: Staff["all"][number], x: number): void {
    one.x = one.mesh.position.x = x;
    Object.assign(one.box, this.spaceAt(x, one.z));
  }

  private seen(box: Box): boolean {
    return canSee(this.ctx.player, box, this.ctx.aspect(), this.clearView);
  }

  update(): void {
    const { player } = this.ctx;
    const { closeIn, passedBy } = CONFIG.nightShift;
    for (const one of this.all) {
      if (this.seen(one.box)) continue;
      const x = one.side * closeIn;
      // Where it is going has to be off the screen too.
      if (player.pos.z > one.z + passedBy && one.x !== x && !this.seen(this.spaceAt(x, one.z))) this.stand(one, x);
      one.mesh.rotation.y = Math.atan2(player.pos.x - one.x, player.pos.z - one.z);
    }
  }
}

/** Where the street should be, there's an elevator. It looks just like the one you came in. */
export function buildWayBack(scope: Scope, z: number, street: { halfWidth: number; hedge: string }): void {
  const { halfWidth: wide, height: tall } = ELEVATOR_FRONT;
  const [gap, deep] = [0.8, 2.8];
  const slab = (name: string, minX: number, maxX: number, minY: number, maxY: number, minZ: number, maxZ: number, color: string, glow = 0) =>
    scope.box(name, { minX, maxX, minY, maxY, minZ, maxZ }, color, { glow });
  // Only for looks. A solid one, however thin, would be a step nobody can walk up.
  scope.box("back-floor", { minX: -wide, maxX: wide, minY: 0, maxY: 0.03, minZ: z + 0.2, maxZ: z + deep }, "#7b2f35", { solid: false, glow: 0.2 });
  slab("back-ceiling", -wide, wide, tall, tall + 0.2, z, z + deep, "#fff1cf", 0.45);
  slab("back-wall", -wide, wide, 0, tall, z + deep, z + deep + 0.2, "#ead9b8");
  for (const side of [-1, 1]) {
    const [near, far] = [gap * side, wide * side].sort((a, b) => a - b) as [number, number];
    // Nothing to see around the sides, and no way there.
    const [from, to] = [wide * side, street.halfWidth * side].sort((a, b) => a - b) as [number, number];
    slab("back-hedge", from, to, 0, tall, z, z + 0.4, street.hedge);
    slab("back-front", near, far, 0, tall, z, z + 0.2, "#8a5a3c", 0.2);
    slab("back-side", side * wide - 0.1, side * wide + 0.1, 0, tall, z + 0.2, z + deep, "#ead9b8");
  }
  slab("back-top", -gap, gap, 2.2, tall, z, z + 0.2, "#8a5a3c", 0.2);
  const y = (2.2 + tall) / 2;
  new TextPanel(scope, "back-display", { width: 0.9, height: 0.3, size: 0.75, background: "#17120e", font: "monospace", at: { x: 0, y, z: z - 0.01 }, facing: 0 }).set("▲ 1", "#ffc861");
  new TextPanel(scope, "back-sign", { width: 1.7, height: 0.8, size: 0.2, background: "#f3e7cd", frame: "#8a5a3c", at: { x: 0, y: 1.6, z: z + deep - 0.02 }, facing: 0 }).set("Congratulations.\nYou start tonight.", "#3a2a1c");
}
