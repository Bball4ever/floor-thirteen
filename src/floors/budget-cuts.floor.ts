import { CreateCylinder } from "@babylonjs/core/Meshes/Builders/cylinderBuilder";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import { CONFIG } from "../config";
import type { Paint } from "../core/paint";
import { NavGrid, type Field } from "../core/nav";
import { overlaps, sightBlocked, type Box } from "../core/physics";
import { buildShell, hangPosters } from "./kit";
import type { FloorDef } from "./types";

const HEIGHT = 3.2;
/** Low gaps only a small person fits through. */
const CRAWL = 0.65;

/** Walls across the room, with a doorway at one end and a crawl gap near the middle. */
const WALLS = [
  { z: 8, door: 8.2, crawl: -1.25 },
  { z: 16, door: -8.2, crawl: 2.25 },
] as const;

const DESKS = [
  [-6, 4.5], [5, 4], [-6.5, 11.5], [-1, 12.5], [6, 12], [-3, 20], [4.5, 19],
] as const;

const CARD_SPOTS = [[-8, 22.5], [-2.5, 23], [3, 22.5], [8, 22.5], [8, 18.5]] as const;

const CUPS = [
  [2, 3], [-8.5, 6], [8.5, 6], [3, 10], [-8.5, 10], [-4, 14], [8.8, 14], [-8.5, 18.5], [0.5, 18.5], [6, 21.5], [-5.5, 21.5],
] as const;

const CHAIRS = [[-3, 5.5], [2.5, 13.5], [0.5, 21]] as const;
/** Places the chairs drift between. */
const STOPS = [
  [-8, 3], [0, 5.5], [8, 3], [-8, 13.5], [2, 10.5], [8.5, 10.5], [-8, 20], [1, 20.5], [8, 20.5],
] as const;
const CHAIR_HALF = 0.32;

interface Chair {
  x: number;
  z: number;
  home: readonly [number, number];
  mesh: Mesh;
  field: Field;
  untilPlan: number;
  hunting: boolean;
  /** How long it has been coming. */
  huntedFor: number;
  goal: readonly [number, number];
}

const PAINTS: Record<string, { paint: Paint }> = {
  wall: { paint: { pattern: "wallpaper", accent: "#b8573a", height: HEIGHT } },
  lintel: { paint: { pattern: "wallpaper", accent: "#b8573a", height: HEIGHT } },
};

