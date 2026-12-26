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
  /** 1 or -1: the side it prefers to pass on. */
  side: number;
}

/** They move only while you can't see them, and circle around to come from behind. Works on any floor, not just the store. */
export class Mannequins {
  readonly all: Mannequin[];
  private readonly nav: NavGrid;
  private readonly chase: Field;
  private readonly cost: Uint8Array;
  private untilReplan = 0;

  constructor(private readonly ctx: FloorContext, bounds: FloorInstance["bounds"], homes: readonly Spot[]) {
    const { scope } = ctx;
    const c = CONFIG.mannequins;
    this.nav = new NavGrid(bounds, scope.world.solids, c.halfWidth + 0.04, (x, z) => Math.hypot(x, z) > c.doorRadius);
    this.chase = this.nav.fieldTo(homes[0]!.x, homes[0]!.z);
    this.cost = new Uint8Array(this.nav.size);
    const model = buildModel(scope);
    this.all = homes.map((home, i) => {
      const mesh = model.createInstance(`mannequin-${i}`);
      const box: Box = { minX: 0, maxX: 0, minY: 0, maxY: c.height, minZ: 0, maxZ: 0 };
      scope.world.movers.add(box);
      scope.onDispose(() => {
        scope.world.movers.delete(box);
        mesh.dispose();
      });
      const one = { home, homeField: this.nav.fieldTo(home.x, home.z), x: 0, z: 0, unseen: 0, box, mesh, side: i % 2 ? 1 : -1 };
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
    // While you can't be hit they wait, and only then start noticing that you looked away.
    if (!this.ctx.canBeHit()) {
      for (const one of this.all) one.unseen = 0;
      return;
    }

    this.untilReplan -= dt;
    if (this.untilReplan <= 0) {
      this.untilReplan = c.replanSeconds;
      this.planAmbush(aspect);
    }
    let nearest: Mannequin | null = null;
    let nearestDistance = Infinity;
    for (const one of this.all) {
      if (one.unseen === 0) continue;
      // The warning starts as soon as you look away, before it can move or touch you.
      if (one.unseen >= c.wakeDelay) {
        this.walk(one, this.chase, player.pos, dt);
        if (this.touching(one)) {
          this.ctx.hit();
          return;
        }
      }
      const distance = Math.hypot(one.x - player.pos.x, one.z - player.pos.z);
      if (distance < nearestDistance) [nearest, nearestDistance] = [one, distance];
    }
    if (nearest && nearestDistance < c.earshot) {
      const angle = Math.atan2(nearest.x - player.pos.x, nearest.z - player.pos.z) - player.yaw;
      this.ctx.warn(1 - nearestDistance / c.earshot, Math.sin(angle));
    }
  }

  /** Paths to the player that go the long way around whatever they are looking at. */
  private planAmbush(aspect: number): void {
    const { player, scope } = this.ctx;
    const { sneakCost } = CONFIG.mannequins;
    const eye = player.eye();
    const sin = Math.sin(player.yaw);
    const cos = Math.cos(player.yaw);
    const tan = Math.tan(CONFIG.camera.fov / 2) * aspect;
    for (let cell = 0; cell < this.cost.length; cell++) {
      this.cost[cell] = 1;
      if (!this.nav.free[cell]) continue;
      const { x, z } = this.nav.center(cell);
      const ahead = (x - eye.x) * sin + (z - eye.z) * cos;
      const across = Math.abs((x - eye.x) * cos - (z - eye.z) * sin);
      if (ahead > 0 && across < ahead * tan && !sightBlocked(eye, { x, y: eye.y, z }, scope.world)) this.cost[cell] = sneakCost;
    }
    this.nav.fieldTo(player.pos.x, player.pos.z, this.chase, this.cost);
  }

  private touching(one: Mannequin): boolean {
    const { player, scope } = this.ctx;
    if (!overlaps(player.box(), one.box, CONFIG.mannequins.touchGap)) return false;
    const chest = { x: player.pos.x, y: player.pos.y + player.height * 0.57 * player.gravity, z: player.pos.z };
    return !sightBlocked(chest, { x: one.x, y: 1, z: one.z }, scope.world);
  }

  private walk(one: Mannequin, field: Field, target: Spot, dt: number): void {
    const to = this.nav.next(field, one.x, one.z) ?? this.lastStep(one, target);
    if (!to) return;
    const distance = Math.hypot(to.x - one.x, to.z - one.z);
    if (distance < 1e-3) return;
    const step = Math.min(distance, CONFIG.mannequins.speed * dt);
    const heading = Math.atan2(to.x - one.x, to.z - one.z);
    // If the straight way is taken, slip around it. Each one prefers its own side.
    for (const turn of [0, 0.25, 0.5, -0.25, -0.5]) {
      const angle = heading + turn * Math.PI * one.side;
      const x = one.x + Math.sin(angle) * step;
      const z = one.z + Math.cos(angle) * step;
      if (this.crowded(one, x, z, target)) continue;
      if (turn !== 0 && !this.open(x, z)) continue;
      place(one, x, z, heading);
      return;
    }
  }

  /** Would stepping here bump into another one, or crowd one that is ahead? */
  private crowded(one: Mannequin, x: number, z: number, target: Spot): boolean {
    const c = CONFIG.mannequins;
    const left = Math.hypot(target.x - one.x, target.z - one.z);
    return this.all.some((other) => {
      if (other === one) return false;
      const gap = Math.hypot(other.x - x, other.z - z);
      // Moving apart is always fine.
      if (gap >= c.spacing || gap >= Math.hypot(other.x - one.x, other.z - one.z)) return false;
      if (gap < c.minSpacing) return true;
      // Only the one behind waits, and never for one that is frozen, so two can't block each other.
      const ahead = Math.hypot(target.x - other.x, target.z - other.z) < left;
      return ahead && other.unseen >= c.wakeDelay && left > c.closeIn;
    });
  }

  private open(x: number, z: number): boolean {
    const w = CONFIG.mannequins.halfWidth;
    const body = { minX: x - w, maxX: x + w, minY: 0.1, maxY: 1.7, minZ: z - w, maxZ: z + w };
    if (Math.hypot(x, z) <= CONFIG.mannequins.doorRadius) return false;
    for (const solid of this.ctx.scope.world.solids) if (overlaps(body, solid)) return false;
    return true;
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
