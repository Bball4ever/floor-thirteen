import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import { CONFIG } from "../config";
import type { Paint } from "../core/paint";
import type { Player } from "../core/player";
import { TextPanel } from "../core/text-panel";
import type { Picture } from "../puzzles/art";
import { shuffled } from "../puzzles/card-choice";
import { PictureSheet } from "../puzzles/pictures";
import { ELEVATOR_FRONT } from "./kit";
import type { FloorDef } from "./types";

const LAMP = "#f2dc9b";
const HALF = 1.75;
const HEIGHT = 2.8;
/** Where the hallway opens into the last room. */
const END = 32;
const ROOM = { halfWidth: 4, to: 38 };
/** The pattern on the walls repeats this often, so it can slide by without anyone noticing. */
const REPEAT = 2;
/** Half the width of the way through each gate. The pictures hang on both sides of it. */
const GATE = 0.75;

interface Walk {
  picture: Picture;
  caption: string;
  /** Is this step being taken the right way? `facing` is 1 looking where you go, and -1 looking back. */
  fits(facing: number, player: Player): boolean;
}

const c = CONFIG.hallway;
const level = (player: Player): boolean => Math.abs(player.pitch) < c.level;

/** No step fits two of these, so nobody gets through by doing everything at once. */
export const WALKS = {
  rower: {
    picture: "rower",
    caption: "I only ever see where I've been.",
    fits: (facing, player) => facing < -c.backward && level(player) && player.grounded,
  },
  crab: {
    picture: "crab",
    caption: "I never go straight at anything.",
    fits: (facing, player) => Math.abs(facing) < c.sideways && level(player) && player.grounded,
  },
  frog: {
    picture: "frog",
    caption: "My feet hardly ever touch the ground.",
    fits: (facing, player) => facing > c.ahead && level(player) && !player.grounded,
  },
  giraffe: {
    picture: "giraffe",
    caption: "The best leaves are never at eye level.",
    fits: (facing, player) => facing > c.ahead && player.pitch < -c.steep && player.grounded,
  },
  ostrich: {
    picture: "ostrich",
    caption: "If I can't see you, you can't see me.",
    fits: (facing, player) => facing > c.ahead && player.pitch > c.steep && player.grounded,
  },
} satisfies Record<string, Walk>;
export type WalkName = keyof typeof WALKS;

