import { pick, type Rng } from "../core/rng";
import type { Picture } from "./art";
import { shuffled } from "./card-choice";
import { nameOf } from "./things";

/** Rows of lit windows, from the top, and from left to right. */
export type Windows = readonly (readonly boolean[])[];

/** A pattern that looks wrong in a mirror, so copying it straight across never works. */
export function makeReflection(rng: Rng, size: number): Windows {
  for (;;) {
    const rows = Array.from({ length: size }, () => Array.from({ length: size }, () => rng() < 0.5));
    const lit = rows.flat().filter(Boolean).length;
    const odd = rows.filter((row) => row.some((on, i) => on !== row[size - 1 - i])).length;
    if (odd > size / 2 && lit > size && lit < size * size - size) return rows;
  }
}

/** How long each unbroken run is, in order. */
export function runs(line: readonly boolean[]): number[] {
  const out: number[] = [];
  line.forEach((on, i) => {
    if (on && line[i - 1]) out[out.length - 1]!++;
    else if (on) out.push(1);
  });
  return out.length ? out : [0];
}

export interface Counts {
  readonly rows: readonly (readonly number[])[];
  readonly columns: readonly (readonly number[])[];
}
export const countRuns = (windows: Windows): Counts => ({ rows: windows.map(runs), columns: windows[0]!.map((_, x) => runs(windows.map((row) => row[x]!))) });

/** How many ways there are to light the windows so that every count fits. Stops at two. */
export function waysToLight({ rows, columns }: Counts): number {
  const size = columns.length;
  const lines = Array.from({ length: 2 ** size }, (_, bits) => Array.from({ length: size }, (_, i) => !!(bits & (1 << i))));
  const options = rows.map((row) => lines.filter((one) => runs(one).join() === row.join()));
  let ways = 0;
  const go = (chosen: boolean[][]): void => {
    if (ways > 1) return;
    if (chosen.length === rows.length) {
      if (columns.every((column, x) => runs(chosen.map((row) => row[x]!)).join() === column.join())) ways++;
      return;
    }
    for (const option of options[chosen.length]!) go([...chosen, option]);
  };
  go([]);
  return ways;
}

/** Windows that can be worked out from their counts alone. */
export function makeWindows(rng: Rng, size: number): Windows {
  for (;;) {
    const rows = Array.from({ length: size }, () => Array.from({ length: size }, () => rng() < 0.55));
    const counts = countRuns(rows);
    // Full and empty lines give too much away.
    const free = [...counts.rows, ...counts.columns].filter(([first]) => first === 0 || first === size).length;
    if (free <= 1 && waysToLight(counts) === 1) return rows;
  }
}

const SLEEPERS: readonly Picture[] = ["hat", "umbrella", "teddy", "mug", "book", "candle", "shoe", "clock"];

interface Fact {
  readonly text: string;
  holds(at: (guest: Picture) => number): boolean;
}

export interface Beds {
  /** Who belongs in each bed, from left to right. */
  readonly order: readonly Picture[];
  readonly facts: readonly Fact[];
}

const permutations = <T>(items: readonly T[]): T[][] =>
  items.length < 2 ? [[...items]] : items.flatMap((item, i) => permutations([...items.slice(0, i), ...items.slice(i + 1)]).map((rest) => [item, ...rest]));

/** Every order of these guests that fits what was written down. */
export const ordersThatFit = (guests: readonly Picture[], facts: readonly Fact[]): Picture[][] =>
  permutations(guests).filter((order) => facts.every((fact) => fact.holds((guest) => order.indexOf(guest))));

/** Who slept where, with just enough written down to be sure, and nothing to spare. */
export function makeBeds(rng: Rng, many: number): Beds {
  const order = shuffled(rng, SLEEPERS).slice(0, many);
  const last = many - 1;
  const said = (picture: Picture): string => `the ${nameOf(picture)}`;
  const facts: Fact[] = [];
  for (const a of order) {
    facts.push(
      { text: `An end bed was too drafty for ${said(a)}.`, holds: (at) => at(a) > 0 && at(a) < last },
      { text: `Nobody slept on one side of ${said(a)}.`, holds: (at) => at(a) === 0 || at(a) === last },
    );
    for (const b of order) {
      if (a === b) continue;
      facts.push({ text: `Somewhere to the left of ${said(b)} slept ${said(a)}.`, holds: (at) => at(a) < at(b) });
      // The rest say the same thing both ways around.
      if (a > b) continue;
      facts.push(
        { text: `All night, ${said(a)} heard ${said(b)} snore in the next bed.`, holds: (at) => Math.abs(at(a) - at(b)) === 1 },
        { text: `One guest slept between ${said(a)} and ${said(b)}.`, holds: (at) => Math.abs(at(a) - at(b)) === 2 },
        { text: `The bed next to ${said(a)} was never going to suit ${said(b)}.`, holds: (at) => Math.abs(at(a) - at(b)) !== 1 },
      );
    }
  }
  const at = (guest: Picture): number => order.indexOf(guest);
  let kept: Fact[] = [];
  let left = permutations(order);
  for (const fact of shuffled(rng, facts.filter((one) => one.holds(at)))) {
    if (left.length === 1) break;
    const fewer = left.filter((one) => fact.holds((guest) => one.indexOf(guest)));
    if (fewer.length === left.length) continue;
    [kept, left] = [[...kept, fact], fewer];
  }
  // Anything the others already say goes.
  for (const fact of [...kept]) {
    const without = kept.filter((one) => one !== fact);
    if (ordersThatFit(order, without).length === 1) kept = without;
  }
  return { order, facts: kept };
}

/** Things the last guest wrote, by how they begin. */
export const LINES: Readonly<Record<string, readonly string[]>> = {
  A: ["A room with no number is a room with no bill.", "Alone is quieter than the brochure says, but not worse."],
  C: ["Curtains are better than sheets, if you can reach them."],
  D: ["Don't open the window. There isn't one."],
  E: ["Every night, I hear the elevator decide not to stop."],
  H: ["Housekeeping knocked once. I knocked back. Never again."],
  I: ["I have learned to sew by the light of a minibar."],
  L: ["Lately I answer the phone in the hall. It's always me."],
  M: ["My shoes gave up on the ninth night."],
  N: ["Nobody asks where all the sheets go."],
  O: ["One more seam, and it will hold two people."],
  R: ["Roofs are only floors that gave up."],
  T: ["There's plenty of room, if you come along."],
  W: ["When you get to the top, finish my list."],
};
export const NAMES = ["NORMA", "EDITH", "CLARA", "WILMA", "HOMER"] as const;

/** Who the last guest was, this run. */
export const makeGuest = (rng: Rng): string => pick(rng, NAMES);

export interface NameLock {
  readonly lines: readonly string[];
  /** What each wheel can show. */
  readonly wheels: readonly (readonly string[])[];
}

/** A letter that is signed after all, and wheels to say so on. */
export function makeNameLock(rng: Rng, name: string): NameLock {
  const used: string[] = [];
  const lines = [...name].map((letter) => {
    const line = pick(rng, LINES[letter]!.filter((one) => !used.includes(one)));
    used.push(line);
    return line;
  });
  const wheels = [...name].map((letter) => {
    const others = shuffled(rng, [..."ABCDEHILMNORSTW"].filter((one) => one !== letter)).slice(0, 5);
    const wheel = shuffled(rng, [letter, ...others]);
    // Never right before anyone has touched it.
    return wheel[0] === letter ? [...wheel.slice(1), letter] : wheel;
  });
  return { lines, wheels };
}
