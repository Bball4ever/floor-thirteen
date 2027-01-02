import "@babylonjs/core/Meshes/instancedMesh";
import type { InstancedMesh } from "@babylonjs/core/Meshes/instancedMesh";
import { CONFIG } from "../config";
import { avoidTheirEyes } from "./ambush";
import { NavGrid, type Field } from "../core/nav";
import { overlaps, sightBlocked, type Box } from "../core/physics";
import { canSee } from "../core/view";
import type { FloorContext, FloorInstance } from "../floors/types";
import { buildPose, POSES } from "./poses";

export interface Spot {
  x: number;
  z: number;
}

export interface MannequinOptions {
  /** Floor to ceiling. Needed where gravity flips, since they flip too. */
  height?: number;
  /** Where they may walk. */
  roam?: (x: number, z: number) => boolean;
  /** Doors that open and shut. They never stand in one, open or not. */
  gates?: Iterable<Box>;
  /** They keep their speed while the player is small and slow. */
  tireless?: boolean;
  /** Keycard spots to keep a distance from when homes are picked for them. */
  cards?: readonly Spot[];
}

interface Mannequin {
  home: Spot;
  homeField: Field;
  x: number;
  z: number;
  /** Seconds since it was last seen. */
  unseen: number;
  /** Seconds left to back away, after being stared at. */
  shy: number;
  box: Box;
  /** The pose it is in now. */
  mesh: InstancedMesh;
  /** Itself in every pose. Only one shows at a time. */
  poses: readonly InstancedMesh[];
  pose: number;
  /** Meters walked since it last changed pose. */
  walked: number;
  /** 1 or -1: the side it prefers to pass on. */
  side: number;
}

/** They move only while you can't see them, and circle around to come from behind. Works on any floor, not just the store. */
export class Mannequins {
  readonly all: Mannequin[];
  private nav: NavGrid;
  /** Spots too narrow to share with one of them. */
  private tight: readonly Spot[] = [];
  private readonly known = new Map<1 | -1, { nav: NavGrid; tight: Spot[] }>();
  /** The way they stand now. */
  private direction: 1 | -1 = 1;
  private readonly chase: Field;
  private readonly cost: Uint8Array;
  private untilReplan = 0;
  /** On a break: they wander home while nobody looks, and hunt nobody. */
  resting = false;
  /** Somebody is busy with a puzzle: they only creep, and whoever gets caught at it backs away for a moment. */
  polite = false;
  private rested = false;
  /** False while they are off the floor. */
  here = true;

  /** `homes` are where they start, or how many to spread around at random. */
  constructor(
    private readonly ctx: FloorContext,
    private readonly bounds: FloorInstance["bounds"],
    homes: readonly Spot[] | number,
    private readonly options: MannequinOptions = {},
  ) {
    const { scope } = ctx;
    const c = CONFIG.mannequins;
    ({ nav: this.nav, tight: this.tight } = this.groundFor(1));
    const spots = typeof homes === "number" ? this.pickHomes(homes) : homes;
    this.chase = this.nav.fieldTo(0, c.doorRadius + 1);
    this.cost = new Uint8Array(this.nav.size);
    const models = POSES.map((pose) => buildPose(scope, pose));
    this.all = spots.map((home, i) => {
      const poses = models.map((model) => model.createInstance(`mannequin-${i}`));
      // Never the reaching one to start with. That's for when they get close.
      const pose = 1 + (i % (POSES.length - 1));
      poses.forEach((mesh, n) => mesh.setEnabled(n === pose));
      const mesh = poses[pose]!;
      const box: Box = { minX: 0, maxX: 0, minY: 0, maxY: c.height, minZ: 0, maxZ: 0 };
      scope.world.movers.add(box);
      scope.onDispose(() => {
        scope.world.movers.delete(box);
        for (const each of poses) each.dispose();
      });
      const one = { home, homeField: this.nav.fieldTo(home.x, home.z), x: 0, z: 0, unseen: 0, shy: 0, box, mesh, poses, pose, walked: 0, side: i % 2 ? 1 : -1 };
      this.place(one, home.x, home.z, ctx.rng() * Math.PI * 2);
      return one;
    });
  }

