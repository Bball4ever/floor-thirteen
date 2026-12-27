import { CONFIG } from "../config";
import type { Box, Vec3 } from "../core/physics";
import { pick } from "../core/rng";
import { Mannequins } from "../entities/mannequins";
import { CardChoice, shuffled } from "../puzzles/card-choice";
import { OBJECT_NAMES, OBJECTS } from "../puzzles/riddles";
import { buildShell, hangPosters } from "./kit";
import type { Decoy, FloorDef } from "./types";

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
  [-10.6, 18],
  [0.5, 17.8],
  [10.6, 22.5],
  [-6.5, 26.6],
  [1.5, 26.4],
] as const;

/** Spread along every way in: one in plain view from the elevator, and two off to its sides, out of sight. */
const HOMES = [
  { x: 2, z: 7 },
  { x: -6, z: 9 },
  { x: -10.2, z: 13.3 },
  { x: 0, z: 13.5 },
  { x: 9.8, z: 13.6 },
  { x: -3.6, z: 18 },
  { x: 4.6, z: 18.4 },
  { x: -10.4, z: 4 },
  { x: 10.4, z: 4 },
  { x: -6, z: 6 },
  { x: -2, z: 18 },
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
  timeBonus: CONFIG.mannequins.timeBonus + CONFIG.puzzle.think,
  build(ctx) {
    const { scope, riddleRng } = ctx;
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

    // Each stand is a display for one object. The riddle is about the one with the real card.
    const items = shuffled(riddleRng, OBJECT_NAMES).slice(0, cardSpots.length);
    // High enough to see over the shelves.
    const choice = new CardChoice(scope, "#1fa79b", cardSpots, items, (picture) => ({ picture }), 1.4);
    const riddles = items.map((item) => pick(riddleRng, OBJECTS[item]!));

    const mannequins = new Mannequins(ctx, bounds, HOMES, { height: 3.4 });
    const instance = {
      bounds,
      height: 3.4,
      cardSpots,
      choice,
      get clue() {
        return riddles[choice.answer]!;
      },
      cardPlaced: (spot: Vec3) => choice.place(spot),
      get decoys() {
        return choice.decoys;
      },
      onDecoy: (decoy: Decoy) => choice.take(decoy),
      alsoGlow: choice.cards,
      update(dt: number) {
        choice.update(dt);
        mannequins.update(dt);
      },
      onHit: () => mannequins.sendHome(),
    };
    return instance;
  },
};

export default departmentStore;
