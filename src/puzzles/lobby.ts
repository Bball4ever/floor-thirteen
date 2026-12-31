import { pick, type Rng } from "../core/rng";

/** What can be counted in the lobby. Both lobbies have the same number of each. */
export const COUNTED = {
  lamps: { count: 6, text: "that hangs and glows" },
  plants: { count: 4, text: "in a pot that drinks and grows" },
  keys: { count: 4, text: "with teeth but no nose" },
  chairs: { count: 2, text: "that seats you and your woes" },
} as const;

const TAILS = ["", "And one for me, as everyone knows.", "And two for me, as everyone knows."] as const;

export interface BellVerse {
  readonly lines: readonly string[];
  readonly rings: number;
}

/** A verse in the guest book that says how many times to ring, for anyone who looks around. */
export function makeBellVerse(rng: Rng, most: number): BellVerse {
  const things = Object.values(COUNTED);
  const all = things.flatMap((one) =>
    things.filter((two) => two !== one).flatMap((two) =>
      [1, -1].flatMap((sign) =>
        TAILS.map((tail, extra) => ({
          lines: [`Ring once for each ${one.text},`, `${sign > 0 ? "and once for each" : "but skip one for each"} ${two.text}.`, ...(tail ? [tail] : [])],
          rings: one.count + sign * two.count + extra,
        })),
      ),
    ),
  );
  // The number first, so that no answer is likelier than another.
  const rings = pick(rng, [...new Set(all.map((verse) => verse.rings))].filter((n) => n > 1 && n <= most));
  return pick(rng, all.filter((verse) => verse.rings === rings));
}

export interface ClockNotes {
  readonly lines: readonly string[];
  /** 1 to 12. */
  readonly hour: number;
}

const HOURS = ["one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"] as const;
const onTheClock = (hour: number): number => ((((hour - 1) % 12) + 12) % 12) + 1;
const EVENTS = ["The kitchen opens", "Breakfast is served", "The pool is drained", "The piano starts", "Dinner is served", "The lights go down"] as const;

/** Yesterday's paper. Only one line has a time in it, and the others hang off each other. */
export function makeClockNotes(rng: Rng): ClockNotes {
  const start = 1 + Math.floor(rng() * 12);
  const events = [...EVENTS];
  const take = (): string => events.splice(Math.floor(rng() * events.length), 1)[0]!;
  const step = (from: string, at: number): { name: string; at: number; line: string } => {
    const name = take();
    const away = 1 + Math.floor(rng() * 5);
    const after = rng() < 0.5;
    return { name, at: at + (after ? away : -away), line: `${name} ${HOURS[away - 1]} ${away === 1 ? "hour" : "hours"} ${after ? "after" : "before"} ${from[0]!.toLowerCase()}${from.slice(1)}.` };
  };
  const first = take();
  const second = step(first, start);
  const third = step(second.name, second.at);
  const lines = [`${first} at ${HOURS[start - 1]}.`, second.line, third.line];
  // The first line says where to start, so it doesn't get to be first.
  const mixed = [lines[2]!, ...(rng() < 0.5 ? [lines[0]!, lines[1]!] : [lines[1]!, lines[0]!])];
  return { lines: [...mixed, `This clock stopped when ${third.name[0]!.toLowerCase()}${third.name.slice(1)}.`], hour: onTheClock(third.at) };
}

/** Flipping a switch changes its own bulb and the ones beside it. */
export function flip(bulbs: readonly boolean[], at: number): boolean[] {
  return bulbs.map((lit, i) => (Math.abs(i - at) <= 1 ? !lit : lit));
}

/** The fewest switches that light every bulb. */
export function solveBulbs(bulbs: readonly boolean[]): number[] | null {
  let best: number[] | null = null;
  for (let set = 0; set < 1 << bulbs.length; set++) {
    const presses = bulbs.flatMap((_, i) => (set & (1 << i) ? [i] : []));
    if (best && presses.length >= best.length) continue;
    if (presses.reduce<readonly boolean[]>(flip, bulbs).every(Boolean)) best = presses;
  }
  return best;
}

/** Some lit, some not. Never fewer than three switches away from working. */
export function makeBulbs(rng: Rng, count: number): boolean[] {
  for (;;) {
    let bulbs: boolean[] = Array.from({ length: count }, () => true);
    for (let i = 0; i < count; i++) if (rng() < 0.5) bulbs = flip(bulbs, i);
    if ((solveBulbs(bulbs)?.length ?? 0) >= 3) return bulbs;
  }
}

export const KEYS = [
  { name: "red", color: "#b0413a" },
  { name: "blue", color: "#3a5a9a" },
  { name: "green", color: "#4a7a45" },
  { name: "yellow", color: "#d9a62e" },
] as const;
export type KeyColor = (typeof KEYS)[number]["name"];

export interface KeyNote {
  readonly text: string;
  fits(order: readonly KeyColor[]): boolean;
}

export interface KeyOrder {
  readonly order: readonly KeyColor[];
  readonly notes: readonly KeyNote[];
}

function orders(keys: readonly KeyColor[]): KeyColor[][] {
  return keys.length < 2 ? [[...keys]] : keys.flatMap((key) => orders(keys.filter((one) => one !== key)).map((rest) => [key, ...rest]));
}

const NAMES = KEYS.map(({ name }) => name);
export const EVERY_ORDER: readonly (readonly KeyColor[])[] = orders(NAMES);
const capital = (text: string): string => text[0]!.toUpperCase() + text.slice(1);

const NOTES: readonly KeyNote[] = NAMES.flatMap((a) => [
  { text: `${capital(a)} doesn't go first.`, fits: (order: readonly KeyColor[]) => order[0] !== a },
  { text: `${capital(a)} doesn't go last.`, fits: (order: readonly KeyColor[]) => order.at(-1) !== a },
  ...NAMES.filter((b) => b !== a).flatMap((b) => [
    { text: `${capital(a)} turns some time after ${b}.`, fits: (order: readonly KeyColor[]) => order.indexOf(a) > order.indexOf(b) },
    { text: `${capital(a)} turns right after ${b}.`, fits: (order: readonly KeyColor[]) => order.indexOf(a) === order.indexOf(b) + 1 },
    { text: `${capital(a)} and ${b} never go one after the other.`, fits: (order: readonly KeyColor[]) => Math.abs(order.indexOf(a) - order.indexOf(b)) > 1 },
  ]),
]);

/** An order for the keys, and notes that leave only that one. No note can be spared. */
export function makeKeyOrder(rng: Rng): KeyOrder {
  const order = pick(rng, EVERY_ORDER);
  const pool = NOTES.filter((note) => note.fits(order));
  let notes: KeyNote[] = [];
  const left = (some: readonly KeyNote[]): number => EVERY_ORDER.filter((one) => some.every((note) => note.fits(one))).length;
  while (left(notes) > 1) {
    const before = left(notes);
    notes.push(pick(rng, pool.filter((note) => left([...notes, note]) < before)));
  }
  for (const note of [...notes]) {
    const without = notes.filter((one) => one !== note);
    if (left(without) === 1) notes = without;
  }
  return { order, notes };
}