  /** Where they can walk while things fall this way. */
  private groundFor(direction: 1 | -1): { nav: NavGrid; tight: Spot[] } {
    const known = this.known.get(direction);
    if (known) return known;
    const c = CONFIG.mannequins;
    const { height = 0, roam, gates, cards } = this.options;
    // Shut or not, a door is a wall to them, but a person needs room to walk through it.
    const doors = new Set(gates);
    const solids = [...this.ctx.scope.world.solids].filter((solid) => !doors.has(solid));
    const body: [number, number] = direction > 0 ? [0.1, 1.7] : [height - 1.7, height - 0.1];
    const tall = solids.filter((solid) => solid.maxY > body[0] && solid.minY < body[1]);
    // Standing in or right beside a narrow gap would seal it off.
    const { keepClear } = CONFIG.stacked;
    const tight: Spot[] = [];
    if (cards) {
      const everywhere = new NavGrid(this.bounds, solids, CONFIG.player.halfWidth, undefined, body);
      for (let cell = 0; cell < everywhere.size; cell++) {
        const at = everywhere.center(cell);
        if (everywhere.free[cell] && !roomFor(tall, at.x, at.z)) tight.push(at);
      }
    }
    const allowed = (x: number, z: number): boolean =>
      Math.hypot(x, z) > c.doorRadius && (!roam || roam(x, z)) && tight.every((at) => Math.hypot(at.x - x, at.z - z) > keepClear);
    const nav = new NavGrid(this.bounds, [...solids, ...doors], c.halfWidth + 0.04, allowed, body);
    const ground = { nav, tight };
    this.known.set(direction, ground);
    return ground;
  }

  /** Spread out, away from the doorway, the keycards and, mid-floor, the player. */
  private pickHomes(count: number, awayFrom?: Spot): Spot[] {
    const c = CONFIG.stacked;
    const { rng } = this.ctx;
    const cells: Spot[] = [];
    for (let cell = 0; cell < this.nav.size; cell++) {
      const at = this.nav.center(cell);
      const near = awayFrom && Math.hypot(at.x - awayFrom.x, at.z - awayFrom.z) < c.fromPlayer;
      if (this.nav.free[cell] && !near && Math.hypot(at.x, at.z) >= c.fromDoor) cells.push(at);
    }
    const homes: Spot[] = [];
    for (const ease of c.easing) {
      const left = [...cells];
      while (homes.length < count && left.length) {
        const [at] = left.splice(Math.floor(rng() * left.length), 1);
        const far = (spots: readonly Spot[], distance: number): boolean =>
          spots.every((spot) => Math.hypot(spot.x - at!.x, spot.z - at!.z) >= distance * ease);
        if (far(this.options.cards ?? [], c.fromCards) && far(homes, c.apart)) homes.push(at!);
      }
    }
    return homes;
  }

  /** Off the floor completely. */
  vanish(): void {
    this.here = false;
    for (const one of this.all) {
      this.ctx.scope.world.movers.delete(one.box);
      one.mesh.setEnabled(false);
    }
  }

  /** Back on the floor, in new places away from the player. */
  appear(): void {
    this.here = true;
    if (this.direction !== this.ctx.pull.direction) this.flip();
    const homes = this.pickHomes(this.all.length, this.ctx.player.pos);
    this.all.forEach((one, i) => {
      one.home = homes[i] ?? one.home;
      one.unseen = 0;
      this.nav.fieldTo(one.home.x, one.home.z, one.homeField);
      this.place(one, one.home.x, one.home.z, this.ctx.rng() * Math.PI * 2);
      this.ctx.scope.world.movers.add(one.box);
      one.mesh.setEnabled(true);
    });
  }

  /** Everyone changes between the floor and the ceiling. */
  private flip(): void {
    this.direction = this.ctx.pull.direction;
    ({ nav: this.nav, tight: this.tight } = this.groundFor(this.direction));
    this.untilReplan = 0;
    this.nav.fieldTo(this.ctx.player.pos.x, this.ctx.player.pos.z, this.chase);
    for (const one of this.all) {
      this.nav.fieldTo(one.home.x, one.home.z, one.homeField);
      const { x, z } = this.landing(one);
      this.place(one, x, z, one.mesh.rotation.y);
      one.unseen = 0;
    }
  }

