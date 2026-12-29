import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import { CONFIG } from "../config";
import type { Paint } from "../core/paint";
import type { Player } from "../core/player";
import { pick } from "../core/rng";
import type { Picture } from "../puzzles/art";
import { shuffled } from "../puzzles/card-choice";
import { ClueHunt } from "../puzzles/clue-hunt";
import { PictureSheet } from "../puzzles/pictures";
import type { Place } from "./furniture";
import { ELEVATOR_FRONT } from "./kit";
import { shape } from "./shapes";
import type { FloorDef, Usable } from "./types";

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

/** Left behind before each gate. One of the two holds what the guest in the picture has to say. */
const HIDING: readonly (readonly Place[])[] = [
  [{ piece: "suitcase", x: -1.5, z: 2.6, turn: 3 }, { piece: "plant", x: 1.4, z: 3.8 }],
  [{ piece: "bin", x: -1.45, z: 13.7 }, { piece: "coat", x: 1.4, z: 13.4, turn: 1 }],
  [{ piece: "plant", x: -1.4, z: 22.4 }, { piece: "suitcase", x: 1.5, z: 22.8, turn: 1 }],
];
const JOKES = ["A guest left this behind. The guest was also left.", "Do not disturb. It took hours to settle.", "Housekeeping has been here. Housekeeping never left."];

/** The other guest on a gate. The note there has to settle it, and a rower's feet never touch the ground either. */
export const confused = (name: WalkName, other: WalkName): boolean => name === other || (name === "frog" && other === "rower");

interface Walk {
  picture: Picture;
  caption: string;
  /** The way through, said outright. Only the front desk ever does. */
  plainly: string;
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
    plainly: "Turn around and walk backward, all the way through.",
    fits: (facing, player) => facing < -c.backward && level(player) && player.grounded,
  },
  crab: {
    picture: "crab",
    caption: "I never go straight at anything.",
    plainly: "Face the wall and walk sideways, all the way through.",
    fits: (facing, player) => Math.abs(facing) < c.sideways && level(player) && player.grounded,
  },
  frog: {
    picture: "frog",
    caption: "My feet hardly ever touch the ground.",
    plainly: "Keep jumping forward, all the way through.",
    fits: (facing, player) => facing > c.ahead && level(player) && !player.grounded,
  },
  giraffe: {
    picture: "giraffe",
    caption: "The best leaves are never at eye level.",
    plainly: "Look up at the ceiling while you walk through.",
    fits: (facing, player) => facing > c.ahead && player.pitch < -c.steep && player.grounded,
  },
  ostrich: {
    picture: "ostrich",
    caption: "If I can't see you, you can't see me.",
    plainly: "Look down at the floor while you walk through.",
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
  keepsake: { picture: "ladder", memories: ["From where the way I walked mattered more than where.", "From where going forward was often a waste of time.", "From where the end stayed the same distance away."] },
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
    const gates = walks.map((name) => shuffled(riddleRng, [name, pick(riddleRng, (Object.keys(WALKS) as WalkName[]).filter((other) => !confused(name, other)))]));
    const sheet = new PictureSheet(scope, gates.flat().map((name) => ({ picture: WALKS[name].picture })), "#8c3f4f");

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
          // The same one stays on the same wall, coming and going.
          sheet.flat(i * 2 + (side < 0 ? 0 : 1), at, out < 0 ? 0 : Math.PI, 0.9);
        }
        scope.box("frame", { minX: -HALF, maxX: HALF, minY: HEIGHT - 0.2, maxY: HEIGHT, minZ: z - 0.55, maxZ: z + 0.55 }, colors.trim, { solid: false });
      }
      return { from, to, name, /** Who is on the gate, from left to right. */ shown: gates[i]!, sliding, slid: 0 };
    });
    scope.dimWithRoom(LAMP, 0.8);
    const hunts = walks.map((name, i) => new ClueHunt(ctx, HIDING[i]!, [`Gate ${i + 1}: \u201c${WALKS[name].caption}\u201d`], [JOKES[i]!]));

    const cardSpots = [[-2.8, 36.5], [0, 37], [2.8, 36.5], [2.8, 33.5]].map(([x, z]) => {
      shape(scope, "table", { minX: x! - 0.35, maxX: x! + 0.35, minY: 0, maxY: 1.05, minZ: z! - 0.35, maxZ: z! + 0.35 }, "#6e3a2a");
      return { x: x!, y: 1.3, z: z! };
    });

    let lastZ = player.pos.z;
    /** How far they have walked without getting anywhere. */
    let walked = 0;
    let teased = false;
    const instance = {
      bounds,
      height: HEIGHT,
      cardSpots,
      stretches,
      hunts,
      get notebook() {
        return { heading: "", enough: hunts.every(({ done }) => done), lines: hunts.flatMap(({ notebook }) => notebook.lines) };
      },
      get clue() {
        return hunts.every(({ done }) => done) ? "One guest on each gate wrote a note. Walk like that one does." : "Two guests on every gate, and only one way through. Find the notes.";
      },
      get hints() {
        const next = c.stretches.findIndex(({ to }) => player.pos.z < to);
        if (next < 0) return [];
        const { caption, plainly } = WALKS[walks[next]!];
        return [`Gate ${next + 1} has two pictures. Only one of them could have written the note.`, caption, plainly];
      },
      get usables(): readonly Usable[] {
        return hunts.flatMap(({ usables }) => usables);
      },
      /** Whatever is lying before the next gate. */
      nextStep: () => hunts.find((hunt, i) => !hunt.done && player.pos.z < c.stretches[i]!.from && player.pos.z > (c.stretches[i - 1]?.to ?? -Infinity))?.step ?? null,
      // Only in the far room. In the hall you can't look where you're going.
      roam: (_x: number, z: number) => z > END,
      slides: (z: number) => c.stretches.some(({ from, to }) => z > from - 0.9 && z < to + 0.9),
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
            walked += Math.abs(moved);
            if (walked > c.patience && !teased) {
              teased = true;
              ctx.say("Great progress. Just not here.");
            }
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
