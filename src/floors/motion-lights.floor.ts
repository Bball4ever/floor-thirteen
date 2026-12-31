import { camera } from "./decor";
import { CONFIG } from "../config";
import { Motions } from "../core/motions";
import type { Paint } from "../core/paint";
import type { Vec3 } from "../core/physics";
import { pick } from "../core/rng";
import { TextPanel } from "../core/text-panel";
import { buildFigure } from "../entities/figure";
import { MotionSensor } from "../entities/motion-sensor";
import { Shutters } from "../entities/shutters";
import { Stalker } from "../entities/stalker";
import { CardChoice, shuffled } from "../puzzles/card-choice";
import { Bulbs, describeRow, drawRow, pickRows } from "../puzzles/bulbs";
import { follow, PickOne, Trail } from "../puzzles/trail";
import { WALL_RIDDLES } from "../puzzles/wall-riddles";
import { beside, hang, hiddenNote, onFar, onLeft, onNear, onRight, type Kind } from "./fixtures";
import { buildShell, hangPosters } from "./kit";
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

/** Straight ahead as the doors open, and on the back of the second wall. Under the warm lamps, the lights never go out and nothing comes. */
const BOOTHS = [onFar(0.25, 8.35, 1.5), onNear(5.6, 16.15, 1.5)] as const;
/** What the guard left on the walls of the middle room. */
const BELONGINGS = [onLeft(-10, 10), onLeft(-10, 14.4), onRight(10, 10.2), onRight(10, 14.6), onFar(-3, 15.85)];
const KEPT: readonly Kind[] = ["clock", "mirror", "telephone", "map", "calendar", "fish", "barometer"];
/** Out of reach, just under the ceiling. */
const EYES = [
  [-9.93, 2.6, 4], [9.93, 2.5, 3], [-2, 2.65, 8.32], [2, 2.5, 8.32], [-9.93, 2.6, 13.5], [9.93, 2.6, 14], [-2.5, 2.6, 15.82], [5, 2.5, 15.82],
  [-9.93, 2.5, 18], [9.93, 2.6, 21], [-7, 2.6, 25.93], [-1.5, 2.5, 25.93], [5, 2.6, 25.93],
] as const;

