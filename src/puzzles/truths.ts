import { pick, type Rng } from "../core/rng";
import { shuffled } from "./card-choice";

/** What one sign says. It is about where the thing is, or about another sign. */
interface Said {
  readonly text: string;
  /** Is it true, if the thing is behind number `at`? */
  holds(at: number, others: readonly Said[]): boolean;
  /** The sign this one talks about. */
  readonly about?: number;
}

export interface Truths {
  /** Where the thing is. */
  readonly at: number;
  readonly signs: readonly string[];
  /** Every place that fits what is known about the signs. Only one does. */
  readonly fits: readonly number[];
}

/** Signs of which exactly so many are true, and only one place that fits. */
export function makeTruths(rng: Rng, many: number, honest: number, /** "slot 2" */ place: (i: number) => string, thing: string): Truths {
  const every = Array.from({ length: many }, (_, i) => i);
  for (;;) {
    const signs = every.map((own): Said => {
      const others = shuffled(rng, every.filter((i) => i !== own));
      const [a, b] = [others[0]!, others[1]!];
      const [low, high] = [Math.min(a, b), Math.max(a, b)];
      return pick(rng, [
        { text: `${thing} is here.`, holds: (at: number) => at === own },
        { text: `${thing} is not here.`, holds: (at: number) => at !== own },
        { text: `${thing} is in ${place(a)}.`, holds: (at: number) => at === a },
        { text: `${thing} is not in ${place(a)}.`, holds: (at: number) => at !== a },
        { text: `It's in ${place(low)} or ${place(high)}.`, holds: (at: number) => at === low || at === high },
        ...(many > 3 ? [
          { text: `The sign on ${place(a)} is true.`, about: a, holds: (at: number, all: readonly Said[]) => all[a]!.holds(at, all) },
          { text: `The sign on ${place(a)} is false.`, about: a, holds: (at: number, all: readonly Said[]) => !all[a]!.holds(at, all) },
        ] : []),
      ]);
    });
    // Signs about signs about signs only make a headache.
    if (signs.some(({ about }) => about !== undefined && signs[about]!.about !== undefined)) continue;
    if (new Set(signs.map(({ text }) => text)).size < Math.min(many, 3)) continue;
    const fits = every.filter((at) => signs.filter((sign) => sign.holds(at, signs)).length === honest);
    if (fits.length === 1) return { at: fits[0]!, signs: signs.map(({ text }) => text), fits };
  }
}

/** Letters moved along the alphabet. */
export const shiftWord = (word: string, by: number): string => [...word].map((letter) => String.fromCharCode(((letter.charCodeAt(0) - 65 + by + 26) % 26) + 65)).join("");

/** Colors that grow inside sentences. Each sentence hides one, and only one. */
export const HIDDEN: Readonly<Record<string, readonly string[]>> = {
  pink: ["Never step in kindling after dark.", "Nobody should jump in kindly."],
  gold: ["The big old leaves go first.", "Nobody loves my big old fern."],
  green: ["Every morning, the fog re-enters.", "The fog re-enters through the roof."],
  orange: ["Mind the wet floor, Angela.", "One more door, Angela, then lunch."],
  white: ["Now hit each pot, very gently.", "Dig a hole, now, hit every root."],
  brown: ["Please scrub row nine again.", "The shrub, row nine, is humming."],
  black: ["Even the crab lacks a hat.", "One more crab lacks company."],
  plum: ["Please stop lumping the soil.", "They won't stop lumping it all together."],
};
export const hides = (line: string): string[] => Object.keys(HIDDEN).filter((color) => line.toLowerCase().replace(/[^a-z]/g, "").includes(color));

