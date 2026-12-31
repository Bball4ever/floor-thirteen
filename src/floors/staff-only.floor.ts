import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import { CONFIG } from "../config";
import { pick } from "../core/rng";
import { SHIRT_RULES, shirtBoard } from "../puzzles/boards";
import { shuffled } from "../puzzles/card-choice";
import { nextTo, windingPath } from "../puzzles/paths";
import { PictureSheet } from "../puzzles/pictures";
import { Signs } from "../puzzles/signs";
import { makeLevers, makeTime } from "../puzzles/truths";
import { WallGrid } from "../puzzles/wall-grid";
import { makeWheels, WordLock } from "../puzzles/word-lock";
import { wallText } from "./chambers";
import { beside, fixed, loose, onFar, onLeft, onRight, type WallAt } from "./fixtures";
import { boardRoom, both, chamber, HALF, overCard, suite, type Puzzle } from "./suite";
import type { FloorContext, Usable } from "./types";

/** No letter twice, or its own twin would hide it. */
export const WASHES = ["SOAP", "FOLD", "IRON", "WASH", "SPIN", "DAMP", "LINE", "DUST"] as const;
const COLORS = ["#d8605a", "#5f8fd0", "#e0a93c", "#6fae6a", "#a274c0", "#e7894a", "#59a7a0", "#c58aa8"];
/** Six socks to a room, three on either side of whatever hangs in the middle. */
const HOOKS = [-3.14, -2.67, -2.2, 2.2, 2.67, 3.14];
/** The first three rooms have some. */
const LINES = 3;

/** Clocks in a row, and levers that never move only one of them. */
function leverRoom(ctx: FloorContext, z: number): Puzzle & { readonly pulls: readonly number[] } {
  const { scope, sound, riddleRng } = ctx;
  const { moves, start, pulls } = makeLevers(riddleRng, CONFIG.suite.clocks);
  const turns = [...start];
  const left = [...pulls];
  const apart = 0.95;
  const at = onLeft(-HALF, z, 2.1);
  const grid = new WallGrid(ctx, { at, columns: turns.length, rows: 1, cell: apart, start: turns, changes: true, faces: [0, 1, 2, 3].map((turn) => ({ color: turn ? "#c9a878" : "#e8c860", glow: turn ? 0.1 : 0.4, mark: { hands: [turn * 3 || 12, 12] as const } })) });
  const usables = moves.map((some, i): Usable => {
    const place = beside(at, (i - (moves.length - 1) / 2) * apart, -0.95);
    fixed(scope, place, [-0.16, 0.16, -0.22, 0.22, 0, 0.04], "#6b4a30");
    const lever = loose(scope, place, [-0.04, 0.04, -0.02, 0.26, 0.05, 0.12], "#d9b05a", 0.2, "lever");
    // Under each lever: which clocks it moves.
    wallText(ctx, beside(place, 0, -0.4), turns.map((_, clock) => (some.includes(clock) ? "●" : "○")).join(""), 0.86, 0.24, 0.8);
    return {
      spot: beside(place, 0, 0.05, 0.1), label: "Pull this lever",
      use() {
        for (const clock of some) {
          turns[clock] = (turns[clock]! + 1) % 4;
          grid.show(clock, turns[clock]!);
        }
        left[i] = (left[i]! + 3) % 4;
        lever.position.y = beside(place, 0, 0.12).y - (left[i]! % 2) * 0.12;
        sound.creak();
      },
    };
  });
  return {
    usables, pulls,
    get done() {
      return turns.every((turn) => turn === 0);
    },
    get step() {
      return usables[left.findIndex((n) => n > 0)] ?? null;
    },
  };
}

