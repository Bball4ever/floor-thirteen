import { pick, type Rng } from "../core/rng";
import { shuffled } from "./card-choice";

/** A short question with a number for an answer. */
export interface Teaser {
  readonly kind: string;
  readonly question: string;
  readonly answer: number;
  /** Four numbers, one of them right. */
  readonly choices: readonly number[];
}

type Draft = { question: string; answer: number; /** What someone in a hurry would say. */ traps?: readonly number[] };

const ROUND: Record<string, number> = { "0": 1, "4": 1, "6": 1, "8": 2, "9": 1 };
/** How many closed loops there are in how a number is written. */
export const loops = (text: string): number => [...text].reduce((sum, digit) => sum + (ROUND[digit] ?? 0), 0);

const WORDS = ["towel", "elevator", "lobby", "pillow", "keycard", "mannequin", "balcony", "minibar", "housekeeping", "bell"] as const;
const LETTERS = "ABCDEFGHIJ";

const KINDS: Readonly<Record<string, (some: (least: number, most: number) => number, rng: Rng) => Draft>> = {
  steps(some) {
    const [first, step] = [some(1, 6), some(2, 4)];
    const row = [0, 1, 2, 3, 4, 5].map((n) => first + n * step + (n * (n - 1)) / 2);
    return { question: `${row.slice(0, 5).join(", ")}, ?`, answer: row[5]!, traps: [row[4]! + step + 3, row[5]! + 1] };
  },
  braid(some) {
    const [up, down, by] = [some(1, 5), some(12, 18), some(2, 3)];
    return { question: `${[up, down, up + by, down - 1, up + 2 * by, down - 2].join(", ")}, ?`, answer: up + 3 * by, traps: [down - 3, up + 2 * by + 1] };
  },
  family(some) {
    const row = [some(1, 4), some(2, 6)];
    while (row.length < 6) row.push(row.at(-1)! + row.at(-2)!);
    return { question: `${row.slice(0, 5).join(", ")}, ?`, answer: row[5]!, traps: [row[4]! * 2, row[4]! + row[4]! - row[3]!] };
  },
  almost(some) {
    const row = [some(3, 9)];
    while (row.length < 5) row.push(row.at(-1)! * 2 - 1);
    return { question: `${row.slice(0, 4).join(", ")}, ?`, answer: row[4]!, traps: [row[3]! * 2, row[4]! - 2] };
  },
  spelling(_, rng) {
    const [a, b, c] = shuffled(rng, WORDS) as [string, string, string];
    return { question: `${a} = ${a.length}, ${b} = ${b.length}, so ${c} = ?`, answer: c.length, traps: [c.length + 1, c.length - 1] };
  },
  alphabet(some) {
    const of = (n: number): string => LETTERS[n - 1]!;
    const [a, b, c, d] = [some(1, 4), some(2, 5), some(5, 9), some(6, 10)];
    return { question: `${of(a)} + ${of(b)} = ${a + b}, so ${of(c)} + ${of(d)} = ?`, answer: c + d, traps: [c + d - 1, c + d + 1] };
  },
  midnight(some) {
    const [a, b, c, d] = [some(8, 11), some(5, 8), some(7, 11), some(6, 11)];
    const later = (from: number, hours: number): number => ((from + hours - 1) % 12) + 1;
    return { question: `${a} + ${b} = ${later(a, b)}. Ask a clock. So ${c} + ${d} = ?`, answer: later(c, d), traps: [c + d, later(c, d) + 1] };
  },
  loops(some) {
    const [a, b, c] = [some(60, 99), some(11, 59), some(600, 999)].map(String) as [string, string, string];
    return { question: `${a} = ${loops(a)}, ${b} = ${loops(b)}, 88 = 4, so ${c} = ?`, answer: loops(c), traps: [Number(c[0]), loops(c) + 1] };
  },
  hats(some) {
    const [many, hat, shoe] = [some(2, 4), some(3, 9), some(2, 9)];
    return { question: `${many} hats cost ${many * hat}. A hat and a shoe cost ${hat + shoe}. One shoe?`, answer: shoe, traps: [hat, hat + shoe] };
  },
  handshakes(some) {
    const many = some(4, 7);
    return { question: `${many} guests all shake hands, once with each other. How many handshakes?`, answer: (many * (many - 1)) / 2, traps: [many * (many - 1), many] };
  },
  floors(some) {
    const [from, to, each] = [some(1, 3), some(6, 9), some(2, 5)];
    return { question: `Each flight has ${each} steps. How many steps from floor ${from} to floor ${to}?`, answer: (to - from) * each, traps: [(to - from + 1) * each, to * each] };
  },
  drawer(some) {
    const colors = some(3, 6);
    return { question: `A dark drawer has socks in ${colors} colors. Fewest to be sure of a pair?`, answer: colors + 1, traps: [2, colors * 2] };
  },
};
export const TEASER_KINDS = Object.keys(KINDS);

export function makeTeaser(rng: Rng, kind = pick(rng, TEASER_KINDS)): Teaser {
  const some = (least: number, most: number): number => least + Math.floor(rng() * (most - least + 1));
  const { question, answer, traps = [] } = KINDS[kind]!(some, rng);
  const choices = [answer];
  const near = [2, 3, -2, 4, 5].map((by) => answer + by);
  for (const one of [...traps, ...near]) if (choices.length < 4 && one >= 0 && !choices.includes(one)) choices.push(one);
  return { kind, question, answer, choices: shuffled(rng, choices) };
}
