import { balloon, chandelier, garland } from "./decor";
import { CONFIG } from "../config";
import type { Box, Vec3 } from "../core/physics";
import { makeRng, pick } from "../core/rng";
import { TextPanel } from "../core/text-panel";
import { Copycat } from "../entities/copycat";
import { buildFigure } from "../entities/figure";
import { Librarian } from "../entities/librarian";
import { Mannequins } from "../entities/mannequins";
import { MotionSensor } from "../entities/motion-sensor";
import { Shrinking } from "../entities/shrinking";
import { Shutters } from "../entities/shutters";
import { Stalker } from "../entities/stalker";
import copycatRule from "../rules/copycat.rule";
import mannequinRule from "../rules/mannequins.rule";
import { CardChoice, shuffled } from "../puzzles/card-choice";
import type { Picture } from "../puzzles/art";
import { Padlock } from "../puzzles/padlock";
import { Breather, Trail } from "../puzzles/trail";
import { Finale } from "./finale";
import { nameOf } from "../puzzles/things";
import { OBJECT_NAMES, OBJECTS } from "../puzzles/riddles";
import { buildShell } from "./kit";
import { shape, type Shape } from "./shapes";
import type { Decoy, FloorDef } from "./types";

const HEIGHT = 3.6;

/** Pieces of the other floors, thrown together: minX, maxX, minZ, maxZ, height, color. */
const WRECKAGE = [
  // Two torn hallway walls. The ways through are never in line, so nobody runs straight there and back.
  [-15, -12.5, 12.4, 12.8, HEIGHT, "#d8c39a"], [-9.5, 9, 12.4, 12.8, HEIGHT, "#d8c39a"], [12, 15, 12.4, 12.8, HEIGHT, "#d8c39a"],
  [-15, -2, 26, 26.4, HEIGHT, "#a89878"], [1, 11.5, 26, 26.4, HEIGHT, "#a89878"], [14.5, 15, 26, 26.4, HEIGHT, "#a89878"],
  // Shelves from the staff rooms, and from a library nobody dares to return books to.
  [-6, -5, 5, 10, 2.3, "#878787"], [5, 6, 4.5, 9.5, 2.3, "#6b4a30"], [-10.5, -9.5, 17, 23, 2.3, "#6b4a30"], [-5.5, -4.5, 29, 35, 2.3, "#878787"],
  // Cubicles from Small Talk.
  [-2, 2.5, 8, 8.15, 1.8, "#5f8a83"], [2.5, 2.65, 5, 8.15, 1.8, "#5f8a83"], [3, 8, 17, 17.15, 1.8, "#5f8a83"], [3, 3.15, 17, 21, 1.8, "#5f8a83"],
  // Office desks.
  [-3, -1, 15.5, 16.5, 0.85, "#7a5236"], [9.5, 11.5, 21, 22, 0.85, "#7a5236"], [-10, -8, 36, 37, 0.85, "#7a5236"], [9, 11, 7.5, 8.5, 0.85, "#7a5236"],
  // Walls of two carnival stalls, and one lost table.
  [-6, 0, 21, 21.6, 2.2, "#8a4b2a"], [6.5, 9.5, 31, 32, 0.95, "#8a6a48"], [1, 5, 35, 35.6, 2.2, "#8a4b2a"],
] as const;

/** What each piece used to be. Anything else is a wall. */
const LEFT_FROM: Partial<Record<string, Shape>> = {
  "#878787": "goods", "#6b4a30": "books", "#5f8a83": "partition", "#7a5236": "desk", "#8a4b2a": "partition", "#8a6a48": "table",
};

/** One card lies in each third of the building, so all three trips are different. */
const CARD_AREAS = [
  [[-13.8, 4], [13.8, 4], [-13.5, 10.5]],
  [[-13.5, 16], [13.5, 18.5], [-13.5, 24], [6, 23.8]],
  [[-13.5, 31], [-12, 38.5], [13, 38.5], [1, 38.7]],
] as const;

