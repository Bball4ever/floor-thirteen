import { camera } from "./decor";
import { CONFIG } from "../config";
import { Motions } from "../core/motions";
import type { Paint } from "../core/paint";
import { sightBlocked, type Vec3 } from "../core/physics";
import { pick } from "../core/rng";
import { TextPanel } from "../core/text-panel";
import { buildFigure } from "../entities/figure";
import { MotionSensor } from "../entities/motion-sensor";
import { Shutters } from "../entities/shutters";
import { Stalker } from "../entities/stalker";
import { CardChoice, shuffled } from "../puzzles/card-choice";
import { Switches } from "../puzzles/locks";
import { follow, PickOne, Trail } from "../puzzles/trail";
import { WALL_RIDDLES } from "../puzzles/wall-riddles";
import { asTime, pickHours, writeSchedule, type Schedule } from "../puzzles/schedule";
import { beside, cluster, fixed, hang, hiddenNote, onFar, onLeft, onNear, onRight, type Kind } from "./fixtures";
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

/** Straight ahead as the doors open. It looks blank until the lights go out. */
const BOARD = onFar(0.25, 8.35, 1.75);
/** What the guard left on the walls of the middle room. */
const BELONGINGS = [onLeft(-10, 10), onLeft(-10, 14.4), onRight(10, 10.2), onRight(10, 14.6), onFar(-3, 15.85)];
const KEPT: readonly Kind[] = ["clock", "mirror", "telephone", "map", "calendar", "fish", "barometer"];
/** Four switches in the last room, on the back of the wall you came through. */
const SWITCHES = onNear(5.6, 16.15, 1.4);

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

    const choice = new CardChoice(scope, "#e5c44c", cardSpots, pickHours(riddleRng, CARD_SPOTS.length), (hour) => ({ text: asTime(hour) }));
    const sensor = new MotionSensor(ctx);
    let schedule!: Schedule;
    const motions = new Motions();

    // Chalk that only shows in the dark.
    fixed(scope, BOARD, [-1.35, 1.35, -0.6, 0.6, 0, 0.02], "#5f4630");
    const board = new TextPanel(scope, "guard-board", { width: 2.5, height: 1.05, size: 0.26, background: "#1d2a24", at: beside(BOARD, 0, 0, 0.03), facing: BOARD.facing });
    let copied = 0;

    // Something of the guard's on every wall of the middle room.
    const kinds = shuffled(riddleRng, KEPT).slice(0, BELONGINGS.length);
    const left = Math.floor(riddleRng() * kinds.length);
    const kept = kinds.map((kind, i) => hang(scope, motions, kind, BELONGINGS[i]!));
    const riddle = pick(riddleRng, WALL_RIDDLES[kinds[left]!]);
    const search = new PickOne(ctx, kept, left, () => {
      kept[left]!.open(schedule.notes[1]);
      sound.ding();
      trail.solve(1);
    }, "The guard left nothing there but fingerprints.");

    // A pair of eyes over every switch. In the dark they open, and look where the switch should be.
    let ups: boolean[];
    do ups = Array.from({ length: c.switches }, () => riddleRng() < 0.5);
    while (!ups.includes(true) || !ups.includes(false));
    const last = hiddenNote(scope, beside(SWITCHES, -1.75), 0.9, 0.62);
    const switches = new Switches(ctx, motions, ups, {
      at: SWITCHES, lever: "Pull the big lever", wrong: "Nothing. The eyes look disappointed.",
      onSolved: () => {
        last.write(schedule.notes[2]);
        // Time to think, with the lights on.
        sensor.hold(c.lastNoteLight);
        trail.solve(2);
      },
    });
    const lookouts = cluster(scope, SWITCHES, ups.flatMap((up, i) => [-0.07, 0.07].flatMap((dx) => {
      const [x, y] = [(i - ups.length / 2) * CONFIG.fixtures.switches + dx, 0.55];
      const look = y + (up ? 0.05 : -0.05);
      return [[[x - 0.06, x + 0.06, y - 0.09, y + 0.09, 0.01, 0.03], "#f2e6a0", 1], [[x - 0.035, x + 0.035, look - 0.04, look + 0.04, 0.03, 0.04], "#17120e"]] as const;
    })), "lookout");

    const trail: Trail = new Trail([
      {
        where: "The big board straight ahead. Stand still in front of it until the lights go out, then read it.",
        clue: "The guard's board looks blank. Take a break and look again.",
        look: { spot: BOARD, see: () => trail.solve(0) },
        hints: ["The board is straight ahead. The guard wrote on it in glowing chalk.", "Stand still until the lights go out, and look at the board.", "Stop in front of the board for a few seconds."],
      },
      {
        where: "The next room. Stand still beside a door to open it. The riddle is something on the walls there.",
        clue: `Look here next: ${riddle}`, placed: true,
        get note() { return schedule.notes[0]; },
        get usables() { return search.usables; },
        get step() { return search.step; },
        hints: ["It's one of the things on the walls of the next room.", "Doors here open for people who wait beside them.", `Next room. ${kept[left]!.label}.`],
      },
      {
        where: "Back of the second wall. Stand still until it's dark. Set each switch the way the eyes look, then pull the lever.",
        clue: "Four switches in the last room. Set each the way you're looked at.",
        get note() { return schedule.notes[1]; },
        get usables() { return switches.usables; },
        get step() { return switches.step; },
        hints: ["The switches are on the back of the second wall. Something watches over them.", "Stop there until it's dark. Eyes looking up mean up, down mean down.", `From the left: ${ups.map((up) => (up ? "up" : "down")).join(", ")}. Then pull the lever.`],
      },
      {
        where: "The last room. Follow your three notes in order to work out when the lights went out. Take that card.",
        clue: "Work out when the lights went out. Take that card.",
        get note() { return schedule.notes[2]; },
        get hints() { return ["In order: the guard starts, the guard falls asleep, the lights go out.", `The guard fell asleep at ${schedule.asleep}:00.`, `The lights went out at ${asTime(choice.item)}.`]; },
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
      lookouts.setEnabled(watched);
      board.set(watched ? schedule.notes[0] : " ", "#b8f0a0");
    };
    lookouts.setEnabled(false);
    /** Long enough in the dark, looking at the board. */
    const copy = (dt: number): void => {
      const { x, z } = ctx.player.pos;
      const [dx, dz] = [BOARD.x - x, BOARD.z - z];
      const away = Math.hypot(dx, dz);
      const facing = dx * Math.sin(ctx.player.yaw) + dz * Math.cos(ctx.player.yaw) > away * CONFIG.fixtures.facing;
      const seen = sensor.dark && z < BOARD.z && away < c.boardRange && facing && !sightBlocked(ctx.player.eye(), { ...BOARD, z: BOARD.z - 0.1 }, scope.world);
      copied = seen ? copied + dt : 0;
      if (copied < c.boardSeconds) return;
      sound.pickup();
      trail.solve(0);
    };
    return follow(trail, {
      bounds,
      height: HEIGHT,
      cardSpots,
      copyDelay: c.copyDelay,
      gates: doors.map((door) => door.box),
      doors,
      choice,
      lookouts: ups,
      get schedule() {
        return schedule;
      },
      cardPlaced(spot: Vec3) {
        choice.place(spot);
        schedule = writeSchedule(riddleRng, choice.item, choice.items);
        board.set(" ", "#b8f0a0");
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
        sensor.update(dt);
        watch();
        if (trail.at === 0) copy(dt);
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
