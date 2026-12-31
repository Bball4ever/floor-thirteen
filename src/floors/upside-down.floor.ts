import { balloon } from "./decor";
import { TextPanel } from "../core/text-panel";
import { CreateCylinder } from "@babylonjs/core/Meshes/Builders/cylinderBuilder";
import { CONFIG } from "../config";
import { overlaps, type Box, type Vec3 } from "../core/physics";
import { pick, type Rng } from "../core/rng";
import { GravityFlip } from "../entities/gravity-flip";
import { CardChoice, shuffled } from "../puzzles/card-choice";
import { Motions } from "../core/motions";
import type { Picture } from "../puzzles/art";
import { WallSafe } from "../puzzles/locks";
import { nameOf } from "../puzzles/things";
import { follow, PickOne, Trail } from "../puzzles/trail";
import { beside, hangPictures, onLeft, onRight, standLamp } from "./fixtures";
import { buildShell } from "./kit";
import { shape } from "./shapes";
import type { Decoy, FloorDef } from "./types";

const TILE = 2;
const HEIGHT = 4.2;

/**
 * Seen from above, with the elevator at the top. Each letter is a 2 m square.
 * F has spikes on the floor, C on the ceiling, and a dot is safe both ways.
 */
export const LAYOUT = [
  ".......",
  ".......",
  "..C.C..",
  "C..CC.C",
  "C..C..C",
  "C..C..C",
  "FFFFFFF",
  "FFFFFFF",
  ".C...C.",
  "F.....F",
  "..F.F..",
  ".C...C.",
  "F..F..F",
] as const;

/** Too tall to jump. The only way past is over the top, on the ceiling. */
const BARRIER = { minZ: 13.6, maxZ: 14.4, maxY: 2.2 };

const CARD_SPOTS = [
  [-4, 19],
  [0, 21],
  [6, 21],
  [2, 23],
  [-4, 25],
] as const;

/** Numbers that turn into each other when the reader is upside down. */
const TWINS = [
  ["16", "91"], ["19", "61"], ["68", "89"], ["98", "86"], ["66", "99"], ["18", "81"],
] as const;

/** The same number, read by someone on the ceiling. */
export const turned = (text: string): string => [...text].reverse().map((digit) => ({ "6": "9", "9": "6" })[digit] ?? digit).join("");

/** What to do with the two numbers. */
export const SUMS = {
  add: { of: (a: number, b: number) => a + b, clue: "Add up what they meant.", plainly: "add them" },
  take: { of: (a: number, b: number) => Math.abs(a - b), clue: "Take the smaller from the bigger.", plainly: "take the smaller one from the bigger one" },
} as const;
export type SumKind = keyof typeof SUMS;

export interface Sum {
  /** What gets added, or taken away, the way it reads after turning. */
  readonly parts: readonly [string, string];
  readonly total: number;
}

/**
 * Five sums. Four come from the same two pairs, so forgetting to turn one number, or both, always
 * leads to a card that is really there. Turning only the answer never does.
 */
export function pickSums(rng: Rng, kind: SumKind): Sum[] {
  const { of } = SUMS[kind];
  const add = (a: string, b: string): Sum => ({ parts: [a, b], total: of(Number(a), Number(b)) });
  for (;;) {
    const [a, b, c] = shuffled(rng, TWINS);
    const sums = [add(a![0], b![0]), add(a![0], b![1]), add(a![1], b![0]), add(a![1], b![1]), add(pick(rng, c!), pick(rng, b!))];
    const totals = sums.map(({ total }) => total);
    // Only some digits are still numbers the other way up.
    const muddled = sums.map(({ parts }) => String(of(Number(turned(parts[0])), Number(turned(parts[1]))))).filter((text) => /^[01689]+$/.test(text)).map((text) => Number(turned(text)));
    if (new Set(totals).size === 5 && !totals.includes(0) && !muddled.some((total) => totals.includes(total))) return shuffled(rng, sums);
  }
}

/** Five pictures by the elevator, where both sides are safe. All of them have an obvious top. */
const WALL = [onLeft(-7, 1.4), onLeft(-7, 2.7), onLeft(-7, 4), onRight(7, 2), onRight(7, 3.4)];
const PORTRAITS: readonly Picture[] = ["chair", "bottle", "umbrella", "candle", "teddy", "giraffe", "mug", "plant", "ostrich"];
/** Past the wall, where both sides are safe, so nobody falls while they read. */
const LAMP = { x: 0, z: 17 };
const FUSES = onRight(7, 17);