  /** Straight across from where it was, or the closest spot that is open and not on top of anyone. */
  private landing(one: Mannequin): Spot {
    const { pos } = this.ctx.player;
    const fits = ({ x, z }: Spot): boolean =>
      Math.hypot(x - pos.x, z - pos.z) >= CONFIG.stacked.landing &&
      this.all.every((other) => other === one || Math.hypot(x - other.x, z - other.z) >= CONFIG.mannequins.minSpacing);
    if (this.open(one.x, one.z) && fits(one)) return one;
    let best: Spot = one.home;
    let nearest = Infinity;
    for (let cell = 0; cell < this.nav.size; cell++) {
      if (!this.nav.free[cell]) continue;
      const at = this.nav.center(cell);
      const distance = Math.hypot(at.x - one.x, at.z - one.z);
      if (distance < nearest && fits(at)) [best, nearest] = [at, distance];
    }
    return best;
  }

  private place(one: Mannequin, x: number, z: number, yaw: number): void {
    const { halfWidth: w, height } = CONFIG.mannequins;
    const up = this.direction > 0;
    const ceiling = this.options.height ?? height;
    Object.assign(one, { x, z });
    Object.assign(one.box, { minX: x - w, maxX: x + w, minY: up ? 0 : ceiling - height, maxY: up ? height : ceiling, minZ: z - w, maxZ: z + w });
    one.mesh.position.set(x, up ? 0 : ceiling, z);
    one.mesh.rotation.set(0, yaw, up ? 0 : Math.PI);
  }

  /** Straight back to where they started. Used after a hit, while the screen is dark. */
  sendHome(): void {
    for (const one of this.all) {
      const { x, z } = one.home;
      this.place(one, x, z, one.mesh.rotation.y);
      one.unseen = one.shy = 0;
      // Arms down again. Nobody is close behind you now.
      if (one.pose === 0) this.strike(one, 1);
    }
  }

