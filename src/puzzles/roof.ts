import { pick, type Rng } from "../core/rng";
import type { Picture } from "./art";
import { shuffled } from "./card-choice";

/** What each direction is known for. */
export const COMPASS = {
  north: ["polar bears", "where Santa works"],
  east: ["the sunrise", "where mornings come from"],
  south: ["penguins", "the bottom of the globe"],
  west: ["the sunset", "where evenings go"],
} as const;
export type Direction = keyof typeof COMPASS;
export const DIRECTIONS = Object.keys(COMPASS) as Direction[];

export const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII"] as const;

/** Things up there that a word can name. Each is four letters, and no two are alike. */
export const SEARCHED = ["LAMP", "VENT", "TANK", "DISH"] as const;
const LETTERS = [...new Set(SEARCHED.join(""))].sort();
const SIGNS: readonly Picture[] = ["moon", "star", "bolt", "heart", "eye", "key", "crab", "hat", "bone", "mug", "balloon", "fish", "egg", "saw"];

/** A picture for every letter, new for every run. */
export function makeCode(rng: Rng): { readonly letter: string; readonly sign: Picture }[] {
  const signs = shuffled(rng, SIGNS);
  return LETTERS.map((letter, i) => ({ letter, sign: signs[i]! }));
}

/** Kinds of things, for the stepping tiles, and the kinds somebody could mix them up with. */
export const KINDS: readonly { readonly name: string; readonly things: readonly Picture[]; readonly unlike: readonly number[] }[] = [
  { name: "things you wear", things: ["hat", "scarf", "tie", "glasses", "shoe"], unlike: [1, 2, 3, 4] },
  { name: "things that are alive", things: ["fish", "crab", "frog", "giraffe", "ostrich"], unlike: [0, 2] },
  { name: "tools", things: ["hammer", "saw", "scissors", "ladder", "needle"], unlike: [0, 1, 3, 4] },
  { name: "things you eat", things: ["apple", "beans", "gingerbread", "egg"], unlike: [0, 2, 4] },
  { name: "chess pieces", things: ["king", "queen", "rook", "bishop", "knight", "pawn"], unlike: [0, 2, 3] },
];
export const ROWS = 4;
export const COLUMNS = 3;

/** Four rows of three tiles, with one right tile in each. */
export function makeTiles(rng: Rng): { readonly name: string; readonly right: readonly number[]; readonly tiles: readonly Picture[] } {
  const { name, things, unlike } = pick(rng, KINDS);
  const good = shuffled(rng, things).slice(0, ROWS);
  const bad = shuffled(rng, unlike.flatMap((i) => KINDS[i]!.things)).slice(0, ROWS * (COLUMNS - 1));
  const right = good.map(() => Math.floor(rng() * COLUMNS));
  return { name, right, tiles: good.flatMap((one, row) => Array.from({ length: COLUMNS }, (_, col) => (col === right[row] ? one : bad.pop()!))) };
}

const WEIGHED: readonly Picture[] = ["brick", "apple", "teddy", "book", "bottle", "shoe", "mug", "bone", "candle"];

/** Four things, lightest first, and three scales that prove it. */
export function makeScales(rng: Rng): { readonly order: readonly Picture[]; readonly scales: readonly { readonly left: Picture; readonly right: Picture; readonly heavier: "left" | "right" }[] } {
  const order = shuffled(rng, WEIGHED).slice(0, 4);
  const scales = shuffled(rng, [0, 1, 2]).map((i) => {
    const [light, heavy] = [order[i]!, order[i + 1]!];
    return rng() < 0.5 ? { left: light, right: heavy, heavier: "right" as const } : { left: heavy, right: light, heavier: "left" as const };
  });
  return { order, scales };
}

/** Four letters over the gate, each as something that starts with it. */
export const WORDS = ["CLUE", "LUCK", "GATE", "CAKE", "GAME", "BLUE", "TEAM", "LAKE", "BELT"] as const;
export const STARTS: Readonly<Record<string, readonly Picture[]>> = {
  A: ["apple"], B: ["book", "balloon", "bottle"], C: ["clock", "candle", "crab"], E: ["egg"], G: ["giraffe", "glasses"], H: ["hat", "hammer"],
  K: ["key"], L: ["ladder"], M: ["moon"], T: ["tie"], U: ["umbrella"],
};
/** How many letters each dial can show. */
const ON_DIAL = 6;

export function makeWord(rng: Rng): { readonly word: string; readonly pictures: readonly Picture[]; readonly dials: readonly (readonly string[])[] } {
  const word = pick(rng, WORDS);
  const all = Object.keys(STARTS);
  return {
    word,
    pictures: [...word].map((letter) => pick(rng, STARTS[letter]!)),
    dials: [...word].map((letter) => [letter, ...shuffled(rng, all.filter((other) => other !== letter)).slice(0, ON_DIAL - 1)].sort()),
  };
}
