import { CONFIG } from "../config";
import { makeRng, pick } from "../core/rng";
import type { Scope } from "../core/scope";
import { TextPanel } from "../core/text-panel";
import type { Picture } from "../puzzles/art";
import { shuffled } from "../puzzles/card-choice";
import { LAMP_RULES, LampBoard } from "../puzzles/lamp-board";
import { describeOrder } from "../puzzles/lineup";
import { makeRopes } from "../puzzles/paths";
import { ROPE_RULES, Ropes } from "../puzzles/ropes";
import { nameOf } from "../puzzles/things";
import { HIDDEN } from "../puzzles/truths";
import { WallGrid } from "../puzzles/wall-grid";
import { makeWheels, WordLock } from "../puzzles/word-lock";
import { wallText } from "./chambers";
import { chandelier, garland } from "./decor";
import { beside, fixed, onFar, onLeft, onRight, type WallAt } from "./fixtures";
import { plant } from "./furniture";
import { shape } from "./shapes";
import { both, chamber, fromTheLeft, HALF, hangRules, HEIGHT, overCard, rowRoom, spell, suite, type Puzzle } from "./suite";
import type { FloorContext, Usable } from "./types";

/** What the chef makes, spelled by whatever fell in the pots. */
export const DINNERS = ["FEAST", "STEAK", "ROAST", "TOAST", "BEANS", "BASTE"] as const;
/** One for however many spotlights it takes. */
export const SHOWS: Readonly<Record<number, readonly string[]>> = {
  5: ["STAGE", "DRAMA", "SCENE"], 6: ["ENCORE", "TICKET", "COMEDY"], 7: ["CURTAIN", "BALCONY", "TRAGEDY"], 8: ["AUDIENCE", "APPLAUSE", "COSTUMES"], 9: ["SPOTLIGHT", "REHEARSAL", "ORCHESTRA"],
};
const PAINT: Readonly<Record<string, string>> = { pink: "#ef9ab8", gold: "#e0b23c", green: "#4f9a52", orange: "#e8833a", white: "#fdfaf2", brown: "#7a4a2c", black: "#2a2624", plum: "#7d3f78" };
const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday"];
const PROPS: readonly Picture[] = ["hat", "scarf", "umbrella", "glasses"];

/** A sentence with the color that grows in it between two stars, which makes it bold on a sign. */
export function showColor(line: string, color: string): string {
  const letters = [...line].flatMap((letter, i) => (/[a-z]/i.test(letter) ? [i] : []));
  const from = letters.map((i) => line[i]!.toLowerCase()).join("").indexOf(color);
  const [first, last] = [letters[from]!, letters[from + color.length - 1]!];
  return `${line.slice(0, first)}*${line.slice(first, last + 1)}*${line.slice(last + 1)}`;
}