/** Tiles to walk over, every one of them once. */
function route(ctx: FloorContext, z: number): Puzzle & { readonly path: readonly number[] } {
  const { scope, sound, player } = ctx;
  const { columns, rows, missing, tile, share, counts } = CONFIG.suite.route;
  // A walk that has to exist, with its last few steps left out of the floor.
  const path = windingPath(ctx.riddleRng, columns, rows).slice(0, columns * rows - missing);
  const center = (i: number) => ({ x: ((i % columns) - (columns - 1) / 2) * tile, z: z + (Math.floor(i / columns) - (rows - 1) / 2) * tile });
  const half = tile * share;
  const tiles = new Map(path.map((i) => {
    const at = center(i);
    const make = (color: string, glow: number) => scope.box("tile", { minX: at.x - half, maxX: at.x + half, minY: 0, maxY: 0.02, minZ: at.z - half, maxZ: at.z + half }, color, { solid: false, glow });
    const [fresh, done] = [make("#e8dcc0", 0.15), make("#4f86b8", 0.6)];
    done.setEnabled(false);
    return [i, { fresh, done }] as const;
  }));
  let walked: number[] = [];
  let on = -1;
  const show = (): void => tiles.forEach(({ fresh, done }, i) => {
    done.setEnabled(walked.includes(i));
    fresh.setEnabled(!walked.includes(i));
  });
  return {
    usables: [], step: null, path,
    get done() {
      return walked.length === path.length;
    },
    get walk() {
      const onTrack = walked.every((at, n) => at === path[n]);
      return this.done ? null : center(path[onTrack ? walked.length : 0]!);
    },
    update() {
      const { x, z: far } = player.pos;
      // Only well inside a tile, so nobody is caught out by a corner.
      const here = [...tiles.keys()].find((i) => Math.abs(center(i).x - x) < half * counts && Math.abs(center(i).z - far) < half * counts) ?? -1;
      if (here < 0 || !player.grounded || here === on) return;
      on = here;
      const last = walked.at(-1);
      if (last === here) return;
      const again = walked.includes(here);
      const apart = last !== undefined && !nextTo(columns, rows, last).includes(here);
      if (again || apart) {
        if (walked.length > 1) {
          ctx.say(again ? "That house already has its mail. The route starts over here." : "You skipped a street. The route starts over here.");
          sound.thud();
        }
        walked = [here];
      } else {
        walked.push(here);
        sound.tick();
      }
      show();
    },
    skip() {
      walked = [...path];
      show();
    },
  };
}

/** One big clock, two hands to push, and a bell to ask with. */
function bigClock(ctx: FloorContext, at: WallAt, wanted: { short: number; long: number }): Puzzle {
  const { scope, sound } = ctx;
  let done = false;
  fixed(scope, at, [-1.02, 1.02, -1.02, 1.02, 0, 0.03], "#6b4a30");
  fixed(scope, at, [-0.96, 0.96, -0.96, 0.96, 0.03, 0.04], "#fbf3dc", 0.25);
  for (let i = 1; i <= 12; i++) {
    const angle = (i * Math.PI) / 6;
    wallText(ctx, beside(at, Math.sin(angle) * 0.8, Math.cos(angle) * 0.8, 0.03), String(i), 0.24, 0.22, 0.75);
  }
  const hand = (long: number, wide: number, color: string, out: number): ((to: number) => void) => {
    const mesh: Mesh = loose(scope, at, [-wide, wide, -long / 2, long / 2, out, out + 0.02], color, 0.1, "hand");
    const [x, y] = [mesh.position.x, mesh.position.y];
    return (to) => {
      const angle = (to * Math.PI) / 6;
      mesh.position.x = x + (Math.sin(angle) * long) / 2;
      mesh.position.y = y + (Math.cos(angle) * long) / 2;
      mesh.rotation.z = -angle;
    };
  };
  const time = { short: 12, long: 12 };
  const show = { short: hand(0.42, 0.05, "#3a2a1c", 0.08), long: hand(0.62, 0.028, "#b0413a", 0.11) };
  show.short(12);
  show.long(12);
  const push = (which: "short" | "long", right: number, label: string): Usable => {
    const place = beside(at, right, -0.65);
    fixed(scope, place, [-0.14, 0.14, -0.14, 0.14, 0, 0.08], which === "short" ? "#3a2a1c" : "#b0413a", 0.1);
    return {
      spot: beside(place, 0, 0, 0.1), label,
      use() {
        time[which] = (time[which] % 12) + 1;
        show[which](time[which]);
        sound.tick();
      },
    };
  };
  const bellAt = beside(at, 1.35, 0.1);
  fixed(scope, bellAt, [-0.14, 0.14, -0.12, 0.14, 0, 0.16], "#d9b05a", 0.3);
  const right = (): boolean => time.short === wanted.short && time.long === wanted.long;
  const bell: Usable = {
    spot: beside(bellAt, 0, 0, 0.18), label: "Ring the bell",
    use() {
      if (right()) return void (done = true);
      ctx.mistake();
      ctx.say("The bell only clears its throat. That isn't the time.");
    },
  };
  const usables = [push("short", -1.35, "Push the short hand"), push("long", 1.35, "Push the long hand"), bell];
  return {
    usables,
    get done() {
      return done;
    },
    get step() {
      return done ? null : time.short !== wanted.short ? usables[0]! : time.long !== wanted.long ? usables[1]! : bell;
    },
  };
}