const center = (col: number, row: number): { x: number; z: number } => ({ x: (col - 3) * TILE, z: (row + 0.5) * TILE });

const upsideDown: FloorDef = {
  id: "upside-down",
  number: 2,
  name: "Upside Down",
  riddle: "What goes up must come down.\nThen up. Then down.",
  accent: "#e07b39",
  keepsake: { picture: "balloon" },
  /** Every rising line comes back down the same way. */
  air: { beat: 0.6, beats: 16, voice: "box", notes: [[0, 0, 1], [1, 4, 1], [2, 7, 1], [3, 12, 3], [8, 12, 1], [9, 7, 1], [10, 4, 1], [11, 0, 3]] },
  allows: ["mannequins", "copycat"],
  stage: 3,
  fakeCosts: CONFIG.keycard.strictCosts,
  timeBonus: CONFIG.gravityFlip.timeBonus + CONFIG.puzzle.think,
  stackedBonus: CONFIG.gravityFlip.stackedBonus,
  build(ctx) {
    const { scope, player, riddleRng, sound } = ctx;
    const bounds = { minX: -7, maxX: 7, maxZ: LAYOUT.length * TILE };
    buildShell(scope, bounds, HEIGHT, { floor: "#2f6f73", wall: "#d8c8a4", ceiling: "#2f6f73", accent: "#e07b39", ground: "tiles", lamps: false });
    // Balloons fall here, and lie on the floor with their strings in the air.
    for (const [x, z, color] of [[-3.9, 0.25, "#e07b39"], [4.3, 0.25, "#5b98a8"], [3.8, 0.27, "#d9b05a"]] as const) balloon(scope, { x, z }, HEIGHT, color, true);
    const hazards: Box[] = [];
    const spikes: { x: number; y: number; z: number; flip: boolean }[] = [];
    const pads: { x: number; y: number; z: number }[] = [];
    const { height, inset } = CONFIG.spikes;
    LAYOUT.forEach((line, row) =>
      [...line].forEach((mark, col) => {
        const { x, z } = center(col, row);
        if (mark === ".") {
          pads.push({ x, y: 0.005, z }, { x, y: HEIGHT - 0.005, z });
          return;
        }
        const up = mark === "C";
        const half = TILE / 2 - inset;
        hazards.push({
          minX: x - half, maxX: x + half, minZ: z - half, maxZ: z + half,
          minY: up ? HEIGHT - height : 0, maxY: up ? HEIGHT : height,
        });
        for (const dx of [-0.67, 0, 0.67]) {
          for (const dz of [-0.67, 0, 0.67]) {
            spikes.push({ x: x + dx, y: up ? HEIGHT - height / 2 : height / 2, z: z + dz, flip: up });
          }
        }
      }),
    );
    const cone = CreateCylinder("spikes", { diameterTop: 0, diameterBottom: 0.42, height, tessellation: 6 }, scope.scene);
    scope.copies(cone, "#c9502f", spikes, 0.15);
    const pad = CreateCylinder("pads", { diameter: 1.7, height: 0.02, tessellation: 24 }, scope.scene);
    scope.copies(pad, "#e9d9a8", pads, 0.1);
    // The safe places light up whenever the room is about to turn over.
    const [resting, glowing] = [pad.material, scope.material("#ffe28a", 1)];

    const barrier: Box = { minX: bounds.minX, maxX: bounds.maxX, minY: 0, ...BARRIER };
    shape(scope, "counter", barrier, "#8a4b2a");

    const cardSpots = CARD_SPOTS.map(([x, z]) => {
      // Hung halfway up, so it can be reached from the floor and from the ceiling.
      scope.box("cord", { minX: x - 0.015, maxX: x + 0.015, minY: 0, maxY: HEIGHT, minZ: z + 0.03, maxZ: z + 0.06 }, "#e9d9a8", {
        solid: false,
      });
      return { x, y: HEIGHT / 2, z };
    });

    const kind = pick(riddleRng, Object.keys(SUMS) as SumKind[]);
    const sum = SUMS[kind];
    const choice = new CardChoice(scope, "#e07b39", cardSpots, pickSums(riddleRng, kind), ({ total }) => ({ text: String(total) }), CONFIG.gravityFlip.numberAbove);

    const motions = new Motions();
    const shown = shuffled(riddleRng, PORTRAITS).slice(0, WALL.length);
    const odd = Math.floor(riddleRng() * WALL.length);
    const pictures = hangPictures(scope, motions, shown.map((picture) => ({ picture })), WALL, "#c9502f", (i) => ({ over: i === odd, name: `the ${nameOf(shown[i]!)}` }));
    const lamp = standLamp(scope, motions, { ...LAMP, ceiling: HEIGHT }, { under: "key", lit: false });
    let hasKey = false;
    /** The way it looks to someone on the floor. Whoever wrote it was on the ceiling. */
    const written = (i: number): string => turned(choice.item.parts[i]!);
    const pickOdd = new PickOne(ctx, pictures, odd, () => {
      pictures[odd]!.open(written(0));
      lamp.light(true);
      sound.ding();
      trail.solve(0);
    }, "It hangs just like the others.");
    const box = new WallSafe(ctx, motions, FUSES, {
      label: "the fuse box", key: () => hasKey,
      onOpen: () => {
        hasKey = false;
        box.write(written(1));
        trail.solve(2);
      },
    });
    // Easy to find from either side of the room, even though left and right trade places.
    new TextPanel(scope, "fuses", { width: 0.8, height: 0.22, size: 0.7, background: "#e8c25a", at: beside(FUSES, 0, 0.5, 0.02), facing: FUSES.facing }).set("FUSES", "#3a2a1c");
    const lift = {
      spot: lamp.spot,
      get label() { return player.gravity < 0 ? "Look under the lampshade" : "It's standing on the ceiling. You aren't."; },
      use: () => {
        if (player.gravity > 0) return sound.thud();
        if (hasKey || trail.at > 1) return;
        lamp.open();
        hasKey = true;
        sound.pickup();
        trail.solve(1);
      },
    };
    const trail: Trail = new Trail([
      {
        where: "The walls on both sides of the elevator. One picture hangs upside down. Look behind it.",
        clue: "Five pictures by the elevator. One hangs like nobody else.",
        get usables() { return pickOdd.usables; }, get step() { return pickOdd.step; },
        hints: ["Compare the tops and bottoms.", "One is the wrong way up, compared to the other four.", `It's the ${nameOf(shown[odd]!)}.`],
      },
      {
        where: "A lamp stands on the ceiling, past the big counter. Walk to it when the room is upside down.",
        clue: "A lamp just came on. You'll have to stand where it stands.",
        get note() { return `Behind the ${nameOf(shown[odd]!)}, seen from the floor: ${written(0)}`; },
        placed: true, usables: [lift], step: lift,
        hints: ["The lamp isn't standing on the floor.", "It stands on the ceiling. Wait for the flip, then walk over to it.", "It's past the big wall, near the middle. Look under its shade."],
      },
      {
        where: "The yellow FUSES sign on the side wall, level with the lamp.",
        clue: "The key says FUSES. The box is on a wall, past the counter.",
        note: "Under the lampshade: a key that says FUSES.",
        usables: [box.usable], step: box.usable,
        hints: ["Look at the walls behind the big counter.", "There's a yellow FUSES sign on a side wall, level with the lamp.", "Go from the lamp to the yellow sign, and unlock the box."],
      },
      {
        where: `Turn both numbers in your notes upside down. Then ${sum.plainly}. Take the card with that number.`,
        clue: `Both were written by someone on the ceiling. ${sum.clue}`,
        get note() { return `In the fuse box, seen from the floor: ${written(1)}`; },
        get hints() {
          const [a, b] = choice.item.parts;
          return ["Whoever wrote these was standing on the ceiling. How did they look to them?", `Turn each number upside down. Then ${sum.plainly}.`, `Turned over, they are ${a} and ${b}. The card says ${choice.item.total}.`];
        },
      },
    ]);
    const flip = new GravityFlip(ctx);
    return follow(trail, {
      bounds,
      height: HEIGHT,
      cardSpots,
      choice,
      kind,
      get carrying() {
        return hasKey ? ("key" as const) : null;
      },
      cardPlaced: (spot: Vec3) => choice.place(spot),
      get decoys() {
        return choice.decoys;
      },
      onDecoy: (decoy: Decoy) => choice.take(decoy),
      alsoGlow: choice.cards,
      gates: [barrier],
      flip,
      // One flip behind, so a copy is always on the other side of the room from someone waiting.
      copyDelay: CONFIG.gravityFlip.every,
      update(dt: number) {
        choice.update(dt);
        motions.update(dt);
        flip.update(dt);
        pad.material = flip.left <= CONFIG.gravityFlip.warning ? glowing : resting;
        const body = player.box();
        if (hazards.some((hazard) => overlaps(body, hazard))) ctx.hit();
      },
    });
  },
};

export default upsideDown;
