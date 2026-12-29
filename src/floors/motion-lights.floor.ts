import { CONFIG } from "../config";
import type { Paint } from "../core/paint";
import type { Vec3 } from "../core/physics";
import { TextPanel } from "../core/text-panel";
import { buildFigure } from "../entities/figure";
import { MotionSensor } from "../entities/motion-sensor";
import { Shutters } from "../entities/shutters";
import { Stalker } from "../entities/stalker";
import { CardChoice } from "../puzzles/card-choice";
import { backwards, pickSubjects, threeLies, type Lie } from "../puzzles/lies";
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

/** Where the dark writes, two sentences at each, on the walls people have to rest beside. `lies` are which two. */
const WRITING = [
  { x: 0, z: 8.33, lies: [0, 1] }, { x: -2.75, z: 15.83, lies: [2, 0] }, { x: 0, z: 25.98, lies: [1, 2] },
] as const;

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
  keepsake: { picture: "candle", memories: ["From where stopping to think was a bright idea's end.", "From where the building only noticed me in motion.", "From where the writing came out when I stood still."] },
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

    const choice = new CardChoice(scope, "#e5c44c", cardSpots, pickSubjects(riddleRng, CARD_SPOTS.length), (picture) => ({ picture }));
    // Writing nobody can see until the lights go out.
    const { width, height, apart, size } = c.writing;
    const paint = WRITING.map(({ x, z, lies: which }) =>
      which.map((lie, side) => ({ lie, panel: new TextPanel(scope, "dark-writing", { width, height, size, at: { x: x + (side - 0.5) * apart, y: 1.6, z }, facing: 0, background: "#1d3a2b", frame: "#4f9a6a" }) })));
    /** Three sentences, all false, that only fit the real card. Nobody has all of them without resting at both walls on the way. */
    let lies: readonly Lie[] = [];
    /** Some nights it tells the truth instead, but writes it from the wrong end. */
    const honest = riddleRng() < CONFIG.motionLights.honest;
    const write = ({ text, truth }: Lie): string => (honest ? backwards(truth) : text);
    const seen: number[] = [];
    const layOut = (): void => {
      lies = threeLies(riddleRng, choice.items, choice.item)!;
      seen.length = 0;
      for (const { lie, panel } of paint.flat()) panel.set(write(lies[lie]!), "#b7ffd9");
    };
    const showPaint = (): void => {
      const { x, z } = ctx.player.pos;
      paint.forEach((panels, at) => {
        for (const { lie, panel } of panels) {
          panel.fade(sensor.dark ? 1 : 0);
          if (!sensor.dark || seen.includes(lie)) continue;
          // Looking at it from the front is enough to remember it.
          const [dx, dz] = [panel.at.x - x, WRITING[at]!.z - z];
          const away = Math.hypot(dx, dz);
          const facing = (Math.sin(ctx.player.yaw) * dx + Math.cos(ctx.player.yaw) * dz) / away;
          if (dz > 0 && away < c.writing.range && facing > c.writing.facing) seen.push(lie);
        }
      });
    };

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
      copyDelay: c.copyDelay,
      gates: doors.map((door) => door.box),
      doors,
      choice,
      paint,
      honest,
      clue: honest ? "The dark writes on the walls. It means well, but starts at the end." : "The dark writes on the walls. Every word of it is a lie.",
      get lies() {
        return lies;
      },
      get notebook() {
        return { heading: honest ? "The dark wrote this, starting at the wrong end:" : "The dark said this, so none of it is true:", lines: seen.map((lie) => write(lies[lie]!)), enough: seen.length === lies.length };
      },
      get hints() {
        return ["Stand still by a wall until it's dark. Then read that wall.", honest ? "All of it is true. Read every sentence from right to left." : "All of it is false. Turn every sentence around, then look at the cards.", `It's the card under the ${nameOf(choice.item)}.`];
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