/** The ways through the walls. They shut while the lights are listening. */
const GAPS = [
  { x: -11, z: 12.6, halfWidth: 1.5 }, { x: 10.5, z: 12.6, halfWidth: 1.5 },
  { x: -0.5, z: 26.2, halfWidth: 1.5 }, { x: 13, z: 26.2, halfWidth: 1.5 },
] as const;

/** Where the shapes may wait for the dark. */
const CORNERS = [[-13.5, 13.9], [13.5, 24.5], [13.5, 28], [-13.5, 28], [-8, 3], [8, 3]] as const;

/** Coffee, for whenever people are shrinking. All of it stands clear of the wreckage. */
const CUPS = [
  [-11, 6], [3.5, 3], [11, 10], [-3.5, 14.2], [6, 14.5], [-12.5, 20], [12.5, 21], [0.5, 24], [-9, 28], [3.5, 28.5], [12, 34], [-8.5, 33], [3, 37.5],
] as const;

/** Rules that make each other worse. Each visit gets some of these, never the same one twice. */
const PAIRS = [
  ["copy", "quiet"],
  ["staff", "shrinking"],
  ["staff", "copy"],
  ["copy", "lights"],
] as const;

/** Rules that go with a locked building. Never the mannequins, who leave nobody time to carry things. */
const LOCKED = ["quiet", "shrinking", "copy", "lights"] as const;
type RuleName = (typeof PAIRS)[number][number] | "locked";

/** Things that might open the padlock, on the desks and the lost table. None of them is ever on a stand. */
const TOOLS: readonly Picture[] = ["key", "scissors", "hammer", "needle", "candle"];
const TABLES = [[-2, 16, 0.85], [10.5, 21.5, 0.85], [-9, 36.5, 0.85], [10, 8, 0.85], [8, 31.5, 0.95]] as const;
/** In the middle of the building. */
const PADLOCK = { x: 0.8, z: 19 } as const;

interface Rule {
  line: string;
  start(): void;
  update(dt: number): void;
  stop(): void;
  onHit(): void;
}

