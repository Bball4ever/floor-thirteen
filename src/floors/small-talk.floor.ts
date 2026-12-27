import { VertexBuffer } from "@babylonjs/core/Buffers/buffer";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { CONFIG } from "../config";
import { sightBlocked, type Box, type Vec3 } from "../core/physics";
import { pick } from "../core/rng";
import { buildFigure, FIGURE_LIFT } from "../entities/figure";
import type { Face } from "../puzzles/art";
import { CardChoice, shuffled } from "../puzzles/card-choice";
import { buildRope, buildShell, hangPosters } from "./kit";
import type { Decoy, FloorDef } from "./types";

/** Too high to see over without jumping: minX, maxX, minZ, maxZ. */
const PARTITIONS = [
  [-6.5, -2.5, 4, 4.15], [2.5, 6.5, 4, 4.15],
  [-0.08, 0.08, 5, 9],
  [-7, -3.5, 8.5, 8.65], [3.5, 7, 8.5, 8.65],
  [-6.5, -6.35, 11, 15], [6.35, 6.5, 11, 15],
  [-3, 3, 12, 12.15],
  [-3.08, -2.92, 12.15, 14.5], [2.92, 3.08, 12.15, 14.5],
  [-10, -6.5, 17.5, 17.65], [6.5, 10, 17.5, 17.65],
  [-3.5, -0.5, 17.5, 17.65], [2, 4.5, 19, 19.15],
  [-5, -4.85, 19.5, 22.5], [0, 0.15, 20.5, 24],
] as const;

/** Where each coworker walks, back and forth. */
const PATROLS: readonly (readonly (readonly [number, number])[])[] = [
  [[-8.5, 6], [-2, 6.2]],
  [[8.5, 6.5], [1.8, 7]],
  [[-8.5, 10.5], [8.5, 10]],
  [[8.5, 12.5], [8.5, 16]],
  [[-8, 20], [-2, 19]],
  [[7.5, 21], [2, 22]],
];

const CARD_SPOTS = [[-8.5, 24.5], [-2.5, 24.5], [3, 24.5], [8.5, 24.5], [-8.5, 19]] as const;

const LINES = [
  "hey. Did you get my email about the other email?",
  "hey. Working hard, or hardly working?",
  "hey. Is it Friday yet? It's never Friday.",
  "hey. Let me tell you about my commute. All of it.",
  "hey. We should circle back. We always circle back.",
  "hey. Have you met my printer?",
];

/** Office gossip: what they say about someone with each thing, and without it. */
const GOSSIP = {
  glasses: ["need help seeing", "see perfectly"],
  hat: ["hide their hair", "show off their hair"],
  mustache: ["never shave", "shave daily"],
} as const;

/** Everyone who could work here. No two look the same. */
const FACES: readonly Face[] = Array.from({ length: 8 }, (_, i) => ({ glasses: !!(i & 1), hat: !!(i & 2), mustache: !!(i & 4) }));

/** Slices in each drawn view. */
const RAYS = 16;

interface Coworker {
  x: number;
  z: number;
  yaw: number;
  mesh: Mesh;
  view: Mesh;
  route: readonly (readonly [number, number])[];
  next: number;
  /** Seconds left to stand at the end of a walk. */
  pause: number;
  /** How long the player has been in view. */
  seen: number;
  /** Seconds left of a conversation. */
  talking: number;
  /** Already talked to the player, who hasn't left their sight since. */
  done: boolean;
}

/** Just above the carpet. */
const VIEW_HEIGHT = 0.02;

/** How far a level ray travels before it enters a box. Infinity if it misses. */
function distanceTo(box: Box, x: number, z: number, dx: number, dz: number): number {
  const ax = (box.minX - x) / (dx || 1e-9);
  const bx = (box.maxX - x) / (dx || 1e-9);
  const az = (box.minZ - z) / (dz || 1e-9);
  const bz = (box.maxZ - z) / (dz || 1e-9);
  const enter = Math.max(Math.min(ax, bx), Math.min(az, bz));
  const leave = Math.min(Math.max(ax, bx), Math.max(az, bz));
  return leave < Math.max(enter, 0) ? Infinity : Math.max(enter, 0);
}

