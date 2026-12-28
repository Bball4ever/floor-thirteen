import { CreateCylinder } from "@babylonjs/core/Meshes/Builders/cylinderBuilder";
import { CONFIG } from "../config";
import { overlaps, type Box, type Vec3 } from "../core/physics";
import { pick, type Rng } from "../core/rng";
import { GravityFlip } from "../entities/gravity-flip";
import { CardChoice, shuffled } from "../puzzles/card-choice";
import { ClueHunt } from "../puzzles/clue-hunt";
import type { Place } from "./furniture";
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
  "CC.CC.C",
  "CC.CC.C",
  "CC.CC.C",
  "FFFFFFF",
  "FFFFFFF",
  ".C...C.",
  "F..C..F",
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
  add: { of: (a: number, b: number) => a + b, heading: "Add up what they meant.", plainly: "add them" },
  take: { of: (a: number, b: number) => Math.abs(a - b), heading: "Take the smaller one they meant from the bigger one.", plainly: "take the smaller one from the bigger one" },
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

/** Two on the floor and two on the ceiling, always beside a safe way past. */
const HIDING: readonly Place[] = [
  { piece: "plant", x: -6.5, z: 3 }, { piece: "crate", x: 6.4, z: 3, turn: 1 }, { piece: "armchair", x: -6.4, z: 13.2, turn: 3, ceiling: HEIGHT }, { piece: "cabinet", x: 6.4, z: 14.8, turn: 1, ceiling: HEIGHT },
];
const JOKES = ["Please wipe your feet before using the ceiling.", "Low ceiling. High floor.", "Contents may have shifted during your stay."];

const center = (col: number, row: number): { x: number; z: number } => ({ x: (col - 3) * TILE, z: (row + 0.5) * TILE });

const upsideDown: FloorDef = {
  id: "upside-down",
  number: 2,
  name: "Upside Down",
  riddle: "What goes up must come down.\nThen up. Then down.",
  accent: "#e07b39",
  keepsake: { picture: "balloon", memories: ["From where I walked on the lamps' side of things.", "From where falling was how you got around.", "From where up was a temporary arrangement."] },
  allows: ["mannequins", "copycat"],
  timeBonus: CONFIG.gravityFlip.timeBonus + CONFIG.puzzle.think,
  stackedBonus: CONFIG.gravityFlip.stackedBonus,
  build(ctx) {
    const { scope, player, riddleRng } = ctx;
    const bounds = { minX: -7, maxX: 7, maxZ: LAYOUT.length * TILE };
    buildShell(scope, bounds, HEIGHT, { floor: "#2f6f73", wall: "#d8c8a4", ceiling: "#2f6f73", accent: "#e07b39", ground: "tiles", lamps: false });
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

    // What they say depends on which card is real, and that is settled after the furniture is in place.
    const numbers: string[] = ["", ""];
    const hunt = new ClueHunt(ctx, HIDING, numbers, JOKES, {
      heading: `Two notes were written on the ceiling.\n${sum.heading}`,
      spares: [`${pick(riddleRng, TWINS.flat())}\n(written on the floor)`],
    });
    const flip = new GravityFlip(ctx);
    const instance = {
      bounds,
      height: HEIGHT,
      cardSpots,
      choice,
      kind,
      get clue() {
        return hunt.done ? "The answer is over a card." : "Two numbers are hiding. Look low. Look high.";
      },
      hunt,
      get notebook() {
        return hunt.notebook;
      },
      get usables() {
        return hunt.usables;
      },
      nextStep: () => hunt.step,
      get hints() {
        if (!hunt.done) return hunt.hints;
        const [a, b] = choice.item.parts;
        return ["Whoever wrote these was standing on the ceiling. You weren't.", `Turn each number upside down first. Then ${sum.plainly}.`, `Turned over, they are ${a} and ${b}. The card says ${choice.item.total}.`];
      },
      cardPlaced(spot: Vec3) {
        choice.place(spot);
        choice.item.parts.forEach((part, i) => (numbers[i] = `${turned(part)}\n(written on the ceiling)`));
      },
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
        flip.update(dt);
        const body = player.box();
        if (hazards.some((hazard) => overlaps(body, hazard))) ctx.hit();
      },
    };
    return instance;
  },
};

export default upsideDown;
