import { pennant } from "./decor";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import { CONFIG } from "../config";
import { Motions } from "../core/motions";
import type { Paint } from "../core/paint";
import { NavGrid, type Field } from "../core/nav";
import { overlaps, sightBlocked, type Box, type Vec3 } from "../core/physics";
import { pick } from "../core/rng";
import { TextPanel } from "../core/text-panel";
import { Shrinking } from "../entities/shrinking";
import { CardChoice, shuffled } from "../puzzles/card-choice";
import type { Picture } from "../puzzles/art";
import { WallSafe } from "../puzzles/locks";
import { PictureSheet } from "../puzzles/pictures";
import { brief, OBJECT_NAMES, OBJECTS } from "../puzzles/riddles";
import { nameOf } from "../puzzles/things";
import { Breather, follow, PickOne, Trail } from "../puzzles/trail";
import { beside, fixed, onFar, onLeft, onRight } from "./fixtures";
import { buildShell, hangPosters } from "./kit";
import { shape } from "./shapes";
import type { Decoy, FloorDef, Usable } from "./types";

const HEIGHT = 3.2;
/** Low gaps only a small person fits through. */
const CRAWL = 0.65;

/** Walls across the room, with a doorway at one end and a crawl gap near the middle. */
const WALLS = [
  { z: 8, door: 8.2, crawl: -1.25 },
  { z: 16, door: -8.2, crawl: 2.25 },
] as const;

const DESKS = [
  [-6, 4.5], [5, 4], [-6.5, 11.5], [-1, 12.5], [6, 12], [-3, 20], [4.5, 19],
] as const;

const CARD_SPOTS = [[-8, 22.5], [-2.5, 23], [3, 22.5], [8, 22.5], [8, 18.5]] as const;

const CUPS = [
  [2, 3], [-8.5, 6], [8.5, 6], [3, 10], [-8.5, 10], [-4, 14], [8.8, 14], [-8.5, 18.5], [0.5, 18.5], [6, 21.5], [-5.5, 21.5],
] as const;

const CHAIRS = [[-3, 5.5], [2.5, 13.5], [0.5, 21]] as const;
/** Places the chairs drift between. */
const STOPS = [
  [-8, 3], [0, 5.5], [8, 3], [-8, 13.5], [2, 10.5], [8.5, 10.5], [-8, 20], [1, 20.5], [8, 20.5],
] as const;
const CHAIR_HALF = 0.32;

/** High up, for people of full size, and not far from a cup. */
const KEY = onFar(-6.2, 7.88, 2.55);
/** Down in the baseboard of the middle room, for everybody else. */
const DOOR = onRight(10, 10.6, 0.33);
/** The second part is under one of the desks in the middle room, right where the first one turns up. */
const HIDES = [2, 3, 4] as const;
/** What stands on the desks, so that each can be told from the others by anyone of any size. */
const ON_DESKS: readonly Picture[] = ["clock", "candle", "umbrella", "comb", "egg", "bottle", "book", "shoe", "balloon", "hat", "glasses", "teddy", "scissors", "hammer"];

interface Chair {
  x: number;
  z: number;
  home: readonly [number, number];
  mesh: Mesh;
  field: Field;
  untilPlan: number;
  hunting: boolean;
  /** How long it has been coming. */
  huntedFor: number;
  goal: readonly [number, number];
}

/** What the building has to say about it, once each. */
const REMARKS = [
  { size: 0.8, line: "Have you lost weight? Or height?" },
  { size: 0.5, line: "Your desk hasn't grown. We checked." },
] as const;

const PAINTS: Record<string, { paint: Paint }> = {
  wall: { paint: { pattern: "wallpaper", accent: "#b8573a", height: HEIGHT } },
  lintel: { paint: { pattern: "wallpaper", accent: "#b8573a", height: HEIGHT } },
};