/** Wheels as big as doors, on the walls nobody needs. */
function gear({ scope }: FloorContext, at: WallAt, size: number, color: string): void {
  for (const [w, h] of [[1, 0.42], [0.42, 1], [0.78, 0.78]] as const) fixed(scope, at, [-w * size, w * size, -h * size, h * size, 0, 0.05], color, 0.08);
  fixed(scope, at, [-0.3 * size, 0.3 * size, -0.3 * size, 0.3 * size, 0.05, 0.08], "#5f4630");
  fixed(scope, at, [-0.1 * size, 0.1 * size, -0.1 * size, 0.1 * size, 0.08, 0.12], "#e8c860", 0.3);
}

export default suite({
  id: "staff-only", number: 2, name: "Staff Only",
  riddle: "Guests aren't allowed back here.\nLook how long you've stayed.",
  keepsake: { picture: "book" },
  /** Machines turning over in another room, almost in time. */
  air: { beat: 0.5, beats: 16, voice: "tick", notes: [[0, 7, 1], [1.5, 0, 1], [4, 7, 1], [5.5, 0, 1], [8, 9, 1], [9.5, 2, 1], [12, 5, 1], [13.5, -2, 1], [15, 12, 1]] },
  stage: 3,
  timeBonus: CONFIG.suite.timeBonus.staff,
  looks: [
    { floor: "#b9c2bf", ground: "tiles", wall: "#a9c4c0", paper: "tiled", ceiling: "#eef4f2", accent: "#3f7f7a" },
    { floor: "#a8926e", ground: "planks", wall: "#c9b48a", ceiling: "#eef4f2", accent: "#4f86b8" },
    { floor: "#8f8a7c", ground: "tiles", wall: "#a87a5a", paper: "brick", ceiling: "#5f5548", roof: "planks", accent: "#5f4630" },
    { floor: "#8fa87a", ground: "carpet", wall: "#a9c4d6", ceiling: "#eef4f2", accent: "#6f9a5a" },
    { floor: "#b9c2bf", ground: "tiles", wall: "#a9c4c0", ceiling: "#eef4f2", accent: "#3f7f7a" },
  ],
  trim: "#3f7f7a", wood: "#5f4630",
  deep: 7,
  posters: [
    { wall: "door", along: -3.1, text: "Wash your hands.\nThen wash\nours." },
    { wall: "door", along: 3.1, text: "Break time\nis between 3\nand 3." },
  ],
  locked: "Locked. It's waiting for the time, and a word.",
  finish: { clue: "Right on time, and neatly folded. Take the card.", hints: ["The clock and the word are both right. The keycard is free.", "It lies on the counter at the far end.", "Take the keycard, then walk straight back to the elevator."] },
  rooms(ctx, middle, end) {
    const { scope, riddleRng } = ctx;
    const { shirts, letters, timeNotes } = CONFIG.suite;

    // Every sock has a twin somewhere, except the ones that spell something.
    const word = pick(riddleRng, WASHES);
    const many = HOOKS.length * LINES;
    const others = shuffled(riddleRng, [..."ABCDEFGHIKLMNOPRSTUW"].filter((letter) => !word.includes(letter))).slice(0, (many - word.length) / 2);
    const lonely = shuffled(riddleRng, Array.from({ length: many }, (_, i) => i)).slice(0, word.length).sort((a, b) => a - b);
    const twins = shuffled(riddleRng, [...others, ...others]);
    const colors = new Map(shuffled(riddleRng, [...others, ...word]).map((letter, i) => [letter, COLORS[i % COLORS.length]!]));
    const names = [...colors.keys()];
    const sheet = new PictureSheet(scope, names.map((text) => ({ text })), "", null);
    for (let i = 0; i < many; i++) {
      const letter = lonely.includes(i) ? word[lonely.indexOf(i)]! : twins.pop()!;
      const at = onLeft(-HALF, middle(Math.floor(i / HOOKS.length)) + HOOKS[i % HOOKS.length]!, 1.75);
      const color = colors.get(letter)!;
      fixed(scope, at, [-0.03, 0.03, 0.3, 0.4, 0, 0.06], "#b98a5a");
      fixed(scope, at, [-0.18, 0.18, -0.24, 0.32, 0.01, 0.04], color, 0.6);
      sheet.flat(names.indexOf(letter), beside(at, 0, 0.04, 0.05), at.facing, 0.5);
      fixed(scope, at, [-0.18, 0.3, -0.4, -0.24, 0.01, 0.04], color, 0.6);
    }

    // The laundry.
    for (const z of [0.75, 1.75]) {
      scope.box("washer", { minX: 4.2, maxX: HALF, minY: 0, maxY: 0.84, minZ: z - 0.45, maxZ: z + 0.45 }, "#eef2f2");
      const face = onRight(4.2, z, 0.38);
      for (const [w, h] of [[0.3, 0.14], [0.14, 0.3], [0.24, 0.24]] as const) fixed(scope, face, [-w, w, -h, h, 0, 0.02], "#9fb0b0");
      fixed(scope, face, [-0.17, 0.17, -0.17, 0.17, 0.02, 0.03], "#2c3a45", 0.05);
      fixed(scope, face, [-0.35, -0.05, 0.35, 0.43, 0, 0.015], "#59a7a0", 0.2);
      fixed(scope, face, [0.25, 0.35, 0.34, 0.44, 0, 0.03], "#d9b05a", 0.3);
    }
    let top = "";
    const washing = boardRoom(ctx, middle(0), (rng) => {
      const board = shirtBoard(rng, shirts.size);
      top = board.answer.slice(0, shirts.size).map((shirt) => (shirt === 1 ? "white" : "dark")).join(", ");
      return board;
    }, (rng) => shirtBoard(rng, 4), SHIRT_RULES, {
      title: "Whites and darks", clue: "Keep the whites from ganging up. The darks, too.", after: "Sorted. The wall comes out two sizes smaller.",
      where: "The board on the left wall. Press a square to change its shirt. The right wall has one that is done.",
      get hints(): [string, string, string] {
        return ["Two alike, side by side? Put the other kind at both ends.", "A line with three of one kind needs only the other kind.", `The top row, from the left: ${top}.`];
      },
    }, shirts.cell);

    // The mail room. The slots face the socks.
    const slots = [0, 1, 2, 3, 4].map((i) => onRight(HALF, middle(1) + (2 - i) * 1.3, 1.6));
    const signs = new Signs(ctx, slots, {
      honest: () => 1, place: "slot", thing: "The letter", verb: "Open", color: "#4f86b8",
      wrong: "Empty. Every sign has changed its mind. Start again.", next: "A letter for you. It says: again, please.",
    });
    const mail = chamber(signs, {
      title: "The slots", clue: "Find the letter. Only one of these signs tells the truth.", heading: "One sign is true. All the others are false.",
      lines: ["Say the letter is in slot 1. Count the signs that would be true.", "Exactly one? That's the slot. If not, try slot 2.", "Three rounds, with one more slot each time."], after: "The last letter is out. The wall was only holding it up.",
      where: "The signs on the right wall. Work out which slot has the letter, and open it. Three times.",
      get hints(): [string, string, string] {
        return ["Try each slot in turn. Only one makes exactly one sign true.", "The honest sign can hang on any slot, even an empty one.", signs.plain];
      },
    });

    // The four clocks.
    gear(ctx, onRight(HALF, middle(2) - 1.6, 1.4), 1, "#b98a4a");
    gear(ctx, onRight(HALF, middle(2) + 0.35, 1.95), 0.7, "#8f8a7c");
    gear(ctx, onRight(HALF, middle(2) + 1.9, 1.3), 0.85, "#a8713e");
    const works = leverRoom(ctx, middle(2));
    const levers = chamber(works, {
      title: "Four clocks", clue: "Every clock here should strike noon. No lever minds its own business.",
      heading: "Written on the machine:", lines: ["Each pull moves its clocks a quarter turn.", "Under each lever are four dots, one for each clock.", "A full dot moves. An empty one doesn't."], after: "Twelve, twelve, twelve, twelve. The wall drops, right on time.",
      where: "The levers on the left wall. Pull them until all four clocks point straight up.",
      hints: ["The order doesn't matter, only how often you pull each one.", "Four pulls of one lever change nothing at all.", `From the start, left to right, pull them ${works.pulls.join(", ")} times.`],
    });

    // The mail route.
    for (const [x, z, size] of [[-4.3, middle(3) + 2.9, 1], [-3.4, middle(3) + 3, 0.8], [4.3, middle(3) + 2.9, 0.9], [4.4, middle(3) - 2.8, 0.8]] as const) {
      scope.solid({ minX: x - 0.4 * size, maxX: x + 0.4 * size, minY: 0, maxY: size, minZ: z - 0.4 * size, maxZ: z + 0.4 * size });
      scope.round({ x, z, minY: 0, maxY: 0.75 * size, low: 0.42 * size, high: 0.36 * size }, "#cbb58a");
      scope.round({ x, z, minY: 0.75 * size, maxY: 0.95 * size, low: 0.12 * size, high: 0.22 * size }, "#b89f70");
    }
    const streets = route(ctx, middle(3));
    const { columns } = CONFIG.suite.route;
    const house = (i: number): string => `${["nearest", "second", "third", "farthest"][Math.floor(i / columns)]} row, number ${(i % columns) + 1} from the left`;
    const short = (i: number): string => `row ${Math.floor(i / columns) + 1}, house ${(i % columns) + 1}`;
    const walk = chamber(streets, {
      title: "The route", clue: "One letter for every house. No house wants two.", heading: "Where you walk counts here:",
      lines: ["Walk over every tile once, from one to the next beside it.", "Start wherever you like. Where you start matters.", "Step on one twice, and the route starts over there."], after: "Every house has its mail. The wall is returned to sender.",
      where: "The tiles in the floor. Walk over each of them once, without skipping or crossing your own way.",
      hints: ["A tile with only one neighbor has to be the start or the end.", `Start here: ${house(streets.path[0]!)}.`, `Start: ${short(streets.path[0]!)}. End: ${short(streets.path.at(-1)!)}. Row 1 is nearest.`],
    });

    // The end of the shift: a word from the socks, and a time from everybody else.
    const { time, lines } = makeTime(riddleRng, timeNotes);
    const hung = shuffled(riddleRng, lines.map((_, i) => i)).slice(0, 2);
    [onRight(HALF, middle(2) + 3, 2.2), onLeft(-HALF, middle(3), 1.6)].forEach((at, i) => wallText(ctx, at, `The big clock stopped.\n${lines[hung[i]!]}`, i ? 1.9 : 1, i ? 0.9 : 0.7, i ? 0.16 : 0.13));
    const clock = bigClock(ctx, onFar(-2.9, end, 1.6), time);
    const socks = new WordLock(ctx, overCard(end, 2.6), word, makeWheels(riddleRng, word, "ABCDEFGHIKLMNOPRSTUW", letters));
    wallText(ctx, onFar(2.6, end, 2.4), "LOST SOCKS", 1.4, 0.28, 0.6);
    const shift = chamber(both(ctx, [socks, clock], "One down, one to go. The building sighs."), {
      title: "The end of the shift", clue: "The lonely socks have a word. The clock has a time.", heading: "Set the clock to when it stopped, and ring its bell:",
      lines: [...lines.filter((_, i) => !hung.includes(i)), "Two more people wrote theirs on the walls behind you.", "Some socks have no twin. They hang in order from the elevator."], after: "The bell rings once. Everyone may go home, except the socks.",
      where: "Left: set the big clock and ring the bell. Right: spell the socks without a twin, from the first three rooms.",
      hints: ["Look for letters that hang there only once. The first is nearest the elevator.", `The lonely socks spell ${word}.`, `The short hand points at ${time.short}, the long one at ${time.long}.`],
    });
    gear(ctx, onLeft(-HALF, middle(4) - 1, 1.6), 0.95, "#a8713e");
    gear(ctx, onRight(HALF, middle(4), 1.5), 1, "#b98a4a");
    return [washing, mail, levers, walk, shift];
  },
});
