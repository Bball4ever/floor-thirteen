import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import { CONFIG } from "../config";
import type { Box, Vec3 } from "../core/physics";
import { Mannequins } from "../entities/mannequins";
import type { Picture } from "../puzzles/art";
import { pipeBoard, PIPE_RULES, shirtBoard, SHIRT_RULES, type Board } from "../puzzles/boards";
import { Bulbs } from "../puzzles/bulbs";
import { shuffled } from "../puzzles/card-choice";
import { GlassCase } from "../puzzles/case";
import { makeRopes } from "../puzzles/paths";
import { ROPE_RULES, Ropes } from "../puzzles/ropes";
import { nameOf } from "../puzzles/things";
import { Breather, follow, Trail, type Link } from "../puzzles/trail";
import { wallText } from "./chambers";
import { garland } from "./decor";
import { beside, fixed, loose, onFar, onLeft, onRight, type WallAt } from "./fixtures";
import { buildShell, hangPosters } from "./kit";
import { shape } from "./shapes";
import { hangBoard } from "./suite";
import type { FloorDef, Usable } from "./types";

const TEAL = "#1fa79b";
const HEIGHT = 3.4;

/** Each entry is minX, maxX, minZ, maxZ. Every aisle is at least 2.4 m wide, with no dead ends. */
const SHELVES = [
  [-8.5, -7.5, 5, 11], [-4.5, -3.5, 6, 12], [-0.5, 0.5, 7, 12], [3.5, 4.5, 5, 11], [7.5, 8.5, 6, 12],
  [-9.5, -5.5, 15, 16], [-2.5, 2.5, 15, 16], [5.5, 9.5, 15, 16],
  [-9, -4.5, 19.5, 20.5], [-1.2, 3.5, 19.5, 20.5], [6.5, 9.5, 19.5, 20.5],
] as const;
/** Low enough to see over, too high to climb. */
const COUNTERS = [[-3, 3, 23.2, 24], [-9, -6, 23.2, 24], [6, 9, 23.2, 24]] as const;
const CARD_SPOTS = [[10.8, 26.6], [0.5, 17.8], [10.6, 22.5], [-6.5, 26.6], [-11, 23.4]] as const;
/** One in plain view, and one to each side. */
const HOMES = [{ x: 2, z: 7 }, { x: -6, z: 9 }, { x: 6, z: 13.4 }];

const { high } = CONFIG.store;
/** The departments, in the order they open: back and forth across the store, and further in each time. */
const PLACES: readonly WallAt[] = [onRight(12, 8.5, high), onLeft(-12, 13.2, high), onRight(12, 17.8, high), onFar(-1.5, 28, high)];
const NAMES = ["LIGHTING", "ROPE AND STRING", "PLUMBING", "SHIRTS"] as const;
const LIGHT_RULES = ["Light every bulb.", "Pressing one also changes the ones right beside it."] as const;
const WARES: readonly Picture[] = ["scarf", "tie", "shoe", "umbrella"];

/** A small puzzle on a wall. */
interface Small {
  readonly usables: readonly Usable[];
  readonly step: Usable | null;
  readonly done: boolean;
}