const longHallway: FloorDef = {
  id: "long-hallway",
  number: 10,
  name: "The Long Hallway",
  riddle: "It's not how far you go.\nIt's how you go.",
  accent: "#8c3f4f",
  allows: ["mannequins", "bad-lights"],
  timeBonus: c.timeBonus,
  build(ctx) {
    const { scope, player, riddleRng } = ctx;
    const bounds = { minX: -ROOM.halfWidth, maxX: ROOM.halfWidth, maxZ: ROOM.to };
    const colors = { floor: "#7a3b3f", wall: "#d8c39a", ceiling: "#e9dfc6", trim: "#5b2e2a" };
    const T = 0.2;
    // The carpet and ceiling stay plain. A pattern on them would show that the hallway is sliding.
    const paint: Paint = { pattern: "paneling", accent: "#8c3f4f", height: HEIGHT };
    const wall = (minX: number, maxX: number, minZ: number, maxZ: number, minY = 0, maxY = HEIGHT, color = colors.wall) =>
      scope.box("shell", { minX, maxX, minY, maxY, minZ, maxZ }, color, color === colors.wall ? { paint } : {});
    wall(-ROOM.halfWidth, ROOM.halfWidth, 0, ROOM.to, -T, 0, colors.floor);
    wall(-ROOM.halfWidth, ROOM.halfWidth, 0, ROOM.to, HEIGHT, HEIGHT + T, colors.ceiling);
    for (const side of [-1, 1]) {
      const along = (from: number, to: number, minZ: number, maxZ: number, minY = 0): void =>
        void wall(Math.min(from * side, to * side), Math.max(from * side, to * side), minZ, maxZ, minY);
      // Thick enough to fill the space beside the hallway.
      along(HALF, ROOM.halfWidth, -T, END);
      along(ROOM.halfWidth, ROOM.halfWidth + T, END, ROOM.to);
      if (HALF > ELEVATOR_FRONT.halfWidth) along(ELEVATOR_FRONT.halfWidth, HALF, -T, 0);
    }
    wall(-ELEVATOR_FRONT.halfWidth, ELEVATOR_FRONT.halfWidth, -T, 0, ELEVATOR_FRONT.height);
    wall(-ROOM.halfWidth, ROOM.halfWidth, ROOM.to, ROOM.to + T);

    // The rower is always one of the three.
    const others = shuffled(riddleRng, (Object.keys(WALKS) as WalkName[]).filter((name) => name !== "rower"));
    const walks = shuffled(riddleRng, ["rower", ...others.slice(0, c.stretches.length - 1)] as WalkName[]);
    const sheet = new PictureSheet(scope, walks.map((name) => ({ picture: WALKS[name].picture })), "#8c3f4f");

    const stretches = c.stretches.map(({ from, to }, i) => {
      // Everything that slides: hotel doors, lamps and stripes on the carpet.
      const sliding: { mesh: Mesh; z: number }[] = [];
      const slide = (name: string, minX: number, maxX: number, minY: number, maxY: number, z: number, depth: number, color: string, glow = 0): void => {
        const mesh = scope.box(name, { minX, maxX, minY, maxY, minZ: z - depth / 2, maxZ: z + depth / 2 }, color, { solid: false, glow, moves: true });
        sliding.push({ mesh, z });
      };
      for (let z = from; z < to; z += REPEAT) {
        for (const side of [-1, 1]) {
          const face = side * HALF;
          const near = (depth: number): [number, number] => (side < 0 ? [face, face + depth] : [face - depth, face]);
          slide("hall-door", ...near(0.04), 0, 2.1, z + 0.6, 0.9, "#6e3a2a");
          slide("knob", ...near(0.1), 0.95, 1.05, z + 0.9, 0.08, "#d9a441");
          slide("lamp", ...near(0.14), 1.75, 2.05, z + 1.6, 0.2, LAMP, 0.8);
        }
        slide("stripe", -HALF, HALF, 0, 0.01, z + 1.6, 0.5, "#a35a4c");
      }
      // A gate at each end hides where the sliding part begins, and shows whoever is coming how to walk.
      const name = walks[i]!;
      for (const [z, out] of [[from, -1], [to, 1]] as const) {
        for (const side of [-1, 1]) {
          const x = side * (HALF - 0.08);
          // Deep enough inside to hide a whole door as it appears, and no deeper than the gate outside.
          scope.box("frame", { minX: x - 0.08, maxX: x + 0.08, minY: 0, maxY: HEIGHT, minZ: Math.min(z - out * 0.55, z + out * 0.3), maxZ: Math.max(z - out * 0.55, z + out * 0.3) }, colors.trim, { solid: false });
          const [near, far] = [z + out * 0.15, z + out * 0.35];
          const wing = { minX: Math.min(side * GATE, side * HALF), maxX: Math.max(side * GATE, side * HALF), minY: 0, maxY: HEIGHT, minZ: Math.min(near, far), maxZ: Math.max(near, far) };
          scope.box("gate", wing, colors.trim);
          const at = { x: (side * (GATE + HALF)) / 2, y: 1.6, z: far + out * 0.02 };
          const facing = out < 0 ? 0 : Math.PI;
          // The picture is on the left and its riddle is on the right, whichever way someone comes.
          if (side === out) sheet.flat(i, at, facing, 0.9);
          else new TextPanel(scope, `caption-${i}`, { width: 0.9, height: 0.9, size: 0.12, background: "#f2ead2", frame: "#8c3f4f", at, facing }).set(WALKS[name].caption, "#4a2a2a");
        }
        scope.box("frame", { minX: -HALF, maxX: HALF, minY: HEIGHT - 0.2, maxY: HEIGHT, minZ: z - 0.55, maxZ: z + 0.55 }, colors.trim, { solid: false });
      }
      return { from, to, name, sliding, slid: 0 };
    });
    scope.dimWithRoom(LAMP, 0.8);

    const cardSpots = [[-2.8, 36.5], [0, 37], [2.8, 36.5], [2.8, 33.5]].map(([x, z]) => {
      scope.box("table", { minX: x! - 0.35, maxX: x! + 0.35, minY: 0, maxY: 1.05, minZ: z! - 0.35, maxZ: z! + 0.35 }, "#6e3a2a");
      return { x: x!, y: 1.3, z: z! };
    });

    let lastZ = player.pos.z;
    const instance = {
      bounds,
      height: HEIGHT,
      cardSpots,
      stretches,
      // Only in the far room. In the hall you can't look where you're going.
      roam: (_x: number, z: number) => z > END,
      update() {
        const { pos, yaw } = player;
        const moved = pos.z - lastZ;
        const stretch = stretches.find(({ from, to }) => [pos.z, lastZ].every((z) => z > from && z < to));
        if (stretch && moved !== 0 && Math.abs(moved) < 1) {
          const { from, to, name, sliding } = stretch;
          const facing = Math.cos(yaw) * Math.sign(moved);
          const leaving = moved > 0 ? pos.z > to - c.edge : pos.z < from + c.edge;
          if (!leaving && !WALKS[name].fits(facing, player)) {
            pos.z = lastZ;
            stretch.slid = (((stretch.slid - moved) % REPEAT) + REPEAT) % REPEAT;
            for (const { mesh, z } of sliding) {
              const at = z + stretch.slid;
              mesh.position.z = at >= to ? at - (to - from) : at;
            }
          }
        }
        lastZ = pos.z;
      },
      onHit() {
        lastZ = player.pos.z;
      },
    };
    return instance;
  },
};

export default longHallway;