/** What time it is: which numbers the short hand and the long hand point at. */
export interface Time {
  readonly short: number;
  readonly long: number;
}
interface TimeFact {
  readonly text: string;
  holds(time: Time): boolean;
}
const TIME_FACTS: readonly TimeFact[] = [
  { text: "Both hands point at even numbers.", holds: ({ short, long }) => short % 2 === 0 && long % 2 === 0 },
  { text: "Neither hand points at an even number.", holds: ({ short, long }) => short % 2 === 1 && long % 2 === 1 },
  { text: "The hands make a straight line across the clock.", holds: ({ short, long }) => Math.abs(short - long) === 6 },
  { text: "The hands make the corner of a square.", holds: ({ short, long }) => [3, 9].includes(Math.abs(short - long)) },
  { text: "The hands point at numbers right beside each other.", holds: ({ short, long }) => [1, 11].includes(Math.abs(short - long)) },
  { text: "The long hand's number is the bigger one.", holds: ({ short, long }) => long > short },
  { text: "The short hand's number is the bigger one.", holds: ({ short, long }) => short > long },
  { text: "One hand is twice the other.", holds: ({ short, long }) => short === long * 2 || long === short * 2 },
  { text: "The long hand's number takes two digits to write.", holds: ({ long }) => long > 9 },
  { text: "The short hand's number takes two digits to write.", holds: ({ short }) => short > 9 },
  { text: "The long hand is somewhere on the right half.", holds: ({ long }) => long > 0 && long < 6 },
  { text: "The long hand is somewhere on the left half.", holds: ({ long }) => long > 6 && long < 12 },
  { text: "The short hand is somewhere on the right half.", holds: ({ short }) => short > 0 && short < 6 },
  { text: "The short hand is somewhere on the left half.", holds: ({ short }) => short > 6 && short < 12 },
  { text: "The short hand never got past the 4.", holds: ({ short }) => short <= 4 },
  { text: "The long hand is past the 7.", holds: ({ long }) => long > 7 },
  { text: "Neither hand points at the 12.", holds: ({ short, long }) => short !== 12 && long !== 12 },
  { text: "The two numbers add up to 12.", holds: ({ short, long }) => short + long === 12 },
];
export const TIMES: readonly Time[] = Array.from({ length: 144 }, (_, i) => ({ short: Math.floor(i / 12) + 1, long: (i % 12) + 1 }));
export const timesThatFit = (lines: readonly string[]): Time[] => TIMES.filter((time) => lines.every((line) => TIME_FACTS.find(({ text }) => text === line)!.holds(time)));

/** A time, and just enough about it to be sure. Every line is needed. */
export function makeTime(rng: Rng, many: number): { time: Time; lines: string[] } {
  for (;;) {
    const time = pick(rng, TIMES);
    let lines: string[] = [];
    let left = TIMES.length;
    for (const { text } of shuffled(rng, TIME_FACTS.filter((fact) => fact.holds(time)))) {
      const fewer = timesThatFit([...lines, text]).length;
      if (fewer === left) continue;
      [lines, left] = [[...lines, text], fewer];
      if (left === 1) break;
    }
    for (const line of [...lines]) {
      const without = lines.filter((one) => one !== line);
      if (timesThatFit(without).length === 1) lines = without;
    }
    if (timesThatFit(lines).length === 1 && lines.length === many) return { time, lines };
  }
}

/** Clocks a quarter turn at a time, and levers that move several of them at once. */
export interface Levers {
  /** Which clocks each lever moves. */
  readonly moves: readonly (readonly number[])[];
  /** Quarter turns past 12. */
  readonly start: readonly number[];
  /** How often to pull each lever. */
  readonly pulls: readonly number[];
}

export function makeLevers(rng: Rng, many: number): Levers {
  const every = Array.from({ length: many }, (_, i) => i);
  for (;;) {
    const moves = every.map(() => shuffled(rng, every).slice(0, 2 + Math.floor(rng() * 2)).sort((a, b) => a - b));
    if (new Set(moves.map(String)).size < many || every.some((clock) => !moves.some((some) => some.includes(clock)))) continue;
    const after = (pulls: readonly number[]): number[] => every.map((clock) => moves.reduce((sum, some, lever) => sum + (some.includes(clock) ? pulls[lever]! : 0), 0) % 4);
    // Only one way to get there, however long somebody pulls.
    let ways = 0;
    for (let n = 1; n < 4 ** many; n++) if (after(every.map((i) => Math.floor(n / 4 ** i) % 4)).every((turn) => turn === 0)) ways++;
    if (ways) continue;
    const pulls = every.map(() => Math.floor(rng() * 4));
    const start = after(pulls).map((turn) => (4 - turn) % 4);
    if (pulls.filter(Boolean).length < many - 1 || start.filter(Boolean).length < many - 1) continue;
    return { moves, start, pulls };
  }
}
