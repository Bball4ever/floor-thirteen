import { CreateCylinder } from "@babylonjs/core/Meshes/Builders/cylinderBuilder";
import { CONFIG } from "../config";
import { overlaps, type Box, type Vec3 } from "../core/physics";
import { GravityFlip } from "../entities/gravity-flip";
import { CardChoice, shuffled } from "../puzzles/card-choice";
import { buildShell, hangPosters } from "./kit";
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

const center = (col: number, row: number): { x: number; z: number } => ({ x: (col - 3) * TILE, z: (row + 0.5) * TILE });

const upsideDown: FloorDef = {
  id: "upside-down",
  number: 2,
  name: "Upside Down",
  riddle: "What goes up must come down.\nThen up. Then down.",
  accent: "#e07b39",
  allows: ["mannequins", "copycat"],
  timeBonus: CONFIG.gravityFlip.timeBonus + CONFIG.puzzle.think,
  stackedBonus: CONFIG.gravityFlip.stackedBonus,
  build(ctx) {
    const { scope, player, riddleRng } = ctx;
    const bounds = { minX: -7, maxX: 7, maxZ: LAYOUT.length * TILE };
    buildShell(scope, bounds, HEIGHT, { floor: "#2f6f73", wall: "#d8c8a4", ceiling: "#2f6f73", accent: "#e07b39", ground: "tiles", lamps: false });
    hangPosters(scope, bounds, "#e07b39", [
      { wall: "door", along: -2.7, text: "Please wipe your feet\nbefore using the ceiling." },
      { wall: "door", along: 2.7, text: "Low ceiling.\nHigh floor." },
      { wall: "right", along: 9, text: "Contents may shift\nduring your stay." },
    ]);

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
    scope.box("barrier", barrier, "#8a4b2a");

    const cardSpots = CARD_SPOTS.map(([x, z]) => {
      // Hung halfway up, so it can be reached from the floor and from the ceiling.
      scope.box("cord", { minX: x - 0.015, maxX: x + 0.015, minY: 0, maxY: HEIGHT, minZ: z + 0.03, maxZ: z + 0.06 }, "#e9d9a8", {
        solid: false,
      });
      return { x, y: HEIGHT / 2, z };
    });

    // Two whole pairs, so the number in the clue is often hanging there as a trap, and half of a third.
    const [a, b, c] = shuffled(riddleRng, TWINS);
    const numbers = shuffled(riddleRng, [...a!, ...b!, c![riddleRng() < 0.5 ? 0 : 1]]);
    const choice = new CardChoice(scope, "#e07b39", cardSpots, numbers, (text) => ({ text }), CONFIG.gravityFlip.numberAbove);

    const flip = new GravityFlip(ctx);
    const instance = {
      bounds,
      height: HEIGHT,
      cardSpots,
      choice,
      get clue() {
        const twins = TWINS.find((pair) => (pair as readonly string[]).includes(choice.item))!;
        return `From the ceiling, my number is ${twins[0] === choice.item ? twins[1] : twins[0]}.`;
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
        flip.update(dt);
        const body = player.box();
        if (hazards.some((hazard) => overlaps(body, hazard))) ctx.hit();
      },
    };
    return instance;
  },
};

export default upsideDown;