/** Tiles, a hood, copper pans and jars. Everything a real kitchen has, except a cook. */
function furnishKitchen(scope: Scope, z: number): void {
  // A checkered floor, and tiles behind the stoves.
  for (let row = 0; row < 7; row++) for (let column = 0; column < 10; column++) {
    if ((row + column) % 2) continue;
    scope.detail({ minX: column - 5, maxX: column - 4, minY: 0, maxY: 0.004, minZ: z - 3.4 + row * 0.97, maxZ: z - 3.4 + (row + 1) * 0.97 }, "#8f4a3a", 0, "u");
  }
  const wall = onRight(HALF, z, 0.9);
  for (let row = 0; row < 5; row++) for (let column = 0; column < 22; column++) {
    fixed(scope, wall, [-3.3 + column * 0.3 + 0.01, -3.3 + (column + 1) * 0.3 - 0.01, row * 0.18 + 0.008, (row + 1) * 0.18 - 0.008, 0, 0.015], (row + column) % 5 === 0 ? "#6f9a94" : "#fbf6e8", 0.12);
  }
  // The hood, with a light under it and pans along its edge.
  for (const [low, high, out] of [[2.25, 2.4, 1.05], [2.4, 2.55, 0.85], [2.55, HEIGHT, 0.55]] as const) scope.detail({ minX: HALF - out, maxX: HALF, minY: low, maxY: high, minZ: z - 3.1, maxZ: z + 3.1 }, low === 2.25 ? "#c8d0d0" : "#aab5b5", 0.1);
  scope.detail({ minX: HALF - 0.8, maxX: HALF - 0.3, minY: 2.235, maxY: 2.25, minZ: z - 2.8, maxZ: z + 2.8 }, "#fff0c2", 0.9);
  for (let i = 0; i < 7; i++) {
    const at = onRight(HALF - 1.06, z + (i - 3) * 0.86, 2.08);
    const [size, color] = [i % 3 === 1 ? 0.17 : 0.13, i % 2 ? "#c4763f" : "#8a4a2a"];
    fixed(scope, at, [-0.015, 0.015, 0, 0.22, 0, 0.02], "#4a3a30");
    for (const [w, h] of [[1, 0.45], [0.45, 1], [0.78, 0.78]] as const) fixed(scope, at, [-size * w, size * w, -size - size * h, -size + size * h, 0.02, 0.05], color, 0.15);
  }
  // Jars, bowls and knives over the table.
  for (const y of [1.75, 2.25]) {
    const shelf = onLeft(-HALF, z - 0.6, y);
    fixed(scope, shelf, [-1.9, 1.9, -0.05, 0, 0, 0.3], "#8a5a3c");
    for (const x of [-1.5, 1.5]) fixed(scope, shelf, [x - 0.03, x + 0.03, -0.22, -0.05, 0, 0.22], "#5f3d26");
    for (let i = 0; i < 9; i++) {
      const { x, z: along } = beside(shelf, (i - 4) * 0.42, 0, 0.15);
      const color = ["#c9502f", "#e0a93c", "#6fae6a", "#f0e2c4", "#7d3f78"][(i + (y > 2 ? 2 : 0)) % 5]!;
      if (i % 3 === 2) scope.round({ x, z: along, minY: y, maxY: y + 0.13, low: 0.06, high: 0.14 }, "#f4ecdc", 0.05);
      else {
        scope.round({ x, z: along, minY: y, maxY: y + 0.2, low: 0.09, high: 0.09 }, color, 0.1);
        scope.round({ x, z: along, minY: y + 0.2, maxY: y + 0.25, low: 0.07, high: 0.07 }, "#8a5a3c");
      }
    }
  }
  // Two lamps, low over the way through.
  for (const along of [z - 1.4, z + 1.6]) {
    scope.round({ x: 0, z: along, minY: 2.55, maxY: HEIGHT, low: 0.015, high: 0.015 }, "#2a2320", 0, 6);
    scope.round({ x: 0, z: along, minY: 2.4, maxY: 2.6, low: 0.3, high: 0.06 }, "#c9502f", 0.1, 14);
    scope.round({ x: 0, z: along, minY: 2.35, maxY: 2.42, low: 0.08, high: 0.1 }, "#ffe6a8", 0.95, 10);
  }
}

/** A stove, and a pot on it. Says how high up something in the pot is. */
function stove(scope: Scope, z: number): number {
  scope.box("stove", { minX: 3.8, maxX: HALF, minY: 0, maxY: 0.85, minZ: z - 0.55, maxZ: z + 0.55 }, "#e9e4d6");
  const front = onRight(3.79, z, 0.4);
  fixed(scope, front, [-0.42, 0.42, -0.28, 0.2, 0, 0.02], "#3a4248", 0.05);
  fixed(scope, front, [-0.3, 0.3, -0.18, 0.08, 0.02, 0.03], "#d9713c", 0.45);
  fixed(scope, front, [-0.36, 0.36, 0.13, 0.17, 0.02, 0.07], "#c8d0d0", 0.1);
  for (const x of [-0.33, -0.11, 0.11, 0.33]) fixed(scope, front, [x - 0.045, x + 0.045, 0.29, 0.38, 0, 0.05], "#b0413a", 0.1);
  scope.detail({ minX: 3.78, maxX: HALF, minY: 0.85, maxY: 0.87, minZ: z - 0.56, maxZ: z + 0.56 }, "#2f3336");
  const at = { x: 4.3, z };
  scope.round({ ...at, minY: 0.87, maxY: 0.89, low: 0.3, high: 0.3 }, "#e8703a", 0.7, 16);
  scope.round({ ...at, minY: 0.9, maxY: 1.1, low: 0.27, high: 0.29 }, "#c4763f", 0.12, 16);
  scope.round({ ...at, minY: 1.1, maxY: 1.13, low: 0.31, high: 0.31 }, "#e0a070", 0.15, 16);
  scope.round({ ...at, minY: 1.13, maxY: 1.135, low: 0.26, high: 0.26 }, "#d9a441", 0.3, 16);
  for (const side of [-1, 1]) scope.detail({ minX: 4.26, maxX: 4.34, minY: 1.02, maxY: 1.06, minZ: z + side * 0.36 - 0.07, maxZ: z + side * 0.36 + 0.07 }, "#4a3a30");
  return 1.33;
}

