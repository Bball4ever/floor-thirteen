import { pick, type Rng } from "../core/rng";

/** What can be counted in the lobby. Both lobbies have the same number of each. */
export const COUNTED = {
  lamps: { count: 6, text: "that hangs and glows" },
  plants: { count: 4, text: "that drinks and grows" },
  bags: { count: 4, text: "that's packed with clothes" },
  portraits: { count: 6, text: "whose framed name shows" },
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

export const BAGS = [
  { name: "red", color: "#b0413a" },
  { name: "blue", color: "#3a5a9a" },
  { name: "green", color: "#4a7a45" },
  { name: "yellow", color: "#d9a62e" },
] as const;
export type Bag = (typeof BAGS)[number]["name"];

export interface BagNote {
  readonly text: string;
  fits(order: readonly Bag[]): boolean;
}

export interface BagOrder {
  readonly order: readonly Bag[];
  readonly notes: readonly BagNote[];
}

function orders(bags: readonly Bag[]): Bag[][] {
  return bags.length < 2 ? [[...bags]] : bags.flatMap((bag) => orders(bags.filter((one) => one !== bag)).map((rest) => [bag, ...rest]));
}

const NAMES = BAGS.map(({ name }) => name);
export const EVERY_ORDER: readonly (readonly Bag[])[] = orders(NAMES);
const capital = (text: string): string => text[0]!.toUpperCase() + text.slice(1);

const NOTES: readonly BagNote[] = NAMES.flatMap((a) => [
  { text: `${capital(a)} doesn't go first.`, fits: (order: readonly Bag[]) => order[0] !== a },
  { text: `${capital(a)} doesn't go last.`, fits: (order: readonly Bag[]) => order.at(-1) !== a },
  ...NAMES.filter((b) => b !== a).flatMap((b) => [
    { text: `${capital(a)} goes on some time after ${b}.`, fits: (order: readonly Bag[]) => order.indexOf(a) > order.indexOf(b) },
    { text: `${capital(a)} goes on right after ${b}.`, fits: (order: readonly Bag[]) => order.indexOf(a) === order.indexOf(b) + 1 },
    { text: `${capital(a)} and ${b} never go one after the other.`, fits: (order: readonly Bag[]) => Math.abs(order.indexOf(a) - order.indexOf(b)) > 1 },
  ]),
]);

/** An order for the bags, and notes that leave only that one. No note can be spared. */
export function makeBagOrder(rng: Rng): BagOrder {
  const order = pick(rng, EVERY_ORDER);
  const pool = NOTES.filter((note) => note.fits(order));
  let notes: BagNote[] = [];
  const left = (some: readonly BagNote[]): number => EVERY_ORDER.filter((one) => some.every((note) => note.fits(one))).length;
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
