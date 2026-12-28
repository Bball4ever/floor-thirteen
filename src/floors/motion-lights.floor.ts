import { CONFIG } from "../config";
import type { Paint } from "../core/paint";
import type { Vec3 } from "../core/physics";
import { buildFigure } from "../entities/figure";
import { MotionSensor } from "../entities/motion-sensor";
import { Shutters } from "../entities/shutters";
import { Stalker } from "../entities/stalker";
import type { Picture } from "../puzzles/art";
import { CardChoice, shuffled } from "../puzzles/card-choice";
import { PictureSheet } from "../puzzles/pictures";
import { nameOf } from "../puzzles/things";
import { buildShell } from "./kit";
import { shape } from "./shapes";
import type { Decoy, FloorDef } from "./types";

const HEIGHT = 3;
/** Shelving as minX, maxX, minZ, maxZ. */
const SHELVES = [
  [-6.5, -5.5, 2.5, 6.5],
  [-2.5, -1.5, 4, 7],
  [2, 3, 3, 6.5],
  [6, 7, 2.5, 6],
  [-7.5, -3, 11.5, 12.5],
  [-0.5, 0.5, 10.5, 14],
  [3.5, 7.5, 12, 13],
  [-7, -6, 19, 23],
  [-3, 1, 20, 21],
  [4, 5, 18.5, 22.5],
] as const;

/** Two walls across the room. Each has two doors that only open for stillness. */
const WALLS = [
  { z: 8.5, doors: [-4.75, 4.75] },
  { z: 16, doors: [-7.25, 1.75] },
] as const;
const DOOR_HALF = 0.9;

const CARD_SPOTS = [
  [-8.5, 21],
  [-4.5, 24.5],
  [0.5, 23.5],
  [7.5, 23.5],
  [7.5, 18.5],
] as const;

const SYMBOLS: readonly Picture[] = ["moon", "star", "bolt", "heart", "eye"];
/** Where wrong answers are painted, two at each, on the walls people have to rest beside. */
const GLOWS = [{ x: 0, z: 8.33 }, { x: -2.75, z: 15.83 }, { x: 0, z: 25.98 }] as const;

const HOMES = [
  { x: 9, z: 15 },
  { x: 9.3, z: 25.3 },
];

const PAINTS: Record<string, { paint: Paint }> = {
  wall: { paint: { pattern: "wallpaper", accent: "#e5c44c", height: HEIGHT } },
  shelf: { paint: { pattern: "planks", accent: "#e5c44c" } },
};

const motionLights: FloorDef = {
  id: "motion-lights",
  number: 5,
  name: "Motion Lights",
  riddle: "Rest, and you'll be in the dark.",
  accent: "#e5c44c",
  allows: ["mannequins", "copycat"],
  timeBonus: CONFIG.motionLights.timeBonus,
  stackedBonus: CONFIG.motionLights.stackedBonus,
  build(ctx) {
    const { scope, riddleRng } = ctx;
    const c = CONFIG.motionLights;
    const bounds = { minX: -10, maxX: 10, maxZ: 26 };
    buildShell(scope, bounds, HEIGHT, { floor: "#6d675d", wall: "#a89878", ceiling: "#8e8674", accent: "#e5c44c", ground: "carpet" });
    const slab = (name: string, minX: number, maxX: number, minZ: number, maxZ: number, maxY: number, color: string) =>
      scope.box(name, { minX, maxX, minY: 0, maxY, minZ, maxZ }, color, PAINTS[name]);
    for (const [minX, maxX, minZ, maxZ] of SHELVES) shape(scope, "files", { minX, maxX, minY: 0, maxY: 2.3, minZ, maxZ }, "#7c5a3c");

    const places = WALLS.flatMap(({ z, doors }) => {
      let from: number = bounds.minX;
      for (const x of doors) {
        slab("wall", from, x - DOOR_HALF, z - 0.15, z + 0.15, HEIGHT, "#a89878");
        from = x + DOOR_HALF;
      }
      slab("wall", from, bounds.maxX, z - 0.15, z + 0.15, HEIGHT, "#a89878");
      return doors.map((x) => ({ x, z, halfWidth: DOOR_HALF }));
    });
    const shutters = new Shutters(ctx, places, HEIGHT);
    const doors = shutters.all;

    const cardSpots = CARD_SPOTS.map(([x, z]) => {
      shape(scope, "crate", { minX: x - 0.35, maxX: x + 0.35, minY: 0, maxY: 1.05, minZ: z - 0.35, maxZ: z + 0.35 }, "#8a6a48");
      return { x, y: 1.3, z };
    });

    const choice = new CardChoice(scope, "#e5c44c", cardSpots, shuffled(riddleRng, SYMBOLS), (picture) => ({ picture }));
    // Paint nobody can see until the lights go out.
    const glow = new PictureSheet(scope, choice.items.map((picture) => ({ picture })), "#4f9a6a", "#b7ffd9");
    const paint = GLOWS.map(({ x, z }) => choice.items.map((_, i) => glow.flat(i, { x, y: 1.6, z }, 0, c.paintSize)));
    /** The wrong ones at each place. Nobody sees all four without resting at both walls on the way. */
    const lies: number[][] = [];
    const layOut = (): void => {
      const wrong = shuffled(riddleRng, choice.items.flatMap((_, i) => (i === choice.answer ? [] : [i])));
      lies.splice(0, lies.length, wrong.slice(0, 2), wrong.slice(2), [wrong[0]!, wrong[2]!]);
      GLOWS.forEach(({ x }, at) => lies[at]!.forEach((lie, side) => (paint[at]![lie]!.position.x = x + (side - 0.5) * c.paintSize * 1.3)));
    };
    const showPaint = (): void => paint.forEach((copies, at) => copies.forEach((copy, i) => copy.setEnabled(sensor.dark && lies[at]!.includes(i))));

    const shapes = HOMES.map((home) => {
      const mesh = buildFigure(scope, "shape", "#1a1714", { eyes: "#d8d2a0" });
      const stalker = new Stalker(ctx, bounds, mesh, { ...c, ignores: doors.map((door) => door.box) });
      stalker.place(home.x, home.z);
      return { stalker, home };
    });

    const sensor = new MotionSensor(ctx);
    const state = {
      bounds,
      height: HEIGHT,
      cardSpots,
      gates: doors.map((door) => door.box),
      doors,
      choice,
      paint,
      clue: "The dark only tells lies, a few at a time.",
      get hints() {
        return ["Stand still by a wall until it's dark. Then look at that wall.", "Whatever glows in the dark is wrong. Cross it off.", `It's the card under the ${nameOf(choice.item)}.`];
      },
      cardPlaced(spot: Vec3) {
        choice.place(spot);
        layOut();
        showPaint();
      },
      get decoys() {
        return choice.decoys;
      },
      onDecoy: (decoy: Decoy) => choice.take(decoy),
      alsoGlow: choice.cards,
      shapes,
      /** True while the lights are off. */
      get dark() {
        return sensor.dark;
      },
      update(dt: number) {
        choice.update(dt);
        sensor.update(dt);
        showPaint();
        shutters.listen(sensor);
        shutters.slide(dt);

        if (!ctx.canBeHit()) return;
        // They only walk in the dark, but walking into one hurts either way.
        for (const { stalker } of shapes) {
          if (sensor.dark) stalker.chase(dt);
          stalker.warn();
          if (stalker.touching() && ctx.hit()) return;
        }
      },
      onHit() {
        sensor.reset();
        for (const { stalker, home } of shapes) stalker.place(home.x, home.z);
      },
    };
    return state;
  },
};

export default motionLights;
