import { CreateSphere } from "@babylonjs/core/Meshes/Builders/sphereBuilder";
import { CONFIG } from "../config";
import type { Box, Vec3 } from "../core/physics";
import { TextPanel } from "../core/text-panel";
import { Mannequins } from "../entities/mannequins";
import type { Picture } from "../puzzles/art";
import { shuffled } from "../puzzles/card-choice";
import { GlassCase } from "../puzzles/case";
import { Things } from "../puzzles/things";
import { makeSigns, type Outfit } from "../puzzles/window";
import { buildShell, hangPosters } from "./kit";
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
  { x: 9.8, z: 13.4 },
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

/** Where the signs hang, and which way you look to read one. */
const SIGNS = [
  { at: { x: -11.97, y: 1.7, z: 8 }, facing: -Math.PI / 2 },
  { at: { x: 0, y: 1.6, z: 14.97 }, facing: 0 },
  { at: { x: 11.97, y: 1.7, z: 18 }, facing: Math.PI / 2 },
];

const departmentStore: FloorDef = {
  id: "department-store",
  number: 1,
  name: "Department Store",
  riddle: "It's rude to stare. Do it anyway.",
  accent: "#1fa79b",
  allows: [],
  // The hardest floor, so it waits for the end and gets more time than its neighbors.
  earliest: 11,
  timeBonus: CONFIG.mannequins.timeBonus,
  build(ctx) {
    const { scope, riddleRng, sound } = ctx;
    const bounds = { minX: -12, maxX: 12, maxZ: 28 };
    buildShell(scope, bounds, 3.4, { floor: "#8f7f72", wall: "#d9ceb8", ceiling: "#ece4d2", accent: "#1fa79b", ground: "carpet" });
    hangPosters(scope, bounds, "#1fa79b", [
      { wall: "door", along: -2.7, text: "Everything must go.\nSome of it already has." },
      { wall: "door", along: 2.7, text: "Fitting rooms closed.\nSomething fit." },
      { wall: "left", along: 13.4, text: "Our staff have\nexcellent posture." },
    ]);

    const block = ([minX, maxX, minZ, maxZ]: readonly [number, number, number, number], maxY: number): Box => ({
      minX, maxX, minY: 0, maxY, minZ, maxZ,
    });
    SHELVES.forEach((shelf) => scope.box("shelf", block(shelf, 2.3), "#8a6a4c", { paint: { pattern: "planks", accent: "#1fa79b" } }));
    COUNTERS.forEach((counter) => scope.box("counter", block(counter, 1.1), "#a98a62", { paint: { pattern: "planks", accent: "#1fa79b" } }));
    const cardSpots = CARD_SPOTS.map(([x, z]) => {
      scope.box("stand", block([x - 0.25, x + 0.25, z - 0.25, z + 0.25], 1.1), "#1fa79b");
      return { x, y: 1.3, z };
    });

    for (const [x, z] of RAILS) scope.box("rail", block([x - 0.3, x + 0.3, z - 0.3, z + 0.3], 1.1), "#8a6a4c");

    // Three dummies to dress, and more clothes than they need.
    const cream = "#f0e2c4";
    for (const { x, z } of DUMMIES) {
      scope.solid(block([x - 0.45, x + 0.45, z - 0.45, z + 0.45], 1.9));
      const part = (minX: number, maxX: number, minY: number, maxY: number, depth: number, color = cream): void =>
        void scope.box("dummy", { minX: x + minX, maxX: x + maxX, minY, maxY, minZ: z - depth, maxZ: z + depth }, color, { solid: false });
      part(-0.45, 0.45, 0, PLINTH, 0.45, "#1fa79b");
      part(-0.04, 0.04, PLINTH, 0.9, 0.04, "#7a5638");
      part(-0.19, 0.19, 0.9, 1.72, 0.12);
      part(-0.05, 0.05, 1.72, 1.8, 0.05, "#7a5638");
      part(-0.12, 0.12, 1.8, 2.1, 0.12);
    }
    const clothes = shuffled(riddleRng, CLOTHES);
    const outfit = clothes.slice(0, DUMMIES.length) as unknown as Outfit;
    const homes = shuffled(riddleRng, LYING);
    const signs = makeSigns(riddleRng, shuffled(riddleRng, CLOTHES), outfit);
    SIGNS.forEach(({ at, facing }, i) =>
      new TextPanel(scope, `sign-${i}`, { width: 2.6, height: 0.9, size: 0.2, background: "#f7efd8", frame: "#1fa79b", at, facing }).set(signs[i]!, "#3a2a1c"));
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
      get clue() {
        return lock.open ? "The window is perfect. So is the exit." : "Dress the window. Three signs know how. Then ring the bell.";
      },
      get carrying() {
        return things.carrying;
      },
      cardPlaced: (spot: Vec3) => lock.place(spot),
      outOfReach: () => lock.outOfReach(),
      get usables() {
        return lock.open ? [] : [...things.usables, bell];
      },
      nextStep: () => (lock.open ? null : (things.stepToward(outfit) ?? bell)),
      notes: SIGNS.map(({ at }) => at),
      update: (dt: number) => mannequins.update(dt),
      onHit: () => mannequins.sendHome(),
    };
    return instance;
  },
};

export default departmentStore;
