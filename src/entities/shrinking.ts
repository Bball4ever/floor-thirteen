import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import { CreateCylinder } from "@babylonjs/core/Meshes/Builders/cylinderBuilder";
import { CONFIG } from "../config";
import { overlaps } from "../core/physics";
import type { FloorContext } from "../floors/types";

interface Cup {
  x: number;
  z: number;
  mesh: Mesh;
  /** Seconds until it is back. */
  gone: number;
}

/** The player keeps getting smaller, and coffee makes them bigger again. Works on any floor, not just Budget Cuts. */
export class Shrinking {
  readonly cups: Cup[];
  /** The size they are on their way to. */
  private goal = 1;

  constructor(private readonly ctx: FloorContext, cups: readonly (readonly [number, number])[]) {
    const { scope } = ctx;
    this.cups = cups.map(([x, z]) => {
      const mesh = scope.own(CreateCylinder("cup", { diameterTop: 0.3, diameterBottom: 0.22, height: 0.36, tessellation: 12 }, scope.scene), "#f4ecdc", 0.25);
      mesh.position.set(x, 0.18, z);
      const band = scope.own(CreateCylinder("band", { diameterTop: 0.31, diameterBottom: 0.27, height: 0.14, tessellation: 12 }, scope.scene), "#b8573a", 0.3);
      band.parent = mesh;
      band.position.y = 0.03;
      return { x, z, mesh, gone: 0 };
    });
  }

  /** Why someone this small can't take a card, or nothing. */
  outOfReach(): string {
    return this.ctx.player.size < CONFIG.budget.cardSize ? "Too high up" : "";
  }

  update(dt: number): void {
    const { player, sound } = this.ctx;
    const c = CONFIG.budget;
    this.goal = Math.max(c.smallest, this.goal - ((1 - c.smallest) / c.shrinkSeconds) * dt);
    for (const cup of this.cups) {
      cup.gone = Math.max(0, cup.gone - dt);
      cup.mesh.setEnabled(cup.gone === 0);
      if (cup.gone > 0 || this.goal > c.full || player.pos.y > c.cupReach) continue;
      if (Math.hypot(player.pos.x - cup.x, player.pos.z - cup.z) > c.cupRange) continue;
      cup.gone = c.cupReturns;
      this.goal = Math.min(1, this.goal + c.cup);
      sound.pickup();
    }
    this.grow(dt);
  }

  /** Changes size a little toward where it is going. Call it after `stop` too, until they are full size. */
  grow(dt: number): void {
    const { player, scope } = this.ctx;
    if (this.goal < player.size) {
      player.size = this.goal;
      return;
    }
    const now = player.size;
    if (now === this.goal) return;
    player.size = Math.min(this.goal, now + CONFIG.budget.growPerSecond * dt);
    const body = player.box();
    // No room to grow under a desk or in a crawl gap. It happens once they're out.
    for (const solid of scope.world.solids) {
      if (overlaps(body, solid)) {
        player.size = now;
        return;
      }
    }
  }

  /** On the way back to full size, with every cup full. */
  reset(): void {
    this.goal = 1;
    for (const cup of this.cups) cup.gone = 0;
  }

  /** The cups go away, and the player starts growing back. */
  stop(): void {
    this.reset();
    for (const cup of this.cups) cup.mesh.setEnabled(false);
  }
}