const at = (place: WallAt) => ({ at: place, facing: place.facing });

/** Five red seats in a row. All of them are taken, by nobody. */
function seats(scope: Scope, z: number): void {
  for (let i = 0; i < 5; i++) {
    const at = z + (i - 2) * 0.72;
    const part = (minX: number, maxX: number, minY: number, maxY: number, half: number, color: string): void => scope.detail({ minX, maxX, minY, maxY, minZ: at - half, maxZ: at + half }, color, 0.05);
    part(4.3, 4.9, 0.38, 0.52, 0.28, "#b0413a");
    part(4.72, 4.9, 0.52, 0.8, 0.28, "#9a3632");
    part(4.35, 4.85, 0, 0.38, 0.22, "#5f2f28");
    for (const side of [-1, 1]) scope.detail({ minX: 4.35, maxX: 4.85, minY: 0.56, maxY: 0.62, minZ: at + side * 0.33 - 0.03, maxZ: at + side * 0.33 + 0.03 }, "#6f4028");
  }
  scope.solid({ minX: 4.3, maxX: 4.95, minY: 0, maxY: 0.8, minZ: z - 1.8, maxZ: z + 1.8 });
}

/** Flowers on a bench. Only the ones in the diary are thirsty, and it doesn't matter who drinks first. */
function flowerBed(ctx: FloorContext, z: number, bench: readonly string[], thirsty: readonly string[]): Puzzle {
  const { scope, sound } = ctx;
  const { apart } = CONFIG.suite.flowers;
  shape(scope, "table", { minX: -HALF, maxX: -4.45, minY: 0, maxY: 0.8, minZ: z - 2.75, maxZ: z + 2.75 }, "#7a5638");
  const watered = new Set<string>();
  const drops = bench.map((color, i) => {
    const at = { x: -4.72, z: z + (i - (bench.length - 1) / 2) * apart };
    scope.round({ ...at, minY: 0.8, maxY: 1, low: 0.12, high: 0.17 }, "#b8693f");
    scope.round({ ...at, minY: 1, maxY: 1.2, low: 0.02, high: 0.02 }, "#4f8a4a");
    // Petals around a middle.
    for (let n = 0; n < 6; n++) {
      const [x, dz] = [at.x + Math.cos((n * Math.PI) / 3) * 0.12, at.z + Math.sin((n * Math.PI) / 3) * 0.12];
      scope.round({ x, z: dz, minY: 1.22, maxY: 1.32, low: 0.05, high: 0.1 }, PAINT[color]!, 0.25, 7);
    }
    scope.round({ ...at, minY: 1.2, maxY: 1.36, low: 0.05, high: 0.08 }, color === "gold" ? "#7a4a2c" : "#e8c860", 0.3);
    const drop = scope.box("drop", { minX: at.x - 0.05, maxX: at.x + 0.05, minY: 1.52, maxY: 1.62, minZ: at.z - 0.05, maxZ: at.z + 0.05 }, "#5fb4e8", { solid: false, glow: 0.7 });
    drop.setEnabled(false);
    return drop;
  });
  const show = (): void => drops.forEach((drop, i) => drop.setEnabled(watered.has(bench[i]!)));
  const all = bench.map((color, i): Usable => ({
    spot: { x: -4.7, y: 1.25, z: z + (i - (bench.length - 1) / 2) * apart }, label: `Water the ${color} one`,
    use() {
      if (watered.has(color)) return;
      if (thirsty.includes(color)) {
        watered.add(color);
        sound.pickup();
      } else {
        watered.clear();
        ctx.mistake();
        ctx.say("That one wasn't thirsty. The others droop, out of sympathy.");
      }
      show();
    },
  }));
  return {
    get usables() {
      return all.filter((_, i) => !watered.has(bench[i]!));
    },
    get step() {
      return all.find((_, i) => thirsty.includes(bench[i]!) && !watered.has(bench[i]!)) ?? null;
    },
    get done() {
      return watered.size === thirsty.length;
    },
  };
}