const departmentStore: FloorDef = {
  id: "department-store",
  number: 14,
  name: "Department Store",
  riddle: "It's rude to stare.\nDo it anyway.",
  accent: TEAL,
  keepsake: { picture: "scissors" },
  /** Shop music, a little too slow, that never gets to the end of its song. */
  air: { beat: 0.7, beats: 16, voice: "box", notes: [[0, 0, 2], [1, 7, 1], [2, 9, 1], [3, 7, 2], [5, 5, 1], [6, 4, 2], [8, 0, 2], [9, 7, 1], [10, 9, 1], [11, 11, 3]] },
  allows: [],
  stage: 3,
  timeBonus: CONFIG.store.timeBonus,
  build(ctx) {
    const { scope, riddleRng, sound, player } = ctx;
    const bounds = { minX: -12, maxX: 12, maxZ: 28 };
    buildShell(scope, bounds, HEIGHT, { floor: "#8f7f72", wall: "#d9ceb8", ceiling: "#ece4d2", accent: TEAL, ground: "carpet" });
    for (const z of [4.5, 13.5, 24]) garland(scope, [bounds.minX, z], [bounds.maxX, z], HEIGHT - 0.05, [TEAL, "#fbf3dc", "#d4553f"], 40);
    const block = ([minX, maxX, minZ, maxZ]: readonly [number, number, number, number], maxY: number): Box => ({ minX, maxX, minY: 0, maxY, minZ, maxZ });
    for (const shelf of SHELVES) shape(scope, "goods", block(shelf, 2.3), "#8a6a4c");
    for (const counter of COUNTERS) shape(scope, "counter", block(counter, 1.1), "#a98a62");
    const cardSpots = CARD_SPOTS.map(([x, z]) => {
      shape(scope, "stand", block([x - 0.25, x + 0.25, z - 0.25, z + 0.25], 1.1), TEAL);
      return { x, y: 1.3, z };
    });
    hangPosters(scope, bounds, TEAL, [
      { wall: "left", along: 4.5, text: "Everything must go.\nSome of it\nalready has." },
      { wall: "right", along: 3.5, text: "Fitting rooms closed.\nSomething fit." },
      { wall: "left", along: 20.5, text: "Our staff have\nexcellent posture." },
      { wall: "right", along: 25, text: "Sold out.\nWe can't say\nof what." },
    ]);

    // Four small puzzles, each with its rules beside it and a lamp that says which one is open.
    const { lights: l, ropes: r, pipes: p, shirts: s } = CONFIG.store;
    const rules = [LIGHT_RULES, ROPE_RULES, PIPE_RULES, SHIRT_RULES] as const;
    const lamps: Mesh[] = PLACES.map((at, i) => {
      fixed(scope, at, [-0.72, 0.72, -0.72, 0.72, 0, 0.012], "#8a6a4c");
      fixed(scope, at, [-0.78, 0.78, 0.72, 0.78, 0, 0.05], TEAL);
      fixed(scope, at, [-0.78, 0.78, -0.78, -0.72, 0, 0.05], TEAL);
      wallText(ctx, beside(at, 0, 1.02), NAMES[i]!, 1.5, 0.28, 0.55);
      wallText(ctx, beside(at, 1.7, 0), rules[i]!.join("\n"), 1.6, 1.2, 0.11);
      const lamp = loose(scope, beside(at, 0, 1.3), [-0.1, 0.1, -0.1, 0.1, 0, 0.14], "#ffd978", 1, "open-lamp");
      lamp.setEnabled(i === 0);
      return lamp;
    });
    const bulbs = new Bulbs(ctx, { at: PLACES[0]!, columns: l.size, rows: l.size, presses: l.presses, scale: l.scale, onSolved() {} });
    const wares = shuffled(riddleRng, WARES).slice(0, r.many);
    const tied = makeRopes(riddleRng, r.size, r.many);
    const ropes = new Ropes(ctx, r.size, tied, wares, { at: PLACES[1]!, cell: r.cell });
    const pipes: Board = pipeBoard(riddleRng, p.size);
    const water = hangBoard(ctx, PLACES[2]!, pipes, p.cell);
    const washing = shirtBoard(riddleRng, s.size);
    const shirts = hangBoard(ctx, PLACES[3]!, washing, s.cell);
    const smalls: readonly Small[] = [
      { get usables() { return bulbs.usables; }, get step() { return bulbs.step; }, get done() { return bulbs.solved; } },
      ropes, water, shirts,
    ];

    /** How often a pipe still has to be turned. */
    const turns = (i: number): number => {
      let [now, many] = [water.values[i]!, 0];
      for (; now !== pipes.answer[i]; many++) now = pipes.turn(now);
      return many;
    };
    const row = (from: number): string => washing.answer.slice(from, from + s.size).map((shirt) => (shirt === 1 ? "white" : "dark")).join(", ");

    const lock = new GlassCase(ctx);
    const pressed = new WeakMap<Usable, Usable>();
    /** The same thing to press, that also looks whether that was the last of it. */
    const wrap = (one: Usable, i: number): Usable => {
      const known = pressed.get(one);
      if (known) return known;
      const made: Usable = {
        spot: one.spot,
        get label() {
          return one.label;
        },
        use() {
          one.use();
          if (trail.at !== i || !smalls[i]!.done) return;
          trail.solve(i);
          lamps[i]!.setEnabled(false);
          lamps[i + 1]?.setEnabled(true);
          sound.ding();
          if (trail.done) lock.unlock();
        },
      };
      pressed.set(one, made);
      return made;
    };
    const department = (i: number, says: Pick<Link, "clue" | "where" | "hints" | "note">): Link => ({
      // Asked for every time: a hint may count what is left to do.
      clue: says.clue, where: says.where, note: says.note, placed: i > 0,
      get hints() { return says.hints; },
      get usables() { return smalls[i]!.usables.map((one) => wrap(one, i)); },
      get step() {
        const { step } = smalls[i]!;
        return step && wrap(step, i);
      },
    });
    const trail: Trail = new Trail([
      department(0, {
        clue: "Lighting is open. The staff would prefer the dark.",
        where: "The small bulbs on the right wall, under the lit lamp. Light all nine. The staff creep up while you work. Look behind you.",
        get hints() { return ["Pressing a bulb twice is the same as leaving it alone.", "The order doesn't matter, only which ones you press.", bulbs.left.length ? `Press number ${bulbs.left.map((i) => i + 1).join(", ")}. Count from the top left.` : "All of them are lit."]; },
      }),
      department(1, {
        clue: "Rope and String is open. Somebody has loose ends.",
        note: "Lighting: all nine bulbs lit.",
        where: "The small board on the left wall, under the lit lamp. Press a picture, then square after square to its twin.",
        hints: ["Start with a pair along the edge. Edges leave fewer ways to go.", `The ${nameOf(wares[0]!)}'s rope covers ${tied[0]!.length} squares, both ends included.`, `Squares for each: ${tied.map((rope, i) => `${nameOf(wares[i]!)} ${rope.length}`).join(", ")}.`],
      }),
      department(2, {
        clue: "Plumbing is open. Nothing in this building holds water.",
        note: `Rope sold: ${tied.map((rope, i) => `${nameOf(wares[i]!)} ${rope.length}`).join(", ")}.`,
        where: "The small pipes on the right wall, further in, under the lit lamp. Turn them until the water reaches every one.",
        get hints() { return ["Start at the corners. Nothing may point off the board.", "The gold pipe is the tap. Blue ones already have water.", `Turns left, one digit per pipe, row by row: ${[0, 1, 2].map((n) => [0, 1, 2].map((i) => turns(n * p.size + i)).join("")).join(", ")}.`]; },
      }),
      department(3, {
        clue: "Shirts is open. Keep the whites from ganging up.",
        note: "Plumbing: not a drop lost.",
        where: "The small board on the far wall, under the lit lamp. Press a square to change its shirt.",
        hints: ["Two alike, side by side? Put the other kind at both ends.", `Top row, from the left: ${row(0)}.`, `Top: ${row(0)}. Bottom: ${row(s.size * (s.size - 1))}.`],
      }),
      {
        clue: "Thank you for shopping. The staff will see you out.",
        note: `Shirts, top row: ${row(0)}.`,
        where: "The glass case is open. Take the card, then walk home and keep an eye on the staff. They are quick again.",
        hints: ["The staff only move while you aren't looking.", "The case is on one of the teal stands.", "Shelves hide them, too. Take the widest way home."],
      },
    ]);

    const mannequins = new Mannequins(ctx, bounds, HOMES, { height: HEIGHT });
    const breather = new Breather(ctx, trail, "The staff are on a short break. Take your time.", "");
    return follow(trail, {
      bounds,
      height: HEIGHT,
      cardSpots,
      lock,
      mannequins,
      cardPlaced: (spot: Vec3) => lock.place(spot),
      outOfReach: () => lock.outOfReach(),
      update(dt: number) {
        const here = PLACES[trail.at];
        mannequins.polite = !!here && Math.hypot(player.pos.x - here.x, player.pos.z - here.z) < CONFIG.store.near;
        mannequins.resting = breather.update(dt);
        mannequins.update(dt);
      },
      onHit() {
        mannequins.sendHome();
      },
    });
  },
};

export default departmentStore;