const floor13: FloorDef = {
  id: "floor-13",
  number: 13,
  name: "Floor 13",
  riddle: "You've met most of them. The rest were waiting here.",
  accent: "#ff7a3c",
  /** Low, and in no hurry at all. */
  air: { beat: 1.2, beats: 10, voice: "buzz", notes: [[0, -14, 6], [5, -13, 6], [2, -2, 3], [7, 1, 3]] },
  allows: [],
  final: true,
  fakeCosts: CONFIG.keycard.finalCosts,
  build(ctx) {
    const { scope, player, rng, riddleRng, sound } = ctx;
    const c = CONFIG.finale;
    const bounds = { minX: -15, maxX: 15, maxZ: 40 };
    buildShell(scope, bounds, HEIGHT, { floor: "#5d4a44", wall: "#8f7a5c", ceiling: "#6f6257", accent: "#ff7a3c", ground: "carpet" });
    // A little of everywhere they have been.
    garland(scope, [-9, 5], [9, 5], 3.5, ["#ff7a3c", "#6f6257", "#f7efd8"], 40);
    for (const [x, z] of [[-7, 19], [7, 33]] as const) chandelier(scope, { x, z }, HEIGHT, "#8a6a3c", "#ffb070");
    for (const [x, z, color] of [[-14.2, 2, "#ff7a3c"], [14.2, 22, "#8a5a9a"], [-14, 39.2, "#d9b05a"]] as const) balloon(scope, { x, z }, HEIGHT, color);
    for (const [minX, maxX, minZ, maxZ, maxY, color] of WRECKAGE) {
      const box: Box = { minX, maxX, minY: 0, maxY, minZ, maxZ };
      const kind = LEFT_FROM[color];
      if (kind) shape(scope, kind, box, color === "#878787" ? "#8a6a4c" : color);
      else scope.box("wreck", box, color, { paint: { pattern: "wallpaper", accent: color === "#d8c39a" ? "#8c3f4f" : "#e5c44c", height: HEIGHT } });
    }

    // Flat leftovers: hotel carpet, chess squares, wet floor tiles and library books.
    const flat = (minX: number, maxX: number, minZ: number, maxZ: number, color: string, top = 0.012): void =>
      void scope.box("scrap", { minX, maxX, minY: 0, maxY: top, minZ, maxZ }, color, { solid: false });
    for (let i = 0; i < 16; i++) {
      const [col, row] = [i % 4, Math.floor(i / 4)];
      flat(8 + col * 1.5, 9.4 + col * 1.5, 33.4 + row * 1.5, 34.8 + row * 1.5, (col + row) % 2 ? "#2f2530" : "#e9d9a8");
    }
    flat(-1.2, 1.2, 2, 7.6, "#7a3b3f");
    flat(-13.8, -11.4, 17.5, 23, "#4d7fa8", 0.01);
    for (const [x, z, color] of [[-3, 11.4, "#b0413a"], [4.2, 11, "#2f6f73"], [-7.6, 19, "#c99a3f"], [-3.2, 31, "#b0413a"], [-6.8, 33, "#2f6f73"]] as const) {
      flat(x - 0.17, x + 0.17, z - 0.12, z + 0.12, color, 0.07);
    }
    // Two figures from the chess club, still standing.
    for (const [x, z] of [[8.7, 38], [6.4, 29]] as const) {
      scope.box("pawn-base", { minX: x - 0.5, maxX: x + 0.5, minY: 0, maxY: 0.3, minZ: z - 0.5, maxZ: z + 0.5 }, "#e9d9a8");
      scope.box("pawn", { minX: x - 0.25, maxX: x + 0.25, minY: 0.3, maxY: 1.7, minZ: z - 0.25, maxZ: z + 0.25 }, "#e9d9a8");
    }
    const signs = [
      { at: { x: -14.98, y: 1.8, z: 20 }, facing: -Math.PI / 2, text: "ALMOST THERE" },
      { at: { x: 0, y: 1.8, z: 12.38 }, facing: 0, text: "Everything is\nperfectly normal." },
      { at: { x: 6, y: 1.8, z: 25.98 }, facing: 0, text: "LOST\none exit" },
    ];
    signs.forEach(({ at, facing, text }, i) => {
      new TextPanel(scope, `sign-${i}`, { width: 1.6, height: 0.8, size: 0.18, background: "#f2ead2", at, facing }).set(text, "#4a2a2a");
    });

    const groups = CARD_AREAS.map((area) =>
      area.map(([x, z]): Vec3 => {
        shape(scope, "stand", { minX: x - 0.25, maxX: x + 0.25, minY: 0, maxY: 1.1, minZ: z - 0.25, maxZ: z + 0.25 }, "#8a5a3c");
        return { x, y: 1.35, z };
      }),
    );
    const cardSpots = groups.flat();
    // No picture twice, so each riddle fits one stand in the whole building.
    const pictures = shuffled(riddleRng, OBJECT_NAMES.filter((name) => !TOOLS.includes(name)));
    const choices = groups.map((spots) => new CardChoice(scope, "#ff7a3c", spots, pictures.splice(0, spots.length), (picture) => ({ picture })));
    const riddles = choices.map(({ items }) => items.map((picture) => pick(riddleRng, OBJECTS[picture]!)));

    shape(scope, "stand", { minX: PADLOCK.x - 0.3, maxX: PADLOCK.x + 0.3, minY: 0, maxY: 1, minZ: PADLOCK.z - 0.3, maxZ: PADLOCK.z + 0.3 }, "#8a5a3c");
    const tools = shuffled(riddleRng, TOOLS).map((picture, i) => {
      const [x, z, top] = TABLES[i]!;
      return { picture, home: { x, y: top + 0.25, z } };
    });
    const finale = new Finale(ctx, groups, choices, riddles);
    const padlock = new Padlock(ctx, riddleRng, "#ff7a3c", { ...PADLOCK, y: 1.2 }, tools, cardSpots, () => announce());

    /** What to do while everything is locked. */
    const locked = new Trail([{
      clue: padlock.clue, where: "The padlock in the middle of the building. Five things lie on the tables. Bring it the one its riddle is about.",
      calm: CONFIG.breather.reach, near: [padlock.usable.spot],
      get usables() { return padlock.usables; }, get step() { return padlock.step; },
      hints: ["The padlock wants a tool. They lie on the desks and tables.", "Its riddle is about one of the five.", `It wants the ${nameOf(padlock.wish)}.`],
    }]);
    const breather = new Breather(ctx, finale.trail, () => finale.news, "That's enough standing around, says the building.", c.breath);
    const pause = new Breather(ctx, locked, "", "That's enough staring at a padlock, says the building.", c.breath);
    /** Nobody hunts anyone right now. */
    let resting = false;

    const shutters = new Shutters(ctx, GAPS, HEIGHT);
    shutters.openAll();
    const crowd = new Mannequins(ctx, bounds, c.mannequins, { height: HEIGHT, cards: cardSpots, tireless: true });
    const copy = new Copycat(ctx, "#c2477f");
    const sensor = new MotionSensor(ctx);
    const librarian = new Librarian(ctx, bounds, CORNERS.map(([x, z]) => ({ x, z })));
    const shrinking = new Shrinking(ctx, CUPS);
    const shapes = Array.from({ length: c.shapes }, () => new Stalker(ctx, bounds, buildFigure(scope, "shape", "#1a1714", { eyes: "#d8d2a0" }), CONFIG.motionLights));
    /** Puts the shapes in the corners furthest from the player. */
    const scatter = (): void => {
      const away = [...CORNERS].sort((a, b) => Math.hypot(b[0] - player.pos.x, b[1] - player.pos.z) - Math.hypot(a[0] - player.pos.x, a[1] - player.pos.z));
      shapes.forEach((shape, i) => shape.place(away[i]![0], away[i]![1]));
    };
    const showShapes = (on: boolean): void => shapes.forEach((shape) => shape.mesh.setEnabled(on));

    const rules: Record<RuleName, Rule> = {
      locked: {
        line: "Nothing here opens without me.",
        start: () => padlock.lock(),
        update() {},
        stop: () => padlock.remove(),
        // What you carried goes back where it was. What you opened stays open.
        onHit: () => padlock.things.letGo(),
      },
      staff: {
        line: mannequinRule.line,
        start: () => crowd.appear(),
        update(dt) {
          crowd.resting = resting;
          crowd.update(dt);
        },
        stop: () => crowd.vanish(),
        onHit: () => crowd.sendHome(),
      },
      copy: {
        line: copycatRule.line,
        start() {
          copy.delay = state.now?.rules.includes(rules.lights) ? CONFIG.copycat.delay : c.copyDelay;
          copy.reset();
        },
        update(dt) {
          // It loses the trail while it waits, and starts over.
          if (resting) copy.reset();
          else copy.update(dt);
        },
        stop: () => copy.reset(),
        onHit: () => copy.reset(),
      },
      quiet: {
        line: "Shh. Somebody in here is trying to read.",
        start: () => librarian.reset(),
        update(dt) {
          librarian.resting = resting;
          librarian.update(dt);
        },
        stop: () => librarian.reset(),
        onHit: () => librarian.reset(),
      },
      shrinking: {
        line: "It's not that your problems are getting bigger.",
        start: () => shrinking.reset(),
        update(dt) {
          if (resting) shrinking.grow(dt);
          else shrinking.update(dt);
        },
        stop: () => shrinking.stop(),
        onHit: () => shrinking.reset(),
      },
      lights: {
        line: "Rest, and you'll be in the dark.",
        start() {
          sensor.start();
          scatter();
          showShapes(true);
        },
        update(dt) {
          sensor.update(dt);
          shutters.listen(sensor);
          if (resting || !ctx.canBeHit()) return;
          for (const shape of shapes) {
            if (sensor.dark) shape.chase(dt);
            shape.warn();
            if (shape.touching() && ctx.hit()) return;
          }
        },
        stop() {
          showShapes(false);
          shutters.openAll();
          ctx.setLight(1);
        },
        onHit() {
          sensor.reset();
          scatter();
        },
      },
    };
    for (const rule of Object.values(rules)) rule.stop();

    // Its own dice, so where the player stands never changes what comes next.
    const orderRng = makeRng(`rules/${rng()}`);
    const pairOf = (names: readonly RuleName[]) => ({ name: names.join("+"), rules: names.map((name) => rules[name]) });
    // One to start with, and one after every keycard but the last. The way home brings nothing new. One of them is locked.
    const pairs = shuffled(orderRng, PAIRS).slice(0, c.pairs - 1).map(pairOf);
    pairs.splice(Math.floor(orderRng() * c.pairs), 0, pairOf(["locked", pick(orderRng, LOCKED)]));
    // Nobody meets the mannequins before they have looked around.
    pairs.unshift(...pairs.splice(pairs.findIndex((pair) => !pair.rules.includes(rules.staff)), 1));

    const state = {
      bounds,
      height: HEIGHT,
      cardSpots,
      cardGroups: groups,
      doors: shutters.all,
      choices,
      finale,
      get trail() {
        return padlock.shut ? locked : finale.trail;
      },
      get clue() {
        return ctx.hasCard() ? undefined : state.trail.clue;
      },
      get hints() {
        return state.trail.hints;
      },
      get notebook() {
        return finale.trail.notebook;
      },
      cardPlaced(spot: Vec3) {
        const area = groups.findIndex((spots) => spots.includes(spot));
        choices[area]!.place(spot);
        finale.taken(area, false);
      },
      cardMoved(spot: Vec3, gone: boolean) {
        finale.taken(groups.findIndex((spots) => spots.includes(spot)), gone);
      },
      get decoys() {
        return choices.flatMap((choice) => choice.decoys);
      },
      onDecoy: (decoy: Decoy) => choices[0]!.take(decoy),
      alsoGlow: choices.flatMap((choice) => choice.cards),
      crowd,
      copy,
      sensor,
      shapes,
      librarian,
      shrinking,
      /** The ones this visit gets, in order. */
      pairs,
      /** The most keycards held at once. Losing one doesn't bring an old pair back. */
      stage: 0,
      /** What is going on now. Nothing, in the moments between two pairs. */
      now: undefined as (typeof pairs)[number] | undefined,
      /** Seconds until the next pair begins. */
      wait: 0,
      padlock,
      get usables() {
        return state.trail.usables;
      },
      nextStep: () => (ctx.hasCard() ? null : state.trail.step),
      get carrying() {
        return padlock.things.carrying;
      },
      outOfReach(spot?: Vec3) {
        // Between two pairs, everything waits. Or a quick grab would skip the pair that is about to begin.
        if (!state.now && state.wait > 0) return "Not yet";
        return padlock.shut || finale.shut(spot) ? "Locked" : shrinking.outOfReach();
      },
      update(dt: number) {
        for (const choice of choices) choice.update(dt);
        finale.update(dt);
        resting = !ctx.hasCard() && (padlock.shut ? pause : breather).update(dt);
        if (!state.now) {
          state.wait -= dt;
          if (state.wait > 0) ctx.alert(0.55 + 0.45 * Math.cos(state.wait * Math.PI * 2));
          else {
            state.now = pairs[state.stage]!;
            for (const rule of state.now.rules) rule.start();
            announce();
          }
        }
        for (const rule of state.now?.rules ?? []) rule.update(dt);
        // Whoever was small when it ended still has some growing to do.
        if (!state.now?.rules.includes(rules.shrinking)) shrinking.grow(dt);
        shutters.slide(dt);
      },
      onCard(found: number) {
        if (found <= state.stage) return;
        state.stage = found;
        // Whatever is going on now goes on until the elevator.
        if (found >= pairs.length) return;
        for (const rule of state.now?.rules ?? []) rule.stop();
        state.now = undefined;
        state.wait = c.warning;
        sound.warning();
        announce();
      },
      onHit() {
        breather.again();
        pause.again();
        for (const rule of state.now?.rules ?? []) rule.onHit();
      },
    };
    const announce = (): void => {
      // The padlock's line is only true while it is shut.
      const opened = !!state.now && !padlock.shut;
      ctx.hint(pairs[Math.min(state.stage, pairs.length - 1)]!.rules.filter((rule) => !(opened && rule === rules.locked)).map((rule) => rule.line).join("\n"));
    };
    return state;
  },
};

export default floor13;
