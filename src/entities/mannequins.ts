import "@babylonjs/core/Meshes/instancedMesh";
import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import type { InstancedMesh } from "@babylonjs/core/Meshes/instancedMesh";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { CONFIG } from "../config";
import { NavGrid, type Field } from "../core/nav";
import { overlaps, sightBlocked, type Box } from "../core/physics";
import type { Scope } from "../core/scope";
import { canSee } from "../core/view";
import type { FloorContext, FloorInstance } from "../floors/types";

export interface Spot {
  x: number;
  z: number;
}

interface Mannequin {
  home: Spot;
  homeField: Field;
  x: number;
  z: number;
  /** Seconds since it was last seen. */
  unseen: number;
  box: Box;
  mesh: InstancedMesh;
}

/** They move only while you can't see them. Works on any floor, not just the store. */
export class Mannequins {
  readonly all: Mannequin[];
  private readonly nav: NavGrid;
  private readonly chase: Field;
  private chaseCell = -1;

  constructor(private readonly ctx: FloorContext, bounds: FloorInstance["bounds"], homes: readonly Spot[]) {
    const { scope } = ctx;
    const c = CONFIG.mannequins;
    this.nav = new NavGrid(bounds, scope.world.solids, c.halfWidth + 0.04, (x, z) => Math.hypot(x, z) > c.doorRadius);
    this.chase = this.nav.fieldTo(homes[0]!.x, homes[0]!.z);
    const model = buildModel(scope);
    this.all = homes.map((home, i) => {
      const mesh = model.createInstance(`mannequin-${i}`);
      const box: Box = { minX: 0, maxX: 0, minY: 0, maxY: c.height, minZ: 0, maxZ: 0 };
      scope.world.movers.add(box);
      scope.onDispose(() => {
        scope.world.movers.delete(box);
        mesh.dispose();
      });
      const one = { home, homeField: this.nav.fieldTo(home.x, home.z), x: 0, z: 0, unseen: 0, box, mesh };
      place(one, home.x, home.z, ctx.rng() * Math.PI * 2);
      return one;
    });
  }

  /** Straight back to where they started. Used after a hit, while the screen is dark. */
  sendHome(): void {
    for (const one of this.all) {
      place(one, one.home.x, one.home.z, one.mesh.rotation.y);
      one.unseen = 0;
    }
  }

  update(dt: number): void {
    const { player, scope } = this.ctx;
    const c = CONFIG.mannequins;
    const aspect = this.ctx.aspect();
    const playerIsSafe = player.pos.z <= 0 || Math.hypot(player.pos.x, player.pos.z) < c.doorRadius;
    for (const one of this.all) one.unseen = canSee(player, one.box, aspect, scope.world) ? 0 : one.unseen + dt;

    // Near the doorway they lose interest and drift home, so they never crowd the elevator.
    if (playerIsSafe) {
      for (const one of this.all) if (one.unseen >= c.wakeDelay) this.walk(one, one.homeField, one.home, dt);
      return;
    }
    if (!this.ctx.canBeHit()) return;

    const cell = this.nav.cell(player.pos.x, player.pos.z);
    if (cell !== this.chaseCell) {
      this.nav.fieldTo(player.pos.x, player.pos.z, this.chase);
      this.chaseCell = cell;
    }
    let nearest: Mannequin | null = null;
    let nearestDistance = Infinity;
    for (const one of this.all) {
      if (one.unseen < c.wakeDelay) continue;
      this.walk(one, this.chase, player.pos, dt);
      if (this.touching(one)) {
        this.ctx.hit();
        return;
      }
      const distance = Math.hypot(one.x - player.pos.x, one.z - player.pos.z);
      if (distance < nearestDistance) [nearest, nearestDistance] = [one, distance];
    }
    if (nearest && nearestDistance < c.earshot) {
      const angle = Math.atan2(nearest.x - player.pos.x, nearest.z - player.pos.z) - player.yaw;
      this.ctx.warn(1 - nearestDistance / c.earshot, Math.sin(angle));
    }
  }

  private touching(one: Mannequin): boolean {
    const { player, scope } = this.ctx;
    if (!overlaps(player.box(), one.box, CONFIG.mannequins.touchGap)) return false;
    const chest = { x: player.pos.x, y: player.pos.y + 1, z: player.pos.z };
    return !sightBlocked(chest, { x: one.x, y: 1, z: one.z }, scope.world);
  }

  private walk(one: Mannequin, field: Field, target: Spot, dt: number): void {
    const to = this.nav.next(field, one.x, one.z) ?? this.lastStep(one, target);
    if (!to) return;
    const dx = to.x - one.x;
    const dz = to.z - one.z;
    const distance = Math.hypot(dx, dz);
    if (distance < 1e-3) return;
    const step = Math.min(distance, CONFIG.mannequins.speed * dt);
    const x = one.x + (dx / distance) * step;
    const z = one.z + (dz / distance) * step;
    for (const other of this.all) {
      if (other === one) continue;
      const gap = Math.hypot(other.x - x, other.z - z);
      if (gap < CONFIG.mannequins.spacing && gap < Math.hypot(other.x - one.x, other.z - one.z)) return;
    }
    place(one, x, z, Math.atan2(dx, dz));
  }

  /** In the same grid cell as the target, or beside it: go straight there if the way is clear. */
  private lastStep(one: Mannequin, target: Spot): Spot | null {
    const near = Math.hypot(target.x - one.x, target.z - one.z) < 1.5;
    const clear = !sightBlocked({ x: one.x, y: 1, z: one.z }, { x: target.x, y: 1, z: target.z }, this.ctx.scope.world);
    return near && clear ? target : null;
  }
}

function place(one: Mannequin, x: number, z: number, yaw: number): void {
  const w = CONFIG.mannequins.halfWidth;
  one.x = x;
  one.z = z;
  one.box.minX = x - w;
  one.box.maxX = x + w;
  one.box.minZ = z - w;
  one.box.maxZ = z + w;
  one.mesh.position.set(x, 0, z);
  one.mesh.rotation.y = yaw;
}

/** One gray figure made of boxes. Every mannequin is a cheap copy of it. */
function buildModel(scope: Scope): Mesh {
  const part = (width: number, height: number, depth: number, x: number, y: number, z = 0): Mesh => {
    const mesh = CreateBox("part", { width, height, depth }, scope.scene);
    mesh.position.set(x, y, z);
    return mesh;
  };
  const model = Mesh.MergeMeshes(
    [
      part(0.5, 0.05, 0.5, 0, 0.025),
      part(0.13, 0.85, 0.15, -0.1, 0.47),
      part(0.13, 0.85, 0.15, 0.1, 0.47),
      part(0.36, 0.6, 0.2, 0, 1.2),
      part(0.08, 0.62, 0.1, -0.23, 1.15, 0.02),
      part(0.08, 0.62, 0.1, 0.23, 1.15, 0.02),
      part(0.09, 0.08, 0.09, 0, 1.54),
      part(0.2, 0.27, 0.22, 0, 1.71),
      part(0.05, 0.07, 0.05, 0, 1.7, 0.13),
    ],
    true,
  )!;
  model.name = "mannequin-model";
  model.material = scope.material("#d2d2d2");
  model.isVisible = false;
  scope.onDispose(() => model.dispose());
  return model;
}
