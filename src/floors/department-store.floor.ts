import { CreateSphere } from "@babylonjs/core/Meshes/Builders/sphereBuilder";
import { CONFIG } from "../config";
import type { Box, Vec3 } from "../core/physics";
import { TextPanel } from "../core/text-panel";
import { Mannequins } from "../entities/mannequins";
import type { Picture } from "../puzzles/art";
import { shuffled } from "../puzzles/card-choice";
import { GlassCase } from "../puzzles/case";
import { ClueHunt } from "../puzzles/clue-hunt";
import { nameOf, Things } from "../puzzles/things";
import { makeSigns, type Outfit } from "../puzzles/window";
import type { Place } from "./furniture";
import { buildShell } from "./kit";
import { shape } from "./shapes";
import type { FloorDef, Usable } from "./types";

/** Each entry is minX, maxX, minZ, maxZ. Every aisle is at least 2.4 m wide, with no dead ends. */
const SHELVES = [
  [-8.5, -7.5, 5, 11],
  [-4.5, -3.5, 6, 12],
  [-0.5, 0.5, 7, 12],
  [3.5, 4.5, 5, 11],
  [7.5, 8.5, 6, 12],
  [-9.5, -5.5, 15, 16],
  [-2.5, 2.5, 15, 16],
  [5.5, 9.5, 15, 16],
  [-9, -4.5, 19.5, 20.5],
  [-1.2, 3.5, 19.5, 20.5],
  [6.5, 9.5, 19.5, 20.5],
] as const;

/** Low enough to see over, too high to climb. */
const COUNTERS = [
  [-3, 3, 23.2, 24],
  [-9, -6, 23.2, 24],
  [6, 9, 23.2, 24],
] as const;

const CARD_SPOTS = [
  [10.8, 26.6],
  [0.5, 17.8],
  [10.6, 22.5],
  [-6.5, 26.6],
  [-11, 23.4],
] as const;

/** One in plain view, and one to each side. They come back here when the bell rings, so all three are in the way home. */
const HOMES = [
  { x: 2, z: 7 },
  { x: -6, z: 9 },
  { x: 6, z: 13.4 },
];

/** The dummies in the window, from left to right. They stay on their plinths. */
const DUMMIES = [0.6, 3.2, 5.8].map((x) => ({ x, z: 27.3 }));
const PLINTH = 0.3;
/** How high up each thing is worn, above the plinth. */
const WORN: Partial<Record<Picture, number>> = { hat: 1.92, glasses: 1.64, scarf: 1.36, tie: 1.16, shoe: 0.2 };
const CLOTHES = Object.keys(WORN) as Picture[];
/** Where clothes lie: two rails by the walls, and the counters. */
const RAILS = [[-11.4, 13.4], [11.4, 6.5]] as const;
const LYING = [...RAILS.map(([x, z]) => ({ x, y: 1.35, z })), ...[-7.5, 0, 7.5].map((x) => ({ x, y: 1.32, z: 23.6 }))];
const BELL = { x: -1.8, z: 27.3 };

/** Where the window dresser may have left the instructions. */
const HIDING: readonly Place[] = [
  // All of it tall. Nobody gets to climb out of reach of the staff.
  { piece: "wardrobe", x: -11.6, z: 3.5, turn: 3 }, { piece: "mirror", x: 11.6, z: 2.6, turn: 1 }, { piece: "coat", x: -4, z: 5.6 }, { piece: "mirror", x: 4, z: 11.5, turn: 2 },
  { piece: "cabinet", x: 0, z: 12.4 }, { piece: "wardrobe", x: 11.6, z: 17.3, turn: 1 }, { piece: "coat", x: -11.6, z: 18, turn: 3 },
];
const JOKES = ["Everything must go. Some of it already has.", "Fitting rooms closed. Something fit.", "Our staff have excellent posture.", "Sold out. We can't say of what."];

/** The shop window behind the dummies: left, right, bottom and top. */
const GLASS = { minX: -0.5, maxX: 6.9, minY: 0.5, maxY: 2.9 };
/** The street outside at night: how far along, how wide and how tall each building is. */
const STREET = [[0, 1.1, 1.5], [1.2, 0.8, 1], [2.1, 1.3, 1.8], [3.5, 0.9, 1.2], [4.5, 1.2, 1.6], [5.8, 1.5, 0.9]] as const;