  update(dt: number): void {
    const { player, scope } = this.ctx;
    const c = CONFIG.mannequins;
    const aspect = this.ctx.aspect();
    if (this.direction !== this.ctx.pull.direction) this.flip();
    const playerIsSafe = this.resting || player.pos.z <= 0 || Math.hypot(player.pos.x, player.pos.z) < c.doorRadius;
    for (const one of this.all) one.unseen = canSee(player, one.box, aspect, scope.world) ? 0 : one.unseen + dt;

    if (this.polite) for (const one of this.all) if (!one.unseen) one.shy = c.polite.backOff;

    // After a break they notice all over again that you looked away, so there is always a warning first.
    if (this.rested && !this.resting) for (const one of this.all) one.unseen = 0;
    this.rested = this.resting;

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
      this.planAmbush();
    }
    let nearest: Mannequin | null = null;
    let nearestDistance = Infinity;
    for (const one of this.all) {
      if (one.unseen === 0) continue;
      if (one.shy > 0) {
        if (one.unseen >= c.wakeDelay) this.backAway(one, dt);
        continue;
      }
      // The warning starts as soon as you look away, before it can move or touch you.
      if (one.unseen >= c.wakeDelay) {
        this.walk(one, this.chase, player.pos, dt, this.polite ? c.polite.creep : c.speed);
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
  private planAmbush(): void {
    avoidTheirEyes(this.ctx, this.nav, this.cost, CONFIG.mannequins.sneakCost);
    const { player } = this.ctx;
    this.nav.fieldTo(player.pos.x, player.pos.z, this.chase, this.cost);
  }

  private touching(one: Mannequin): boolean {
    const { player, scope } = this.ctx;
    if (!overlaps(player.box(), one.box, CONFIG.mannequins.touchGap)) return false;
    const chest = { x: player.pos.x, y: player.pos.y + player.height * 0.57 * player.gravity, z: player.pos.z };
    return !sightBlocked(chest, { x: one.x, y: this.chest, z: one.z }, scope.world);
  }

  private get chest(): number {
    return this.direction > 0 ? 1 : (this.options.height ?? 0) - 1;
  }

  /** Toward home, but never past whoever stared at it. */
  private backAway(one: Mannequin, dt: number): void {
    const { pos } = this.ctx.player;
    const { x, z } = one;
    const far = (): number => Math.hypot(one.x - pos.x, one.z - pos.z);
    const before = far();
    one.shy -= dt;
    this.walk(one, one.homeField, one.home, dt);
    if (far() < before && far() < CONFIG.mannequins.polite.room) this.place(one, x, z, one.mesh.rotation.y);
  }

  private walk(one: Mannequin, field: Field, target: Spot, dt: number, speed: number = CONFIG.mannequins.speed): void {
    const to = this.nav.next(field, one.x, one.z) ?? this.lastStep(one, target);
    if (!to) return;
    const distance = Math.hypot(to.x - one.x, to.z - one.z);
    if (distance < 1e-3) return;
    const step = Math.min(distance, speed * (this.options.tireless ? 1 : this.ctx.player.stride) * dt);
    const heading = Math.atan2(to.x - one.x, to.z - one.z);
    // If the straight way is taken, slip around it. Each one prefers its own side.
    for (const turn of [0, 0.25, 0.5, -0.25, -0.5]) {
      const angle = heading + turn * Math.PI * one.side;
      const x = one.x + Math.sin(angle) * step;
      const z = one.z + Math.cos(angle) * step;
      if (this.crowded(one, x, z, target) || this.squeezing(one, x, z)) continue;
      if (turn !== 0 && !this.open(x, z)) continue;
      this.place(one, x, z, heading);
      one.walked += step;
      this.changePose(one);
      return;
    }
  }

  /** Every few steps it stands differently. Only called while it walks, so nobody ever sees it change. */
  private changePose(one: Mannequin): void {
    const { poseEvery, reachWithin } = CONFIG.mannequins;
    const { pos } = this.ctx.player;
    const close = pos.z > 0 && Math.hypot(pos.x - one.x, pos.z - one.z) < reachWithin;
    if (close ? one.pose === 0 : one.walked < poseEvery) return;
    one.walked = 0;
    this.strike(one, close ? 0 : 1 + (one.pose % (POSES.length - 1)));
  }

  /** Swaps in the body that stands this way. */
  private strike(one: Mannequin, pose: number): void {
    one.pose = pose;
    const next = one.poses[one.pose]!;
    next.position.copyFrom(one.mesh.position);
    next.rotation.copyFrom(one.mesh.rotation);
    one.mesh.setEnabled(false);
    next.setEnabled(true);
    one.mesh = next;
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

  /** Would this step take it into a narrow place, where freezing could trap someone? */
  private squeezing(one: Mannequin, x: number, z: number): boolean {
    return this.tight.some((at) => {
      const distance = Math.hypot(at.x - x, at.z - z);
      return distance <= CONFIG.stacked.keepClear && distance < Math.hypot(at.x - one.x, at.z - one.z);
    });
  }

  private open(x: number, z: number): boolean {
    return this.nav.free[this.nav.cell(x, z)] === 1 && this.clear(x, z);
  }

  /** The exact spot, not just the middle of its grid cell. */
  private clear(x: number, z: number): boolean {
    const w = CONFIG.mannequins.halfWidth;
    const from = this.direction > 0 ? 0.1 : (this.options.height ?? 0) - 1.7;
    const body = { minX: x - w, maxX: x + w, minY: from, maxY: from + 1.6, minZ: z - w, maxZ: z + w };
    for (const solid of this.ctx.scope.world.solids) if (overlaps(body, solid)) return false;
    return true;
  }

  /** In the same grid cell as the target, or beside it: go straight there if the way is clear. */
  private lastStep(one: Mannequin, target: Spot): Spot | null {
    const near = Math.hypot(target.x - one.x, target.z - one.z) < CONFIG.mannequins.lastStep;
    const clear = !sightBlocked({ x: one.x, y: this.chest, z: one.z }, { x: target.x, y: this.chest, z: target.z }, this.ctx.scope.world);
    return near && clear ? target : null;
  }
}

/** Is there room to walk around someone standing here, both ways? */
function roomFor(solids: readonly Box[], x: number, z: number): boolean {
  const w = CONFIG.mannequins.halfWidth;
  let [left, right, near, far] = [Infinity, Infinity, Infinity, Infinity];
  for (const box of solids) {
    if (box.minZ < z + w && box.maxZ > z - w) {
      if (box.maxX <= x) left = Math.min(left, x - box.maxX);
      else if (box.minX >= x) right = Math.min(right, box.minX - x);
    }
    if (box.minX < x + w && box.maxX > x - w) {
      if (box.maxZ <= z) near = Math.min(near, z - box.maxZ);
      else if (box.minZ >= z) far = Math.min(far, box.minZ - z);
    }
  }
  return Math.min(left + right, near + far) >= CONFIG.stacked.passing;
}