const budgetCuts: FloorDef = {
  id: "budget-cuts",
  number: 8,
  name: "Budget Cuts",
  riddle: "It's not that your problems are getting bigger.",
  accent: "#b8573a",
  allows: ["mannequins", "bad-lights"],
  timeBonus: CONFIG.budget.timeBonus,
  build(ctx) {
    const { scope, player, rng, sound } = ctx;
    const c = CONFIG.budget;
    const bounds = { minX: -10, maxX: 10, maxZ: 24 };
    buildShell(scope, bounds, HEIGHT, { floor: "#6f7f86", wall: "#d6c8a6", ceiling: "#e9e2cf", accent: "#b8573a", ground: "tiles" });
    hangPosters(scope, bounds, "#b8573a", [
      { wall: "door", along: -2.7, text: "We cut the budget in half.\nThen we did it again." },
      { wall: "door", along: 2.7, text: "Free coffee.\nFor now." },
    ]);
    const slab = (name: string, minX: number, maxX: number, minZ: number, maxZ: number, minY: number, maxY: number, color: string) =>
      scope.box(name, { minX, maxX, minY, maxY, minZ, maxZ }, color, PAINTS[name]);

    for (const { z, door, crawl } of WALLS) {
      const cuts = [[door - 1, door + 1, HEIGHT], [crawl - 0.8, crawl + 0.8, CRAWL]].sort((a, b) => a[0]! - b[0]!);
      let from: number = bounds.minX;
      for (const [left, right, top] of cuts) {
        slab("wall", from, left!, z - 0.12, z + 0.12, 0, HEIGHT, "#c2a878");
        if (top! < HEIGHT) slab("lintel", left!, right!, z - 0.12, z + 0.12, top!, HEIGHT, "#a88c5c");
        from = right!;
      }
      slab("wall", from, bounds.maxX, z - 0.12, z + 0.12, 0, HEIGHT, "#c2a878");
    }
    const desk = (x: number, z: number, top: number): void => {
      slab("desk", x - 1, x + 1, z - 0.45, z + 0.45, top - 0.08, top, "#7a5236");
      // Legs only, so a small person can walk underneath.
      for (const dx of [-0.92, 0.92]) slab("leg", x + dx - 0.06, x + dx + 0.06, z - 0.4, z + 0.4, 0, top - 0.08, "#4f3a2c");
    };
    for (const [x, z] of DESKS) desk(x, z, 0.85);
    const cardSpots = CARD_SPOTS.map(([x, z]) => {
      slab("cabinet", x - 0.2, x + 0.2, z - 0.2, z + 0.2, 0, 1.1, "#8d8f8a");
      return { x, y: 1.35, z };
    });

    const cups = CUPS.map(([x, z]) => {
      const mesh = scope.own(CreateCylinder("cup", { diameterTop: 0.3, diameterBottom: 0.22, height: 0.36, tessellation: 12 }, scope.scene), "#f4ecdc", 0.25);
      mesh.position.set(x, 0.18, z);
      const band = scope.own(CreateCylinder("band", { diameterTop: 0.31, diameterBottom: 0.27, height: 0.14, tessellation: 12 }, scope.scene), "#b8573a", 0.3);
      band.parent = mesh;
      band.position.y = 0.03;
      return { x, z, mesh, gone: 0 };
    });

    const nav = new NavGrid(bounds, scope.world.solids, CHAIR_HALF, (x, z) => Math.hypot(x, z) >= c.doorRadius);
    const chairs: Chair[] = CHAIRS.map((home) => {
      const mesh = scope.box("chair", { minX: -0.3, maxX: 0.3, minY: 0.46, maxY: 0.56, minZ: -0.3, maxZ: 0.3 }, "#2f3a44", { solid: false, moves: true });
      for (const [w, minY, maxY, dz, d] of [[0.05, -0.4, -0.05, 0, 0.05], [0.28, 0.1, 0.65, -0.27, 0.04], [0.3, -0.48, -0.42, 0, 0.3]] as const) {
        const part = scope.box("chair", { minX: -w, maxX: w, minY, maxY, minZ: dz - d, maxZ: dz + d }, "#2f3a44", { solid: false, moves: true });
        part.parent = mesh;
      }
      return { x: home[0], z: home[1], home, mesh, field: nav.fieldTo(home[0], home[1]), untilPlan: 0, hunting: false, huntedFor: 0, goal: home };
    });

    let goal = 1;
    const grow = (dt: number): void => {
      if (goal < player.size) {
        player.size = goal;
        return;
      }
      const size = Math.min(goal, player.size + c.growPerSecond * dt);
      const now = player.size;
      player.size = size;
      const body = player.box();
      // No room to grow under a desk or in a crawl gap. It happens once they're out.
      for (const solid of scope.world.solids) {
        if (overlaps(body, solid)) {
          player.size = now;
          return;
        }
      }
    };

    const bodyAt = (x: number, z: number): Box => ({ minX: x - CHAIR_HALF, maxX: x + CHAIR_HALF, minY: 0.05, maxY: 1, minZ: z - CHAIR_HALF, maxZ: z + CHAIR_HALF });

    const roll = (chair: Chair, dt: number): void => {
      const { pos } = player;
      const away = Math.hypot(pos.x - chair.x, pos.z - chair.z);
      const small = player.size < c.stepSize;
      const eye = { x: chair.x, y: 0.5, z: chair.z };
      chair.untilPlan -= dt;
      if (chair.untilPlan <= 0) {
        chair.untilPlan = c.replanSeconds;
        chair.hunting =
          small && away < c.chairSees && Math.hypot(pos.x, pos.z) > c.doorRadius && ctx.canBeHit() &&
          !sightBlocked(eye, { x: pos.x, y: pos.y + player.height * 0.7, z: pos.z }, scope.world);
        if (chair.hunting) nav.fieldTo(pos.x, pos.z, chair.field);
        else {
          if (Math.hypot(chair.goal[0] - chair.x, chair.goal[1] - chair.z) < 0.6) chair.goal = STOPS[Math.floor(rng() * STOPS.length)]!;
          nav.fieldTo(chair.goal[0], chair.goal[1], chair.field);
        }
      }
      chair.huntedFor = chair.hunting ? chair.huntedFor + dt : 0;
      const to = nav.next(chair.field, chair.x, chair.z) ?? (chair.hunting ? pos : null);
      if (to) {
        const distance = Math.hypot(to.x - chair.x, to.z - chair.z);
        const step = Math.min(distance, (chair.hunting ? c.chairSpeed : c.chairWanders) * dt) / (distance || 1);
        const [x, z] = [chair.x + (to.x - chair.x) * step, chair.z + (to.z - chair.z) * step];
        // Someone hiding under a desk is out of reach, so it waits beside it.
        if (distance > 0.01 && nav.free[nav.cell(x, z)]) {
          chair.mesh.rotation.y = Math.atan2(to.x - chair.x, to.z - chair.z);
          [chair.x, chair.z] = [x, z];
        }
      }
      chair.mesh.position.set(chair.x, 0.51, chair.z);
      if (small && away < c.earshot) ctx.warn((1 - away / c.earshot) * (chair.hunting ? 1 : 0.5), Math.sin(Math.atan2(chair.x - pos.x, chair.z - pos.z) - player.yaw));
      if (small && chair.huntedFor >= c.fairWarning && overlaps(player.box(), bodyAt(chair.x, chair.z))) ctx.hit();
    };

    const instance = {
      bounds,
      height: HEIGHT,
      cardSpots,
      chairs,
      cups,
      outOfReach: () => (player.size < c.cardSize ? "Too high up" : ""),
      update(dt: number) {
        goal = Math.max(c.smallest, goal - ((1 - c.smallest) / c.shrinkSeconds) * dt);
        for (const cup of cups) {
          cup.gone = Math.max(0, cup.gone - dt);
          cup.mesh.setEnabled(cup.gone === 0);
          if (cup.gone > 0 || goal > c.full || player.pos.y > c.cupReach) continue;
          if (Math.hypot(player.pos.x - cup.x, player.pos.z - cup.z) > c.cupRange) continue;
          cup.gone = c.cupReturns;
          goal = Math.min(1, goal + c.cup);
          sound.pickup();
        }
        grow(dt);
        for (const chair of chairs) roll(chair, dt);
      },
      onHit() {
        goal = 1;
        for (const chair of chairs) Object.assign(chair, { x: chair.home[0], z: chair.home[1], hunting: false, huntedFor: 0, untilPlan: 0 });
        for (const cup of cups) cup.gone = 0;
      },
    };
    return instance;
  },
};

export default budgetCuts;