const departmentStore: FloorDef = {
  id: "department-store",
  number: 1,
  name: "Department Store",
  riddle: "It's rude to stare. Do it anyway.",
  accent: "#1fa79b",
  keepsake: { picture: "hat", memories: ["From where nobody moved while I watched.", "From where turning around was the only safe thing to do.", "From where the customers were on display."] },
  allows: [],
  // The hardest floor, so it waits for the end and gets more time than its neighbors.
  earliest: 11,
  timeBonus: CONFIG.mannequins.timeBonus,
  build(ctx) {
    const { scope, riddleRng, sound } = ctx;
    const bounds = { minX: -12, maxX: 12, maxZ: 28 };
    buildShell(scope, bounds, 3.4, { floor: "#8f7f72", wall: "#d9ceb8", ceiling: "#ece4d2", accent: "#1fa79b", ground: "carpet" });
    const block = ([minX, maxX, minZ, maxZ]: readonly [number, number, number, number], maxY: number): Box => ({
      minX, maxX, minY: 0, maxY, minZ, maxZ,
    });
    SHELVES.forEach((shelf) => shape(scope, "goods", block(shelf, 2.3), "#8a6a4c"));
    COUNTERS.forEach((counter) => shape(scope, "counter", block(counter, 1.1), "#a98a62"));
    const cardSpots = CARD_SPOTS.map(([x, z]) => {
      shape(scope, "stand", block([x - 0.25, x + 0.25, z - 0.25, z + 0.25], 1.1), "#1fa79b");
      return { x, y: 1.3, z };
    });

    for (const [x, z] of RAILS) scope.box("rail", block([x - 0.3, x + 0.3, z - 0.3, z + 0.3], 1.1), "#8a6a4c");

    // A real window onto the street, with a stage in front of it.
    const { minX: left, maxX: right, minY: sill, maxY: top } = GLASS;
    const back = bounds.maxZ;
    const flat = (minX: number, maxX: number, minY: number, maxY: number, out: number, color: string, glow = 0): void =>
      scope.detail({ minX, maxX, minY, maxY, minZ: back - out, maxZ: back - out + 0.01 }, color, glow);
    flat(left, right, sill, top, 0.02, "#27406b", 0.9);
    flat(left, right, sill, sill + 0.7, 0.025, "#4d5f8f", 0.9);
    flat(right - 1.1, right - 0.7, top - 0.65, top - 0.25, 0.03, "#fff0c2", 1);
    for (const [along, wide, tall] of STREET) {
      flat(left + along, left + along + wide, sill, sill + tall, 0.035, "#182238", 0.9);
      for (let up = 0.25; up < tall - 0.2; up += 0.35) for (let i = 0.15; i < wide - 0.2; i += 0.3) if ((up * 20 + i * 10 + along * 3) % 3 < 1.6) flat(left + along + i, left + along + i + 0.14, sill + up, sill + up + 0.18, 0.045, "#ffd27a", 1);
    }
    const frame = (minX: number, maxX: number, minY: number, maxY: number, depth: number, color: string): void =>
      scope.detail({ minX, maxX, minY, maxY, minZ: back - depth, maxZ: back }, color);
    for (const x of [left, (left * 2 + right) / 3, (left + right * 2) / 3, right]) frame(x - 0.05, x + 0.05, sill, top, 0.09, "#f0e2c4");
    for (const y of [sill, top]) frame(left - 0.05, right + 0.05, y - 0.05, y + 0.05, 0.12, "#f0e2c4");
    // Curtains, tied back at each end, and a striped awning along the top.
    for (const [from, to] of [[left - 0.75, left - 0.05], [right + 0.05, right + 0.75]] as const) {
      for (let i = 0; i < 4; i++) frame(from + i * 0.175, from + i * 0.175 + 0.12, 0.05, top + 0.15, 0.12 + (i % 2) * 0.06, i % 2 ? "#1fa79b" : "#178277");
      frame(from, to, 1.1, 1.2, 0.2, "#e8b04a");
    }
    for (let i = 0; i < 18; i++) frame(left - 0.75 + i * 0.494, left - 0.75 + (i + 1) * 0.494, top + 0.1, top + 0.4, 0.45, i % 2 ? "#f0e2c4" : "#1fa79b");
    scope.box("stage", { minX: left - 0.1, maxX: right + 0.1, minY: 0, maxY: 0.08, minZ: 26.82, maxZ: back }, "#a98a62", { solid: false, paint: { pattern: "planks", accent: "#1fa79b" } });

    // Three dummies to dress, and more clothes than they need.
    const cream = "#f0e2c4";
    for (const { x, z } of DUMMIES) {
      scope.solid(block([x - 0.45, x + 0.45, z - 0.45, z + 0.45], 1.9));
      const part = (minX: number, maxX: number, minY: number, maxY: number, depth: number, color = cream): void =>
        void scope.box("dummy", { minX: x + minX, maxX: x + maxX, minY, maxY, minZ: z - depth, maxZ: z + depth }, color, { solid: false });
      part(-0.45, 0.45, 0, PLINTH, 0.45, "#1fa79b");
      // Left and right are the way someone in the shop sees them.
      new TextPanel(scope, "plinth", { width: 0.8, height: 0.13, size: 0.75, background: "#f0e2c4", at: { x, y: 0.22, z: z - 0.46 }, facing: 0 }).set(["LEFT", "MIDDLE", "RIGHT"][DUMMIES.findIndex((one) => one.x === x)]!, "#3a2a1c");
      part(-0.04, 0.04, PLINTH, 0.9, 0.04, "#7a5638");
      part(-0.19, 0.19, 0.9, 1.72, 0.12);
      part(-0.05, 0.05, 1.72, 1.8, 0.05, "#7a5638");
      part(-0.12, 0.12, 1.8, 2.1, 0.12);
    }
    const clothes = shuffled(riddleRng, CLOTHES);
    const outfit = clothes.slice(0, DUMMIES.length) as unknown as Outfit;
    const homes = shuffled(riddleRng, LYING);
    const signs = makeSigns(riddleRng, shuffled(riddleRng, CLOTHES), outfit);
    const hunt = new ClueHunt(ctx, HIDING, signs, JOKES, {
      heading: "This season's window:",
      // Whatever was in fashion then says nothing about now.
      spares: shuffled(riddleRng, CLOTHES).slice(0, 2).map((picture, i) => `Last season, the ${nameOf(picture)} went ${i ? "on the left" : "in the middle"}.`),
    });
    const things = new Things(
      ctx,
      clothes.map((picture, i) => ({ picture, home: homes[i]! })),
      DUMMIES.map(({ x, z }) => ({ x, y: 1.45, z: z - 0.5 })),
      (picture, { x, z }) => ({ x, y: PLINTH + WORN[picture]!, z: z + 0.3 }),
    );
    const lock = new GlassCase(ctx);
    scope.box("bell-stand", block([BELL.x - 0.2, BELL.x + 0.2, BELL.z - 0.2, BELL.z + 0.2], 1.1), "#8a6a4c");
    scope.own(CreateSphere("bell", { diameter: 0.26, slice: 0.5, segments: 8 }, scope.scene), "#e8b04a", 0.4).position.set(BELL.x, 1.1, BELL.z);
    const bell: Usable = {
      spot: { ...BELL, y: 1.25 },
      get label() {
        return things.full ? "Ring the bell" : "The window isn't dressed yet";
      },
      use() {
        if (!things.full) return sound.thud();
        if (things.holds(outfit)) {
          lock.unlock();
          things.letGo();
          // Between the card and the way out, so walking home backward is no way to keep an eye on them.
          mannequins.sendHome();
          mannequins.hurry = true;
          return ctx.say("Thank you for shopping. The staff will see you out.");
        }
        ctx.mistake();
        ctx.say("The window looks wrong. It knows it, too.");
      },
    };

    const mannequins = new Mannequins(ctx, bounds, HOMES, { height: 3.4 });
    const instance = {
      bounds,
      height: 3.4,
      cardSpots,
      things,
      outfit,
      signs,
      lock,
      hunt,
      get notebook() {
        return lock.open ? null : hunt.notebook;
      },
      get clue() {
        if (lock.open) return "The window is perfect. So is the exit.";
        return hunt.done ? "Dress the shop window just right. Then ring the bell." : "Dress the dummies in the shop window. Three notes say how.";
      },
      get carrying() {
        return things.carrying;
      },
      cardPlaced: (spot: Vec3) => lock.place(spot),
      outOfReach: () => lock.outOfReach(),
      get usables() {
        return lock.open ? [] : [...hunt.usables, ...things.usables, bell];
      },
      nextStep: () => (lock.open ? null : (hunt.step ?? things.stepToward(outfit) ?? bell)),
      get hints() {
        if (lock.open) return ["Walk home slowly, and keep the staff in front of you."];
        if (!hunt.done) return hunt.hints;
        const [left, middle, right] = outfit.map(nameOf);
        return ["Read all three notes together. Cross out whatever breaks any of them.", `In the middle: the ${middle}.`, `From the left: ${left}, ${middle}, ${right}. Then ring the bell.`];
      },
      update: (dt: number) => mannequins.update(dt),
      onHit: () => mannequins.sendHome(),
    };
    return instance;
  },
};

export default departmentStore;
