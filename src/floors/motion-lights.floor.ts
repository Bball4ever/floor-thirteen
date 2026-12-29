import { CONFIG } from "../config";
import type { Paint } from "../core/paint";
import type { Vec3 } from "../core/physics";
import { buildFigure } from "../entities/figure";
import { MotionSensor } from "../entities/motion-sensor";
import { Shutters } from "../entities/shutters";
import { Stalker } from "../entities/stalker";
import { CardChoice } from "../puzzles/card-choice";
import { ClueHunt } from "../puzzles/clue-hunt";
import { asTime, pickHours, writeSchedule, type Schedule } from "../puzzles/schedule";
import type { Place } from "./furniture";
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

/** Where the notes may be: some in every room, along the walls. */
const HIDING: readonly Place[] = [
  { piece: "cabinet", x: -8.6, z: 0.5, turn: 2 }, { piece: "plant", x: 8.6, z: 0.7 }, { piece: "bin", x: 9.4, z: 7.6 },
  { piece: "carton", x: -9.3, z: 9.6 }, { piece: "crate", x: 9.3, z: 10, turn: 1 }, { piece: "coat", x: 3, z: 25.3 },
];
/** Out of reach, just under the ceiling. */
const EYES = [
  [-9.93, 2.6, 4], [9.93, 2.5, 3], [-2, 2.65, 8.32], [2, 2.5, 8.32], [-9.93, 2.6, 13.5], [9.93, 2.6, 14], [-2.5, 2.6, 15.82], [5, 2.5, 15.82],
  [-9.93, 2.5, 18], [9.93, 2.6, 21], [-7, 2.6, 25.93], [-1.5, 2.5, 25.93], [5, 2.6, 25.93],
] as const;
const JOKES = ["The lights saw nothing. They were off.", "Empty. It was fuller in the dark.", "A spare bulb. It's afraid, too."];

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
  keepsake: { picture: "candle", memories: ["From where stopping to think was a bright idea's end.", "From where the building only noticed me in motion.", "From where a sleeping guard never saw the lights go out."] },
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

    const choice = new CardChoice(scope, "#e5c44c", cardSpots, pickHours(riddleRng, CARD_SPOTS.length), (hour) => ({ text: asTime(hour) }));
    const sensor = new MotionSensor(ctx);
    // What they say depends on which card is real, and that is settled after the furniture is in place.
    const notes: string[] = ["", "", ""];
    let schedule!: Schedule;
    const hunt = new ClueHunt(ctx, HIDING, notes, JOKES, { onFound: () => sensor.hold(hunt.done ? c.lastNoteLight : c.noteLight) });

    const shapes = HOMES.map((home) => {
      const mesh = buildFigure(scope, "shape", "#1a1714", { eyes: "#d8d2a0" });
      const stalker = new Stalker(ctx, bounds, mesh, { ...c, ignores: doors.map((door) => door.box) });
      stalker.place(home.x, home.z);
      return { stalker, home };
    });

    // Eyes high up on the walls. They only watch, only in the dark, and never from the same places twice.
    const eyes = EYES.map(([x, y, z]) => [-0.11, 0.11].map((dx) => {
      const side = Math.abs(x) > 9;
      const at = side ? { x, z: z + dx } : { x: x + dx, z };
      const mesh = scope.box("eyes", { minX: at.x - 0.045, maxX: at.x + 0.045, minY: y - 0.035, maxY: y + 0.035, minZ: at.z - 0.045, maxZ: at.z + 0.045 }, "#f2e6a0", { solid: false, glow: 1 });
      mesh.setEnabled(false);
      return mesh;
    }));
    let watched = false;
    const watch = (): void => {
      if (sensor.dark === watched) return;
      watched = sensor.dark;
      for (const pair of eyes) {
        const open = watched && ctx.rng() < 0.5;
        for (const mesh of pair) mesh.setEnabled(open);
      }
    };
    const state = {
      bounds,
      height: HEIGHT,
      cardSpots,
      copyDelay: c.copyDelay,
      gates: doors.map((door) => door.box),
      doors,
      choice,
      hunt,
      get schedule() {
        return schedule;
      },
      get clue() {
        return hunt.done ? "Work out when the lights went out. Take that card." : "Three notes know when the lights went out. Take that card.";
      },
      get notebook() {
        return hunt.notebook;
      },
      get usables() {
        return hunt.usables;
      },
      nextStep: () => hunt.step,
      get hints() {
        if (!hunt.done) return hunt.hints;
        return ["In order: the guard starts, the guard falls asleep, the lights go out.", `The guard fell asleep at ${schedule.asleep}:00.`, `The lights went out at ${asTime(choice.item)}.`];
      },
      cardPlaced(spot: Vec3) {
        choice.place(spot);
        schedule = writeSchedule(riddleRng, choice.item, choice.items);
        notes.splice(0, notes.length, ...schedule.notes);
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
        watch();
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
