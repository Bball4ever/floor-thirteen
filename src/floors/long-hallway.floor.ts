import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import { CONFIG } from "../config";
import type { Paint } from "../core/paint";
import type { Player } from "../core/player";
import { pick, type Rng } from "../core/rng";
import type { Vec3 } from "../core/physics";
import type { Picture } from "../puzzles/art";
import { shuffled } from "../puzzles/card-choice";
import { Motions } from "../core/motions";
import { GlassCase } from "../puzzles/case";
import { follow, PickOne, Trail, type Link } from "../puzzles/trail";
import { beside, fixed, hang, loose, onLeft, onRight, type Kind } from "./fixtures";
import { PictureSheet } from "../puzzles/pictures";
import { ELEVATOR_FRONT } from "./kit";
import { shape } from "./shapes";
import { chandelier } from "./decor";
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

/** What waits on the wall behind each gate. Every one of them has something to say. */
const CALLS: readonly { kind: Kind; at: ReturnType<typeof onLeft> }[] = [
  { kind: "telephone", at: onRight(HALF, 13.5) }, { kind: "bell", at: onLeft(-HALF, 22.5) }, { kind: "barometer", at: onRight(HALF, 31.4) },
];
/** Eight room keys, on the left wall of the last room. */
const KEYS = [1.85, 1.15].flatMap((y) => [32.7, 33.5, 34.3, 35.1].map((z) => onLeft(-ROOM.halfWidth, z, y)));

/** How many legs a guest has, for the ones nobody could argue about. The rower's don't show, and a crab's are hard to count. */
export const LEGS: Partial<Record<WalkName, number>> = { ostrich: 2, frog: 4, giraffe: 4 };

/** What there are that many of. Nobody has to count anything that isn't in their head already. */
export const AS_MANY: Readonly<Record<string, readonly string[]>> = {
  1: ["horns on a unicorn", "noses on your face"],
  3: ["wheels on a tricycle", "corners on a triangle"],
  5: ["toes on one foot", "rings on the Olympic flag"],
  6: ["legs on a ladybug", "sides on one die"],
  7: ["days in a week", "colors in a rainbow"],
  8: ["legs on a spider", "arms on an octopus"],
  9: ["squares in tic-tac-toe", "lives of a cat, they say"],
};

