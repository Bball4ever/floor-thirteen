import { pick, type Rng } from "../core/rng";
import type { Mark, Picture } from "./art";
import { shuffled } from "./card-choice";

/** Something the last guest started, with one piece missing. */
export interface Half {
  /** On the paper, in big letters. */
  readonly text: string;
  /** Pictures in a row under it, if it has any. */
  readonly row: readonly Picture[];
  /** In plain words, for the notebook. */
  readonly question: string;
  /** Four pieces, one of which fits. */
  readonly choices: readonly { readonly mark: Mark; readonly name: string }[];
  readonly right: number;
}

const letter = (text: string) => ({ mark: { text }, name: text });
const drawn = (picture: Picture) => ({ mark: { picture }, name: `the ${picture}` });
const LETTERS = { note: "Which letter is missing?", vowels: ["A", "E", "I", "O"] } as const;
/** Only one of the four letters makes a word. */
export const GAPS = [
  { text: "HOT_L", fits: "E" }, { text: "BALL_ON", fits: "O" }, { text: "ELEV_TOR", fits: "A" }, { text: "PUZZL_", fits: "E" }, { text: "P_CTURE", fits: "I" },
] as const;
/** The first letters spell something in the pictures below. */
export const FIRSTS: readonly { readonly text: string; readonly picture: Picture }[] = [
  { text: "Keep\nEvery\nYellow", picture: "key" }, { text: "Hide\nAll\nTowels", picture: "hat" }, { text: "Move\nUpstairs,\nGuest", picture: "mug" }, { text: "Every\nGuest\nGiggles", picture: "egg" },
];
const ROW: readonly Picture[] = ["key", "moon", "hat", "mug", "star", "candle", "heart", "book"];
/** The same few pictures over and over: which of them comes in each place. */
export const PATTERNS = [[0, 1, 0, 1, 0, 1], [0, 1, 2, 0, 1, 2], [0, 0, 1, 0, 0, 1], [0, 1, 1, 0, 1, 1]] as const;
/** Every way to win at noughts and crosses. */
export const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]] as const;

/** Two crosses and three noughts, and four gaps with numbers. Only one of them wins for the crosses. */
export function makeBoard(rng: Rng): { readonly cells: readonly string[]; readonly win: number } {
  for (;;) {
    const cells = shuffled(rng, ["X", "X", "O", "O", "O", "", "", "", ""]);
    const wins = (at: number): boolean => LINES.some((line) => (line as readonly number[]).includes(at) && line.every((i) => i === at || cells[i] === "X"));
    const gaps = cells.flatMap((one, i) => (one ? [] : [i]));
    if (LINES.some((line) => line.every((i) => cells[i] === "O")) || gaps.filter(wins).length !== 1) continue;
    return { cells: cells.map((one, i) => one || String(gaps.indexOf(i) + 1)), win: gaps.findIndex(wins) };
  }
}

/** Each run has one of every kind, in this order. */
const KINDS: readonly ((rng: Rng) => Half)[] = [
  (rng) => {
    const { text, fits } = pick(rng, GAPS);
    return { text, row: [], question: LETTERS.note, choices: LETTERS.vowels.map(letter), right: LETTERS.vowels.indexOf(fits) };
  },
  (rng) => {
    const things = shuffled(rng, ROW).slice(0, 4);
    const row = pick(rng, PATTERNS).map((i) => things[i]!);
    const choices = shuffled(rng, things);
    return { text: "", row: row.slice(0, 5), question: "What comes next in the row?", choices: choices.map(drawn), right: choices.indexOf(row[5]!) };
  },
  (rng) => {
    const { cells, win } = makeBoard(rng);
    return {
      text: [0, 3, 6].map((from) => cells.slice(from, from + 3).join("  ")).join("\n"), row: [],
      question: "It's X's turn. Which number wins?", choices: ["1", "2", "3", "4"].map(letter), right: win,
    };
  },
  (rng) => {
    const { text, picture } = pick(rng, FIRSTS);
    const choices = shuffled(rng, FIRSTS.map((one) => one.picture));
    return { text, row: [], question: "Only the first letters count.", choices: choices.map(drawn), right: choices.indexOf(picture) };
  },
];
export const HALVES = KINDS.length;

export const makeHalf = (rng: Rng, which: number): Half => KINDS[which % KINDS.length]!(rng);