const budgetCuts: FloorDef = {
  id: "budget-cuts",
  number: 8,
  name: "Budget Cuts",
  riddle: "It's not that your problems are getting bigger.",
  accent: "#b8573a",
  keepsake: { picture: "mug" },
  /** A very small piano, missing a few keys. */
  air: { beat: 0.4, beats: 16, voice: "tick", notes: [[0, 24, 1], [1, 22, 1], [2, 24, 1], [4, 19, 1], [5, 24, 1], [8, 22, 1], [9, 20, 1], [10, 22, 1], [13, 17, 1]] },
  allows: ["mannequins", "bad-lights"],
  stage: 1,
  fakeCosts: CONFIG.keycard.strictCosts,
  timeBonus: CONFIG.budget.timeBonus + CONFIG.puzzle.think,
  build(ctx) {
    const { scope, player, rng, riddleRng, sound } = ctx;
    const c = CONFIG.budget;
    const bounds = { minX: -10, maxX: 10, maxZ: 24 };
    buildShell(scope, bounds, HEIGHT, { floor: "#6f7f86", wall: "#d6c8a6", ceiling: "#e9e2cf", accent: "#b8573a", ground: "tiles" });
    hangPosters(scope, bounds, "#b8573a", [
      { wall: "left", along: 11.6, text: "We cut costs.\nThen corners.\nThen you." },
      { wall: "right", along: 3.4, text: "Free coffee.\nIt's the last thing\nthat's free." },
      { wall: "right", along: 20.4, text: "Think big.\nIt's cheaper\nthan being big." },
    ]);
    // The company flags, one for each year.
    for (const [i, z] of [1.4, 2.6, 3.8, 5, 6.2].entries()) pennant(scope, onLeft(bounds.minX, z, 3), "#b8573a", "#f2ead2", 1.3 - i * 0.28);
    const slab = (name: string, minX: number, maxX: number, minZ: number, maxZ: number, minY: number, maxY: number, color: string) =>
      scope.box(name, { minX, maxX, minY, maxY, minZ, maxZ }, color, PAINTS[name]);

    for (const { z, door, crawl } of WALLS) {
      const cuts = [[door - 1, door + 1, HEIGHT], [crawl - 0.8, crawl + 0.8, CRAWL]].sort((a, b) => a[0]! - b[0]!);
      let from: number = bounds.minX;
      for (const [left, right, top] of cuts) {
        slab("wall", from, left!, z - 0.12, z + 0.12, 0, HEIGHT, "#c2a878");
        if (top! < HEIGHT) slab("lintel", left!, right!, z - 0.12, z + 0.12, top!, HEIGHT, "#a88c5c");
        from = right!;
      }
      slab("wall", from, bounds.maxX, z - 0.12, z + 0.12, 0, HEIGHT, "#c2a878");
    }
    // The pictures were sold. The wallpaper behind them never saw the sun.
    for (const { z, door, crawl } of WALLS) {
      for (const [x, half] of [[-8, 0.7], [-4.6, 0.5], [-1.6, 0.6], [2, 0.5], [5, 0.7], [8.2, 0.5]] as const) {
        if (Math.abs(x - door) < 1.4 + half || Math.abs(x - crawl) < 1.2 + half) continue;
        scope.detail({ minX: x - half, maxX: x + half, minY: 1.4, maxY: 2.3, minZ: z - 0.125, maxZ: z - 0.12 }, "#dccba0", 0, "s");
        scope.detail({ minX: x - 0.015, maxX: x + 0.015, minY: 2.34, maxY: 2.38, minZ: z - 0.15, maxZ: z - 0.12 }, "#4f3a2c");
      }
    }
    const desk = (x: number, z: number, top: number): void => {
      slab("desk", x - 1, x + 1, z - 0.45, z + 0.45, top - 0.08, top, "#7a5236");
      // Legs only, so a small person can walk underneath.
      for (const dx of [-0.92, 0.92]) slab("leg", x + dx - 0.06, x + dx + 0.06, z - 0.4, z + 0.4, 0, top - 0.08, "#4f3a2c");
    };
    for (const [x, z] of DESKS) desk(x, z, 0.85);
    const cardSpots = CARD_SPOTS.map(([x, z]) => {
      shape(scope, "stand", { minX: x - 0.2, maxX: x + 0.2, minY: 0, maxY: 1.1, minZ: z - 0.2, maxZ: z + 0.2 }, "#8d8f8a");
      return { x, y: 1.35, z };
    });

    const shrinking = new Shrinking(ctx, CUPS);

    // A picture over every card, and none of them stands on a desk.
    const onDesks = shuffled(riddleRng, ON_DESKS).slice(0, DESKS.length);
    const overCards = shuffled(riddleRng, OBJECT_NAMES.filter((picture) => !onDesks.includes(picture) && brief(OBJECTS[picture]!).length)).slice(0, cardSpots.length);
    const choice = new CardChoice(scope, "#b8573a", cardSpots, overCards, (picture) => ({ picture }));
    /** Under the right desk: what hangs over the right card. */
    let memo = "";
    const { width, height, y, size: letters } = c.print;
    const motions = new Motions();

    // The key, on a hook only tall people reach.
    fixed(scope, KEY, [-0.32, 0.32, -0.3, 0.3, 0, 0.02], "#5f3d26");
    const keyMesh = new PictureSheet(scope, [{ picture: "key" }], "", null).flat(0, beside(KEY, 0, 0, 0.06), KEY.facing, 0.5);
    new TextPanel(scope, "key-sign", { width: 0.9, height: 0.2, size: 0.6, background: "#d9b05a", at: beside(KEY, 0, -0.44, 0.02), facing: KEY.facing }).set("MANAGERS ONLY", "#3a2a1c");
    let hasKey = false;
    const small = (): boolean => player.size < c.stepSize;
    const key: Usable = {
      spot: beside(KEY, 0, 0, 0.08),
      get label() { return player.size < c.cardSize ? "Too high up" : "Take the key"; },
      use() {
        if (player.size < c.cardSize) return sound.thud();
        if (trail.at > 0) return;
        hasKey = true;
        keyMesh.setEnabled(false);
        sound.pickup();
        trail.solve(0);
      },
    };

    // A door for whoever is left by the time they get there.
    const hatch = new WallSafe(ctx, motions, DOOR, {
      label: "the tiny door", color: "#8a5a3c", key: () => hasKey,
      onOpen: () => {
        hasKey = false;
        hatch.write(riddle);
        print.forEach((panel) => panel.set(memo, "#3a2a1c"));
        trail.solve(1);
      },
    });
    const tinyDoor: Usable = {
      spot: hatch.usable.spot,
      get label() { return hasKey && !small() ? "You're too big for this door" : hatch.usable.label; },
      use: () => (hasKey && !small() ? sound.thud() : hatch.usable.use()),
    };

    // Something different on every desk, high enough to see from down there.
    const things = new PictureSheet(scope, onDesks.map((picture) => ({ picture })), "#b8573a");
    DESKS.forEach(([x, z], i) => things.cube(i, { x, y: 1.25, z }, 0.6));
    const hiding = pick(riddleRng, HIDES);
    const [px, pz] = DESKS[hiding]!;
    const riddle = pick(riddleRng, brief(OBJECTS[onDesks[hiding]!]!));
    // One on each side of the middle, so it can be read from the front and the back.
    const print = [-1, 1].map((side) =>
      new TextPanel(scope, `print-${side}`, { width, height, size: letters, background: "#f7efd8", frame: "#b8573a", at: { x: px, y, z: pz + side * 0.02 }, facing: side < 0 ? 0 : Math.PI }));
    const search = new PickOne(ctx, DESKS.map(([x, z], i) => ({ spot: { x, y, z }, label: `Look under the ${nameOf(onDesks[i]!)}` })), hiding, () => trail.solve(2), "Nothing under there but old gum.");
    // Every desk says the same to big people, from the front and from the back.
    const tooBig = DESKS.flatMap(([x, z]) => [-1, 1].map((side): Usable => ({ spot: { x, y: 0.7, z: z + side * 0.5 }, label: "Too low to look under", use: () => sound.thud() })));

    const trail: Trail = new Trail([
      {
        where: "The first wall ahead, left side. The key hangs up high, by the MANAGERS ONLY sign. Grab it before you shrink.",
        clue: "A key hangs up high, for important people. Are you still important?",
        needs: { size: 1 }, usables: [key], step: key, calm: CONFIG.breather.reach,
        hints: ["It's on the first wall, to the left, near the ceiling.", "You're shrinking. Small people can't reach it. Coffee helps.", "Stand under the sign that says MANAGERS ONLY, at full size."],
      },
      {
        where: "Middle room, right wall. Find the tiny door by the floor, and open it while you're small.",
        clue: "It's a tiny key, for a tiny door, down where nobody important looks.",
        note: "A tiny key, for a door in the baseboard.",
        needs: { size: c.smallest }, usables: [tinyDoor], step: tinyDoor, calm: CONFIG.breather.reach,
        hints: ["The door is in the middle room, down by the floor.", "It's in the right wall. You have to be small to use it.", "Middle room, right wall, by the floor. Let yourself shrink first."],
      },
      {
        where: "Something standing on a desk is talking. Find it, get small, and walk under its desk to look.",
        clue: `Look under me: ${riddle}`, placed: true, needs: { size: c.smallest }, calm: CONFIG.breather.reach,
        note: "Behind the tiny door: a memo about something on a desk.",
        get usables() { return search.usables; },
        get step() { return search.step; },
        hints: ["Every desk has something standing on it. The riddle is one of them.", "Find that desk, and walk under it while you're small.", `Look under the desk with the ${nameOf(onDesks[hiding]!)}.`],
      },
      {
        where: "Get big again with coffee. A picture hangs over every card in the last room. Take the one the memo is about.",
        get clue() { return `\u201c${memo}\u201d Take my card.`; },
        get note() { return `Under the desk: \u201c${memo}\u201d`; },
        get hints() { return ["The memo describes one of the pictures in the last room.", "What could say that about itself? Look at all five.", `Take the card under the ${nameOf(choice.item)}.`]; },
      },
    ]);

    const breather = new Breather(ctx, trail, "The chairs stop rolling. Coffee break.", "The chairs are done waiting.");
    let resting = false;
    const nav = new NavGrid(bounds, scope.world.solids, CHAIR_HALF, (x, z) => Math.hypot(x, z) >= c.doorRadius);
    const chairs: Chair[] = CHAIRS.map((home) => {
      const mesh = scope.box("chair", { minX: -0.3, maxX: 0.3, minY: 0.46, maxY: 0.56, minZ: -0.3, maxZ: 0.3 }, "#2f3a44", { solid: false, moves: true });
      for (const [w, minY, maxY, dz, d] of [[0.05, -0.4, -0.05, 0, 0.05], [0.28, 0.1, 0.65, -0.27, 0.04], [0.3, -0.48, -0.42, 0, 0.3]] as const) {
        const part = scope.box("chair", { minX: -w, maxX: w, minY, maxY, minZ: dz - d, maxZ: dz + d }, "#2f3a44", { solid: false, moves: true });
        part.parent = mesh;
      }
      return { x: home[0], z: home[1], home, mesh, field: nav.fieldTo(home[0], home[1]), untilPlan: 0, hunting: false, huntedFor: 0, goal: home };
    });

    const bodyAt = (x: number, z: number): Box => ({ minX: x - CHAIR_HALF, maxX: x + CHAIR_HALF, minY: 0.05, maxY: 1, minZ: z - CHAIR_HALF, maxZ: z + CHAIR_HALF });

    const roll = (chair: Chair, dt: number): void => {
      const { pos } = player;
      const away = Math.hypot(pos.x - chair.x, pos.z - chair.z);
      const small = player.size < c.stepSize;
      const eye = { x: chair.x, y: 0.5, z: chair.z };
      chair.untilPlan -= dt;
      if (chair.untilPlan <= 0) {
        chair.untilPlan = c.replanSeconds;
        chair.hunting =
          !resting && small && away < c.chairSees && Math.hypot(pos.x, pos.z) > c.doorRadius && ctx.canBeHit() &&
          !sightBlocked(eye, { x: pos.x, y: pos.y + player.height * 0.7, z: pos.z }, scope.world);
        if (chair.hunting) nav.fieldTo(pos.x, pos.z, chair.field);
        else {
          if (Math.hypot(chair.goal[0] - chair.x, chair.goal[1] - chair.z) < 0.6) chair.goal = STOPS[Math.floor(rng() * STOPS.length)]!;
          nav.fieldTo(chair.goal[0], chair.goal[1], chair.field);
        }
      }
      chair.huntedFor = chair.hunting ? chair.huntedFor + dt : 0;
      const to = nav.next(chair.field, chair.x, chair.z) ?? (chair.hunting ? pos : null);
      if (to) {
        const distance = Math.hypot(to.x - chair.x, to.z - chair.z);
        const step = Math.min(distance, (chair.hunting ? c.chairSpeed : c.chairWanders) * dt) / (distance || 1);
        const [x, z] = [chair.x + (to.x - chair.x) * step, chair.z + (to.z - chair.z) * step];
        // Someone hiding under a desk is out of reach, so it waits beside it.
        if (distance > 0.01 && nav.free[nav.cell(x, z)]) {
          chair.mesh.rotation.y = Math.atan2(to.x - chair.x, to.z - chair.z);
          [chair.x, chair.z] = [x, z];
        }
      }
      chair.mesh.position.set(chair.x, 0.51, chair.z);
      if (small && away < c.earshot) ctx.warn((1 - away / c.earshot) * (chair.hunting ? 1 : 0.5), Math.sin(Math.atan2(chair.x - pos.x, chair.z - pos.z) - player.yaw));
      if (!resting && small && chair.huntedFor >= c.fairWarning && overlaps(player.box(), bodyAt(chair.x, chair.z))) ctx.hit();
    };

    let said = 0;
    const instance = follow(trail, {
      bounds,
      height: HEIGHT,
      cardSpots,
      chairs,
      choice,
      print,
      get carrying() {
        return hasKey ? ("key" as const) : null;
      },
      cardPlaced(spot: Vec3) {
        choice.place(spot);
        memo = pick(riddleRng, brief(OBJECTS[choice.item]!));
        for (const panel of print) panel.fade(0);
      },
      get decoys() {
        return choice.decoys;
      },
      onDecoy: (decoy: Decoy) => choice.take(decoy),
      alsoGlow: choice.cards,
      cups: shrinking.cups,
      outOfReach: () => shrinking.outOfReach(),
      update(dt: number) {
        choice.update(dt);
        motions.update(dt);
        shrinking.update(dt);
        const next = REMARKS[said];
        if (next && player.size < next.size) {
          said++;
          ctx.say(next.line);
        }
        // Too small for big people to make out.
        const clear = Math.max(0, Math.min(1, (c.print.hidden - player.size) / (c.print.hidden - c.print.clear)));
        for (const panel of print) panel.fade(trail.at > 2 ? clear : 0);
        resting = breather.update(dt);
        for (const chair of chairs) roll(chair, dt);
      },
      onHit() {
        breather.again();
        shrinking.reset();
        for (const chair of chairs) Object.assign(chair, { x: chair.home[0], z: chair.home[1], hunting: false, huntedFor: 0, untilPlan: 0 });
      },
    });
    // Anyone who bends down too early hears why it does nothing.
    return Object.defineProperty(instance, "usables", { get: () => (trail.at === 2 && player.size > c.print.clear ? tooBig : trail.usables) });
  },
};

export default budgetCuts;