/** Eight room numbers. The first is right, and each of the others gets one thing wrong. */
export function pickRooms(rng: Rng, last: number): string[] {
  const [a, b, c] = shuffled(rng, [1, 3, 5, 6, 7, 8, 9]) as [number, number, number];
  const other = 6 - last;
  return [[a, b, last], [b, a, last], [a, b, other], [b, a, other], [a, c, last], [c, b, last], [a, c, other], [c, b, other]].map((digits) => digits.join(""));
}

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
  keepsake: { picture: "ladder" },
  /** A piano in some room you will never pass. */
  air: { beat: 0.9, beats: 12, voice: "pad", notes: [[0, 3, 3], [0, 7, 3], [3, 2, 3], [3, 5, 3], [6, 0, 3], [6, 3, 3], [9, 2, 3], [9, -2, 3]] },
  allows: ["mannequins", "bad-lights"],
  stage: 1,
  timeBonus: c.timeBonus,
  build(ctx) {
    const { scope, player, riddleRng, sound } = ctx;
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
    // One of the first two has legs to count.
    const three = shuffled(riddleRng, ["rower", ...others.slice(0, c.stretches.length - 1)] as WalkName[]);
    const walks = three.slice(0, 2).some((name) => LEGS[name]) ? three : [three[2]!, ...three.slice(0, 2)];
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
    const cardSpots = [[-2.8, 36.5], [0, 37], [2.8, 36.5], [2.8, 33.5]].map(([x, z]) => {
      shape(scope, "table", { minX: x! - 0.35, maxX: x! + 0.35, minY: 0, maxY: 1.05, minZ: z! - 0.35, maxZ: z! + 0.35 }, "#6e3a2a");
      return { x: x!, y: 1.3, z: z! };
    });

    const motions = new Motions();
    chandelier(scope, { x: 0, z: 34.4 }, HEIGHT, "#d9a441", "#ffe6a8", 0.45);
    const lock = new GlassCase(ctx);
    const calls = CALLS.map(({ kind, at }) => hang(scope, motions, kind, at));
    // Somebody whose legs can be counted, from any gate but the last. That one is still on everybody's mind.
    const counted = pick(riddleRng, [0, 1].filter((i) => LEGS[walks[i]!]));
    const rooms = pickRooms(riddleRng, LEGS[walks[counted]!]!);
    // Whoever calls first may well talk about the second number.
    const says = shuffled(riddleRng, ["First number", "Second number"].map((which, i) => `${which}: ${pick(riddleRng, AS_MANY[rooms[0]![i]!]!)}.`));
    const board = shuffled(riddleRng, rooms);
    const right = board.indexOf(rooms[0]!);
    const tags = new PictureSheet(scope, board.map((text) => ({ text })), "#d9a441");
    KEYS.forEach((at, i) => {
      fixed(scope, at, [-0.03, 0.03, 0.27, 0.33, 0, 0.08], "#d9a441", 0.2);
      tags.flat(i, beside(at, 0, 0.02, 0.05), at.facing, 0.6);
    });
    const keys = new PickOne(ctx, KEYS.map((at, i) => ({ spot: beside(at, 0, 0, 0.08), label: `Take the key to room ${board[i]}` })), right, () => {
      lock.unlock();
      trail.solve(3);
    }, "That guest is still in their room.");
    const line = (i: number): string => `Gate ${i + 1}: \u201c${WALKS[walks[i]!]!.caption}\u201d`;
    const answer = (i: number, text: string) => ({
      spot: calls[i]!.spot, label: calls[i]!.label,
      use: () => {
        if (trail.at > i) return;
        calls[i]!.open(text);
        sound.pickup();
        trail.solve(i);
      },
    });
    const gateLink = (i: number, call: ReturnType<typeof answer>, note: string, plainly: string): Link => ({
      where: "Two guests hang on the next gate. Walk all the way like the one who'd say that. Then find the red light.",
      clue: line(i), note, usables: [call], step: call,
      get hints() {
        // Through the gate already: what's left is on the wall.
        if (player.pos.z > c.stretches[i]!.to) return ["You're through. Something on the wall here has more to say.", "It's the one with the red light.", `${call.label}.`];
        return ["Two guests hang on every gate. Only one of them could say that.", `Do as that guest does. It's the ${walks[i]}.`, plainly];
      },
    });
    const trail: Trail = new Trail([
      gateLink(0, answer(0, says[0]!), line(0), WALKS[walks[0]!]!.plainly),
      gateLink(1, answer(1, says[1]!), `${says[0]}\n${line(1)}`, WALKS[walks[1]!]!.plainly),
      gateLink(2, answer(2, "The last number has legs."), `${says[1]}\n${line(2)}`, WALKS[walks[2]!]!.plainly),
      {
        where: "The room keys on the left wall of the last room. Work out all three numbers from your notes, and put them in order.",
        clue: `Last number: the legs on your guest from gate ${counted + 1}. Find the key.`,
        note: `Last number: how many legs your guest from gate ${counted + 1} has.`,
        get usables() { return keys.usables; },
        get step() { return keys.step; },
        hints: [`The first two numbers are ${rooms[0]![0]} and ${rooms[0]![1]}.`, `Your guest from gate ${counted + 1} was the ${walks[counted]}. Count its legs.`, `Take the key to room ${rooms[0]}.`],
      },
      {
        where: "The card is in this room. Go back through each gate the same way you came.",
        clue: "Checked out. The way back is as strange as the way in.",
        hints: ["Every gate still wants the same walk.", "Your notes say how each guest walks.", "Walk each gate the way you did coming in."],
      },
    ]);
    /** Until the light over the next thing on the wall blinks again. The telephone rings with it. */
    let ring = 0;
    const bulbs = CALLS.map(({ at }) => loose(scope, beside(at, 0, 0.55), [-0.06, 0.06, -0.06, 0.06, 0, 0.08], "#ff5a3c", 1, "bulb"));

    let lastZ = player.pos.z;
    /** How far they have walked without getting anywhere. */
    let walked = 0;
    let teased = false;
    return follow(trail, {
      bounds,
      height: HEIGHT,
      cardSpots,
      stretches,
      lock,
      rooms,
      counted,
      cardPlaced: (spot: Vec3) => lock.place(spot),
      outOfReach: () => lock.outOfReach(),
      // Only in the far room. In the hall you can't look where you're going.
      roam: (_x: number, z: number) => z > END,
      slides: (z: number) => c.stretches.some(({ from, to }) => z > from - 0.9 && z < to + 0.9),
      update(dt: number) {
        motions.update(dt);
        const { pos, yaw } = player;
        // Whoever got through a gate is called to what waits behind it.
        const waiting = c.stretches[trail.at];
        if (waiting && pos.z > waiting.to && (ring -= dt) <= 0) {
          ring = c.ringSeconds;
          if (trail.at === 0) sound.ding();
          bulbs[trail.at]!.setEnabled(!bulbs[trail.at]!.isEnabled());
        }
        bulbs.forEach((bulb, i) => i < trail.at && bulb.setEnabled(false));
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
    });
  },
};

export default longHallway;