export default suite({
  id: "dinner-theater", number: 6, name: "Dinner Theater",
  riddle: "Dinner is a show.\nThe show is late for dinner.",
  keepsake: { picture: "hat" },
  /** A slow waltz that somebody is still rehearsing. */
  air: { beat: 0.6, beats: 18, voice: "box", notes: [[0, 0, 1], [1, 7, 1], [2, 7, 1], [3, 5, 1], [4, 9, 1], [5, 9, 1], [6, 4, 1], [7, 7, 1], [8, 7, 1], [9, 12, 3]] },
  stage: 1,
  timeBonus: CONFIG.suite.timeBonus.dinner,
  looks: [
    { floor: "#d9d2c2", ground: "tiles", wall: "#e8b98f", paper: "tiled", ceiling: "#f4ecdc", accent: "#c9502f" },
    { floor: "#b98a6a", ground: "tiles", wall: "#8fae8c", paper: "greenhouse", ceiling: "#bfe0ea", roof: "panes", accent: "#4f7a5c" },
    { floor: "#8a6a4a", ground: "planks", wall: "#9a5a48", paper: "brick", ceiling: "#4a3a34", roof: "planks", accent: "#5f3d26" },
    { floor: "#7a4a30", ground: "planks", wall: "#b0605a", ceiling: "#5a2f34", roof: "planks", accent: "#d9a441" },
    { floor: "#7a4a30", ground: "planks", wall: "#b0605a", ceiling: "#5a2f34", roof: "planks", accent: "#d9a441" },
  ],
  trim: "#b0413a", wood: "#6f4028",
  deep: 7,
  posters: [
    { wall: "door", along: -3.1, text: "Please don't\napplaud\nthe soup." },
    { wall: "door", along: 3.1, text: "Latecomers will\nbe seated\nin the oven mitts." },
  ],
  locked: "Locked. It wants dinner and a show.",
  finish: { clue: "Dinner was lovely. The card would like your autograph.", hints: ["Both names are right. The keycard is free.", "It lies on the counter, under the two names.", "Take the keycard, then walk straight back to the elevator."] },
  rooms(ctx, middle, end) {
    const { scope, riddleRng } = ctx;
    const { flowers, ropes, letters } = CONFIG.suite;

    // The kitchen: whatever fell in the pots, from light to heavy.
    const dinner = pick(riddleRng, DINNERS);
    const order = spell(riddleRng, dinner);
    const said = (picture: Picture): string => `the ${nameOf(picture)}`;
    const facts = describeOrder(riddleRng, order, {
      before: (a, b) => `On the scale, ${said(b)} went down and ${said(a)} went up.`,
      middle: (a) => `The ${nameOf(a)} is neither the lightest nor the heaviest.`,
      beside: (a, b) => `The ${nameOf(a)} and ${said(b)} weigh almost the same. Nothing fits in between.`,
      oneBetween: (a, b) => `Exactly one thing's weight is between ${said(a)} and ${said(b)}.`,
    });
    furnishKitchen(scope, middle(0));
    // Every pot says what is in it, so nobody has to guess what a picture is called.
    const plates = order.map((_, i) => new TextPanel(scope, "plate", { width: 0.6, height: 0.19, size: 0.62, background: "#f7efd8", frame: "#8a5a3c", ...at(onRight(3.97, middle(0) + ((order.length - 1) / 2 - i) * 1.2, 1)) }));
    const kitchen = rowRoom(ctx, middle(0), order, facts, {
      title: "The kitchen", clue: "Things keep falling in the soup. One to a pot, lightest first.",
      heading: "Nothing here weighs what it should. Left is lightest:", after: "Every pot knows its name. The wall goes to wash its hands.",
      where: "Things lie on the table on the left. Put one in each pot on the right, lightest at the left end.",
      hints: ["Your notebook says what is lighter than what.", `The ${nameOf(order[0]!)} is the lightest.`, fromTheLeft(order)],
    }, { x: 4.3, wood: "#8a5a3c", wrong: "The lids rattle. Something is in the wrong pot.", place: (z) => stove(scope, z), named: (i, name) => plates[i]!.set(name, "#3a2a1c") });

    // The greenhouse: colors that grow inside sentences.
    const colors = shuffled(riddleRng, Object.keys(HIDDEN));
    const thirsty = colors.slice(0, flowers.thirsty);
    const shown = colors[flowers.bench]!;
    const diary = thirsty.map((color, i) => `${DAYS[i]}: ${pick(riddleRng, HIDDEN[color]!)}`);
    const away = Math.floor(riddleRng() * diary.length);
    wallText(ctx, onLeft(-HALF, middle(0) + 2.6, 1.6), `Fell out of a diary\n${diary[away]}`, 1.35, 0.8, 0.15);
    wallText(ctx, onRight(HALF, middle(1), 1.65), `LAST WEEK, SOMEBODY SOLVED THIS ONE\n${showColor(HIDDEN[shown]![0]!, shown)}\nThat day, the *${shown}* one was thirsty.`, 3.4, 1.35, 0.14);
    const bench = shuffled(riddleRng, colors.slice(0, flowers.bench));
    for (const [x, z] of [[4.2, middle(1) - 2.7], [4.4, middle(1) + 2.6], [3.5, middle(1) + 2.9], [-3.6, middle(1) + 3], [-3.5, middle(1) - 3], [3.3, middle(1) - 3]] as const) plant(scope, { x, z });
    for (const z of [-2, 0, 2]) garland(scope, [-HALF, middle(1) + z], [HALF, middle(1) + z], HEIGHT - 0.1, ["#6fae6a", "#4f9a52", "#8fc27a"], 30);
    const garden = chamber(flowerBed(ctx, middle(1), bench, thirsty), {
      title: "The diary", clue: "Colors grow between the words. Water only the flowers in the diary.", heading: "A gardener's diary. One flower a day:",
      lines: [...diary.filter((_, i) => i !== away), "One more page blew into the kitchen."], after: "One flower opens, and yawns. The wall wilts.",
      where: "The flowers on the left. Each page of the diary hides a color. The right wall shows how. Any order will do.",
      hints: ["The sign on the right wall shows where a color can hide.", "Skip the spaces. Read the letters straight through, from word to word.", `Water these: ${thirsty.join(", ")}.`],
    });

    // Backstage: a rope for every pair.
    const pictures = shuffled(riddleRng, PROPS);
    const made = makeRopes(riddleRng, ropes.size, ropes.many);
    const lines = new Ropes(ctx, ropes.size, made, pictures, { at: onLeft(-HALF, middle(2), 1.6), cell: ropes.cell });
    hangRules(ctx, middle(2), ROPE_RULES, (at) => new Ropes(ctx, 4, makeRopes(makeRng("one that is done"), 4, 3), pictures, { at, cell: 0.36, solved: true }));
    // Sandbags and ropes nobody should pull, up where nobody can.
    for (const x of [-3.2, -1.6, 1.6, 3.2]) {
      const z = middle(2) + 2.9;
      scope.round({ x, z, minY: 2.35, maxY: HEIGHT, low: 0.02, high: 0.02 }, "#cbb58a", 0, 6);
      scope.round({ x, z, minY: 1.98, maxY: 2.3, low: 0.17, high: 0.12 }, "#a8895a");
      scope.round({ x, z, minY: 2.3, maxY: 2.38, low: 0.05, high: 0.09 }, "#cbb58a");
    }
    const backstage = chamber(lines, {
      title: "Backstage", clue: "Tie each pair together. Leave no gaps, or something falls.", heading: "The other wall has one that is done.", lines: ROPE_RULES, after: "Not a knot in sight. The wall takes a bow and drops.",
      where: "The board on the left wall. Press a picture, then square after square to its twin.",
      hints: ["Start with a pair along the edge. Edges leave fewer ways to go.", `The ${nameOf(pictures[0]!)}'s rope covers ${made[0]!.length} squares, both ends included.`, `Squares for each: ${made.map((rope, i) => `${nameOf(pictures[i]!)} ${rope.length}`).join(", ")}.`],
    });

    // The stage: light all of it.
    const { lamps: size, share, cell } = CONFIG.between;
    const spots = new LampBoard(ctx, { half: HALF, z: middle(3), size, share, cell, fits: (many) => many in SHOWS });
    const on = spots.puzzle.lamps.flatMap((lamp, i) => (lamp ? [i] : []));
    const place = (i: number): string => `row ${Math.floor(i / size) + 1}, square ${(i % size) + 1}`;
    for (const room of [3, 4]) chandelier(scope, { x: 0, z: middle(room) - 1.7 }, HEIGHT, "#d9a441", "#ffe6a8", 0.4);
    const stage = chamber(spots, {
      title: "The spotlights", clue: "Light the whole stage. No star may shine on another.", heading: "The other wall has one that is done.", lines: LAMP_RULES, after: "Lights. The wall forgets its lines and leaves.",
      where: "The board on the left wall. Put lamps where they light everything, and none lights another.",
      hints: ["Begin next to the numbers. A 0 means no lamps beside it.", `It takes ${on.length} lamps. One goes in ${place(on[0]!)}.`, `Two more: ${place(on[1]!)}, and ${place(on[2]!)}.`],
    });

    // A red carpet from backstage to the stage, seats along the wall, and curtains that never quite close.
    scope.detail({ minX: -1.1, maxX: 1.1, minY: 0, maxY: 0.006, minZ: middle(2) - 3.4, maxZ: end - 0.7 }, "#d9a441", 0, "u");
    scope.detail({ minX: -1, maxX: 1, minY: 0, maxY: 0.01, minZ: middle(2) - 3.4, maxZ: end - 0.7 }, "#a83a38", 0, "u");
    for (const room of [3, 4]) {
      seats(scope, middle(room));
      for (const side of [-1, 1]) for (let i = 0; i < 4; i++) {
        const x = side * (HALF - 0.1 - i * 0.16);
        const z = room * 7 + 0.12;
        scope.detail({ minX: x - 0.07, maxX: x + 0.07, minY: 0.05, maxY: HEIGHT, minZ: z, maxZ: z + (i % 2 ? 0.1 : 0.16) }, i % 2 ? "#8f2f2a" : "#b0413a", 0.08);
      }
    }

    // Opening night: one name from the kitchen, and one from the stage.
    const show = pick(riddleRng, SHOWS[on.length]!);
    const { walls } = spots.puzzle;
    const written = walls.map((wall, i) => (wall === "wall" ? "" : wall !== null ? String(wall) : on.includes(i) ? show[on.indexOf(i)]! : pick(riddleRng, [..."BCDHKLMNPR"])));
    const kinds = [...new Set(written)].sort();
    const seat = onLeft(-HALF, middle(4), 1.5);
    // The same walls and numbers in the same places, so it can only be the same stage.
    new WallGrid(ctx, {
      at: seat, columns: size, rows: size, cell, start: written.map((text) => kinds.indexOf(text)),
      faces: kinds.map((text) => (text ? { color: /\d/.test(text) ? "#e8dcc0" : "#93a4b1", mark: { text } } : { color: "#17120e", glow: 0 })),
    });
    wallText(ctx, beside(seat, 0, 1.24), "THE SAME STAGE, LIGHTS OUT", 2.4, 0.26, 0.5);
    wallText(ctx, beside(seat, 2.35, 0.1), "Stand where\nthe lamps\nstood.", 1.2, 0.9, 0.2);
    wallText(ctx, onRight(HALF, middle(4), 1.6), "ON THE MENU\n*S*oup\n*O*lives\n*F*ish\n*A*pples\nThe chef calls that a *SOFA*.", 2, 1.7, 0.115);
    for (const x of [-4.75, 4.75]) for (let i = 0; i < 3; i++) scope.detail({ minX: x - 0.24 + i * 0.16, maxX: x - 0.09 + i * 0.16, minY: 0.05, maxY: HEIGHT - 0.05, minZ: end - (i % 2 ? 0.16 : 0.24), maxZ: end }, i % 2 ? "#8f2f2a" : "#b0413a", 0.08);
    scope.detail({ minX: -HALF, maxX: HALF, minY: HEIGHT - 0.3, maxY: HEIGHT, minZ: end - 0.3, maxZ: end }, "#d9a441", 0.15);
    const [left, right] = [-2.6, 0.3 + show.length * 0.23];
    wallText(ctx, onFar(left, end, 2.36), "DINNER", 1, 0.26, 0.6);
    wallText(ctx, onFar(right, end, 2.36), "AND A SHOW", 1.5, 0.26, 0.6);
    const wheels = (word: string): string[][] => makeWheels(riddleRng, word, "ABCDEGHIKLMNOPRSTUY", letters);
    const names = both(ctx, [new WordLock(ctx, overCard(end, left), dinner, wheels(dinner)), new WordLock(ctx, overCard(end, right), show, wheels(show))], "One name is up in lights. One to go.");
    const night = chamber(names, {
      title: "Opening night", clue: "Dinner and a show. You already made one, and lit the other.",
      heading: "Two names go over the door.", lines: ["Dinner: read the names on the pots as the chef reads his menu.", "The show: the lamps stood on the right letters.", "Read those the way you read a page."], after: "Two names in lights. The audience goes wild, quietly.",
      where: "Dinner is in the five pots, like the menu on the right. The show is under the lamps, on the left.",
      hints: ["Read the menu's first letters. Then do the same with the pots.", `Dinner is ${dinner}, from how each thing in the pots begins.`, `Dinner is ${dinner}. The show is ${show}.`],
    });
    return [kitchen, garden, backstage, stage, night];
  },
});