const HOMES = [
  // Clear of everything on the walls.
  { x: 7, z: 14.8 },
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
  keepsake: { picture: "candle" },
  /** The hum of something waiting to be switched on. */
  air: { beat: 1, beats: 8, voice: "buzz", notes: [[0, -12, 5], [4, -12.3, 5]] },
  allows: ["mannequins", "copycat"],
  stage: 3,
  fakeCosts: CONFIG.keycard.strictCosts,
  timeBonus: CONFIG.motionLights.timeBonus,
  stackedBonus: CONFIG.motionLights.stackedBonus,
  build(ctx) {
    const { scope, riddleRng, sound } = ctx;
    const c = CONFIG.motionLights;
    const bounds = { minX: -10, maxX: 10, maxZ: 26 };
    buildShell(scope, bounds, HEIGHT, { floor: "#6d675d", wall: "#a89878", ceiling: "#8e8674", accent: "#e5c44c", ground: "carpet" });
    hangPosters(scope, bounds, "#e5c44c", [
      { wall: "left", along: 3.4, text: "Lights out at nine.\nAnd at ten.\nAnd now." },
      { wall: "right", along: 22, text: "Do not feed\nthe dark." },
    ]);
    for (const at of [onFar(-1.2, 8.35, 2.72), onFar(2.45, 8.35, 2.72), onFar(-0.6, 15.85, 2.72), onNear(-3, 16.15, 2.72)]) camera(scope, at);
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
      shape(scope, "stand", { minX: x - 0.3, maxX: x + 0.3, minY: 0, maxY: 1.05, minZ: z - 0.3, maxZ: z + 0.3 }, "#8a6a48");
      return { x, y: 1.3, z };
    });

    const choice = new CardChoice(scope, "#e5c44c", cardSpots, pickRows(riddleRng, CARD_SPOTS.length), (row) => ({ text: drawRow(row) }));
    const sensor = new MotionSensor(ctx);
    /** Three things the guard knew about the right card. */
    let notes: readonly string[] = [];
    const motions = new Motions();

    // Two warm places where nobody has to hurry.
    for (const [i, booth] of BOOTHS.entries()) {
      const out = i ? 1 : -1;
      const { x, z } = booth;
      const r = c.booth;
      scope.box("booth", { minX: x - r, maxX: x + r, minY: 0, maxY: 0.015, minZ: Math.min(z, z + out * r), maxZ: Math.max(z, z + out * r) }, "#f0b45a", { solid: false, glow: 0.35 });
      new TextPanel(scope, "booth-sign", { width: 1.9, height: 0.26, size: 0.6, background: "#f7e3a8", at: beside(booth, 0, 0.78, 0.03), facing: booth.facing }).set("GUARD'S LAMP. SAFE HERE.", "#3a2a1c");
    }
    const written = BOOTHS.map((booth) => hiddenNote(scope, beside(booth, -1.75), 0.9, 0.5));

    // Something of the guard's on every wall of the middle room.
    const kinds = shuffled(riddleRng, KEPT).slice(0, BELONGINGS.length);
    const left = Math.floor(riddleRng() * kinds.length);
    const kept = kinds.map((kind, i) => hang(scope, motions, kind, BELONGINGS[i]!));
    const riddle = pick(riddleRng, WALL_RIDDLES[kinds[left]!]);
    const search = new PickOne(ctx, kept, left, () => {
      kept[left]!.open(notes[1]!);
      sound.ding();
      trail.solve(1);
    }, "The guard left nothing there but fingerprints.");

    const [first, second] = CONFIG.motionLights.bulbs.map(([columns, rows, presses], i) => new Bulbs(ctx, {
      at: BOOTHS[i]!, columns, rows, presses,
      onSolved: () => {
        written[i]!.write(notes[i * 2]!);
        trail.solve(i * 2);
      },
    })) as [Bulbs, Bulbs];

    const trail: Trail = new Trail([
      {
        where: "Straight ahead, on the glowing floor. Nothing can hurt you there. Press bulbs until all five are lit.",
        clue: "Every bulb wakes its neighbors, or puts them to sleep. Light all five.",
        get usables() { return first.usables; },
        get step() { return first.step; },
        hints: ["Pressing a bulb switches it, and the ones right beside it.", "Two presses are enough. Look for groups of three that are dark.", "Work from the left. To light a bulb, press the one after it."],
      },
      {
        where: "The next room. Stand still beside a door to open it. The riddle is something on the walls there.",
        clue: `Look here next: ${riddle}`, placed: true,
        get note() { return `The right card: ${notes[0]}`; },
        get usables() { return search.usables; },
        get step() { return search.step; },
        hints: ["It's one of the things on the walls of the next room.", "Doors here open for people who wait beside them.", `Next room. ${kept[left]!.label}.`],
      },
      {
        where: "The last room, on the back of the second wall. Stand on the glowing floor and light all six bulbs.",
        clue: "Six more bulbs, and neighbors on every side. Light them all.",
        get note() { return notes[1]; },
        get usables() { return second.usables; },
        get step() { return second.step; },
        hints: ["Bulbs above, below and beside the one you press switch, too.", "Two presses are enough. Which two would leave this pattern?", "Fix the top row by pressing below it. Then try the corners."],
      },
      {
        where: "The last room. Every card has four lamps over it. ● is on and ○ is off. Take the one your notes fit.",
        clue: "Three notes, one row of lamps. Take the card they all agree on.",
        get note() { return notes[2]; },
        get hints() { return ["Go through your notes one by one, and rule cards out.", `Start with these two: ${notes[0]} ${notes[1]}`, `The right card says ${drawRow(choice.item)}.`]; },
      },
    ]);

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
    /** Under one of the guard's lamps. */
    const sheltered = (): boolean => {
      const { x, z } = ctx.player.pos;
      return BOOTHS.some((booth, i) => Math.abs(x - booth.x) < c.booth && (i ? z - booth.z : booth.z - z) > 0 && Math.abs(z - booth.z) < c.booth);
    };
    return follow(trail, {
      bounds,
      height: HEIGHT,
      cardSpots,
      copyDelay: c.copyDelay,
      gates: doors.map((door) => door.box),
      doors,
      choice,
      bulbs: [first, second],
      booths: BOOTHS,
      get notes() {
        return notes;
      },
      cardPlaced(spot: Vec3) {
        choice.place(spot);
        notes = describeRow(riddleRng, choice.item, choice.items);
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
        motions.update(dt);
        const safe = sheltered();
        if (safe) sensor.hold(c.boothLight);
        sensor.update(dt);
        watch();
        shutters.listen(sensor);
        shutters.slide(dt);

        if (safe || !ctx.canBeHit()) return;
        // They only walk in the dark, but walking into one hurts either way.
        for (const { stalker } of shapes) {
          if (sensor.dark) stalker.chase(dt);
          stalker.warn();
          if (stalker.touching() && ctx.hit()) return;
        }
      },
      // Nobody who has the card needs the lights, and the doors need the dark.
      onCard: () => sensor.hold(0),
      onHit() {
        sensor.reset();
        for (const { stalker, home } of shapes) stalker.place(home.x, home.z);
      },
    });
  },
};

export default motionLights;