const smallTalk: FloorDef = {
  id: "small-talk",
  number: 12,
  name: "Small Talk",
  riddle: 'The most dangerous word here is "hey."',
  accent: "#d9713c",
  allows: ["copycat", "bad-lights"],
  timeBonus: CONFIG.smallTalk.timeBonus,
  build(ctx) {
    const { scope, player, rng, sound, riddleRng } = ctx;
    const c = CONFIG.smallTalk;
    const bounds = { minX: -10, maxX: 10, maxZ: 26 };
    buildShell(scope, bounds, 3, { floor: "#7f8a86", wall: "#d2c6a5", ceiling: "#e8e2d0", accent: "#d9713c", ground: "carpet" });
    hangPosters(scope, bounds, "#d9713c", [
      { wall: "door", along: -2.7, text: "Mandatory fun\nis on Thursday." },
      { wall: "door", along: 2.7, text: "It's always Thursday." },
      { wall: "left", along: 13, text: "Ask me about\nmy weekend." },
    ]);
    for (const [minX, maxX, minZ, maxZ] of PARTITIONS) {
      scope.box("partition", { minX, maxX, minY: 0, maxY: c.partition, minZ, maxZ }, "#5f8a83");
    }
    const cardSpots = CARD_SPOTS.map(([x, z]) => {
      scope.box("desk", { minX: x - 0.45, maxX: x + 0.45, minY: 0, maxY: 1, minZ: z - 0.3, maxZ: z + 0.3 }, "#8a5a3a");
      return { x, y: 1.25, z };
    });

    // A portrait over every desk.
    const choice = new CardChoice(scope, "#d9713c", cardSpots, shuffled(riddleRng, FACES).slice(0, cardSpots.length), (face) => ({ face }), 0.95);

    const half = (c.halfAngle * Math.PI) / 180;
    const cone = scope.material("#ffd23c", 1);
    cone.alpha = 0.4;
    cone.backFaceCulling = false;
    // Unlit, so the views stay readable however dark the floor gets.
    cone.disableLighting = true;
    const shirts = ["#c9a13b", "#7b5a8a", "#4f7a9a"];
    const coworkers: Coworker[] = PATROLS.map((route, i) => {
      const mesh = buildFigure(scope, "coworker", shirts[i % shirts.length]!);
      const view = scope.own(new Mesh("view", scope.scene), "#ffd23c", 1);
      view.material = cone;
      const corners = new VertexData();
      corners.positions = new Array((RAYS + 2) * 3).fill(0);
      corners.indices = Array.from({ length: RAYS }, (_, r) => [0, r + 1, r + 2]).flat();
      corners.applyToMesh(view, true);
      // The view moves by reshaping, so its old outline can't be used to hide it.
      view.alwaysSelectAsActiveMesh = true;
      const start = rng();
      const [from, to] = [route[0], route[1]];
      return {
        x: from[0] + (to[0] - from[0]) * start,
        z: from[1] + (to[1] - from[1]) * start,
        yaw: Math.atan2(to[0] - from[0], to[1] - from[1]),
        mesh, view, route, next: 1, pause: 0, seen: 0, talking: 0, done: false,
      };
    });
    let quiet = 0;

    const turnToward = (one: Coworker, yaw: number, dt: number): boolean => {
      const left = Math.atan2(Math.sin(yaw - one.yaw), Math.cos(yaw - one.yaw));
      const most = c.turn * dt;
      one.yaw += Math.max(-most, Math.min(most, left));
      return Math.abs(left) <= most;
    };

    /** Running makes anyone nearby look up. */
    const hears = (one: Coworker): boolean =>
      player.sprinting && !one.done && ctx.canBeHit() && player.pos.z > c.doorway &&
      Math.hypot(player.pos.x - one.x, player.pos.z - one.z) < c.hears;

    const canSeePlayer = (one: Coworker): boolean => {
      const dx = player.pos.x - one.x;
      const dz = player.pos.z - one.z;
      const distance = Math.hypot(dx, dz);
      if (distance > c.sees) return false;
      const off = Math.atan2(dx, dz) - one.yaw;
      if (Math.cos(off) < Math.cos(half) && distance > c.tooClose) return false;
      const chest = (y: number) => y + c.eyeLine;
      return !sightBlocked({ x: one.x, y: chest(0), z: one.z }, { x: player.pos.x, y: chest(player.pos.y), z: player.pos.z }, scope.world);
    };

    /** Draws what each of them can see, cut off where a partition is in the way. */
    const drawViews = (): void => {
      const { solids } = scope.world;
      for (const one of coworkers) {
        const points = [one.x, VIEW_HEIGHT, one.z];
        for (let i = 0; i <= RAYS; i++) {
          const angle = one.yaw - half + (i / RAYS) * half * 2;
          const [sx, sz] = [Math.sin(angle), Math.cos(angle)];
          let reach: number = c.sees;
          for (const box of solids) {
            if (box.maxY <= c.eyeLine || box.minY >= c.eyeLine) continue;
            reach = Math.min(reach, distanceTo(box, one.x, one.z, sx, sz));
          }
          points.push(one.x + sx * reach, VIEW_HEIGHT, one.z + sz * reach);
        }
        one.view.updateVerticesData(VertexBuffer.PositionKind, points);
      }
    };

    const rope = buildRope(scope, bounds, c.rope, "#d9713c");
    let untilDraw = 0;
    const instance = {
      bounds,
      height: 3,
      cardSpots,
      coworkers,
      choice,
      get clue() {
        const { glasses, hat, mustache } = choice.item;
        const say = ([yes, no]: readonly [string, string], has: boolean): string => (has ? yes : no);
        return `They ${say(GOSSIP.glasses, glasses)}, ${say(GOSSIP.hat, hat)}, and ${say(GOSSIP.mustache, mustache)}.`;
      },
      cardPlaced: (spot: Vec3) => choice.place(spot),
      get decoys() {
        return choice.decoys;
      },
      onDecoy: (decoy: Decoy) => choice.take(decoy),
      alsoGlow: choice.cards,
      gates: [rope.box],
      update(dt: number) {
        rope.update(dt);
        choice.update(dt);
        untilDraw -= dt;
        if (untilDraw <= 0) {
          untilDraw = c.redrawSeconds;
          drawViews();
        }
        quiet = Math.max(0, quiet - dt);
        for (const one of coworkers) {
          if (one.talking > 0) {
            one.talking -= dt;
            turnToward(one, Math.atan2(player.pos.x - one.x, player.pos.z - one.z), dt);
          } else if (hears(one)) {
            turnToward(one, Math.atan2(player.pos.x - one.x, player.pos.z - one.z), dt);
          } else {
            const [tx, tz] = one.route[one.next]!;
            const distance = Math.hypot(tx - one.x, tz - one.z);
            if (one.pause > 0) {
              one.pause -= dt;
            } else if (distance < 0.05) {
              one.next = 1 - one.next;
              one.pause = c.pause;
            } else if (turnToward(one, Math.atan2(tx - one.x, tz - one.z), dt)) {
              const step = Math.min(distance, c.walk * dt) / distance;
              one.x += (tx - one.x) * step;
              one.z += (tz - one.z) * step;
            }
          }
          one.mesh.position.set(one.x, FIGURE_LIFT, one.z);
          one.mesh.rotation.y = one.yaw;

          const inView = canSeePlayer(one);
          if (!inView) one.done = false;
          const sees = inView && !one.done && quiet === 0 && ctx.canBeHit() && player.pos.z > c.doorway;
          one.seen = sees ? one.seen + dt : 0;
          if (sees) ctx.alert(Math.min(1, one.seen / c.notice));
          if (one.seen < c.notice) continue;
          one.seen = 0;
          one.done = true;
          one.talking = c.hold;
          player.heldFor = c.hold;
          quiet = c.quiet;
          sound.hush();
          ctx.say(pick(rng, LINES));
          ctx.mistake();
        }
      },
    };
    return instance;
  },
};

export default smallTalk;
