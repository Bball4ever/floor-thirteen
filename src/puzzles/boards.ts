import type { Rng } from "../core/rng";
import type { Mark, Picture } from "./art";
import { shuffled } from "./card-choice";
import type { Face } from "./wall-grid";

/** A board of squares that turn into something else when they are pressed. Squares are counted row by row, from the top left. */
export interface Board {
  readonly columns: number;
  readonly rows: number;
  readonly faces: readonly Face[];
  readonly start: readonly number[];
  readonly answer: readonly number[];
  can(i: number): boolean;
  /** What a square turns into next. */
  turn(value: number): number;
  /** Which face each square shows. Anything that breaks a rule is red, so nobody has to guess what went wrong. */
  look(values: readonly number[]): number[];
  /** Follows every rule, however it was worked out. */
  fits(values: readonly number[]): boolean;
  readonly label: string;
  /** A line down the middle, and one across. */
  readonly quarters?: boolean;
}

const RED = "#b3202a";
const PAPER = "#e8dcc0";
const words = (text: string): Mark => ({ text });

type Cells = readonly (number | null)[];

/** Every way to fill in what is left, up to a few of them. `ok` looks at one square that was just filled in. */
export function waysToFill(start: Cells, values: readonly number[], ok: (cells: Cells, at: number) => boolean, options: { readonly stop?: number; readonly rng?: Rng; readonly whole?: (cells: readonly number[]) => boolean } = {}): number[][] {
  const { stop = 2, rng, whole } = options;
  const cells = [...start];
  const found: number[][] = [];
  const go = (): void => {
    if (found.length >= stop) return;
    let best = -1;
    let choices: number[] = [];
    for (let i = 0; i < cells.length; i++) {
      if (cells[i] !== null) continue;
      const can = values.filter((value) => {
        cells[i] = value;
        const good = ok(cells, i);
        cells[i] = null;
        return good;
      });
      if (best < 0 || can.length < choices.length) [best, choices] = [i, can];
      if (choices.length < 2) break;
    }
    if (best < 0) {
      if (!whole || whole(cells as number[])) found.push([...(cells as number[])]);
      return;
    }
    for (const value of rng ? shuffled(rng, choices) : choices) {
      cells[best] = value;
      go();
    }
    cells[best] = null;
  };
  go();
  return found;
}

/** Leaves out as much as possible while there is still only one answer. */
function fewest(rng: Rng, all: Cells, unique: (cells: Cells) => boolean, least = 0): (number | null)[] {
  const kept = [...all];
  let many = kept.filter((one) => one !== null).length;
  for (const i of shuffled(rng, all.map((_, n) => n))) {
    if (many <= least || kept[i] === null) continue;
    const was = kept[i]!;
    kept[i] = null;
    if (unique(kept)) many--;
    else kept[i] = was;
  }
  return kept;
}

/** Everyone in the same line or box as this square. */
const mates = (size: number, box: boolean): number[][] => {
  const half = Math.round(Math.sqrt(size));
  return Array.from({ length: size * size }, (_, a) => Array.from({ length: size * size }, (_, b) => b).filter((b) => {
    const [ra, ca, rb, cb] = [Math.floor(a / size), a % size, Math.floor(b / size), b % size];
    return a !== b && (ra === rb || ca === cb || (box && Math.floor(ra / half) === Math.floor(rb / half) && Math.floor(ca / half) === Math.floor(cb / half)));
  }));
};

const DISHES: readonly Picture[] = ["mug", "bowl", "bottle", "egg"];
export const DISH_RULES = ["Four dishes, four of each.", "Never two the same in a row, or in a column.", "The gold lines make four corners. Each corner has all four dishes."] as const;

/** Four dishes on a shelf of four by four: one of each in every row, column and corner. */
export function dishBoard(rng: Rng, spare = 0): Board {
  const size = DISHES.length;
  const many = size * size;
  const near = mates(size, true);
  const ok = (cells: Cells, at: number): boolean => near[at]!.every((n) => cells[n] !== cells[at]);
  const values = [1, 2, 3, 4];
  const [answer] = waysToFill(Array.from({ length: many }, () => null), values, ok, { stop: 1, rng }) as [number[]];
  const given = fewest(rng, answer, (cells) => waysToFill(cells, values, ok).length === 1, spare);
  const pictures = (color: string, glow = 0.15): Face[] => DISHES.map((picture) => ({ color, glow, mark: { picture } }));
  return {
    columns: size, rows: size, answer, start: given.map((one) => one ?? 0), label: "Put another dish here", quarters: true,
    faces: [{ color: "#5c4a3a" }, ...pictures("#f4ecdc"), ...pictures(RED, 0.3), ...pictures("#c9b28c")],
    can: (i) => given[i] === null,
    turn: (value) => (value + 1) % (size + 1),
    look: (cells) => cells.map((value, i) => (!value ? 0 : given[i] !== null ? value + size * 2 : near[i]!.some((n) => cells[n] === value) ? value + size : value)),
    fits: (cells) => cells.every((value, i) => value > 0 && ok(cells, i)),
  };
}

export const SHIRT_RULES = ["Every square gets a white shirt or a dark one.", "Never three the same in a row, across or down.", "Every line has as many white ones as dark ones."] as const;

/** White and dark washing. */
export function shirtBoard(rng: Rng, size: number): Board {
  const lines = (at: number): number[][] => {
    const [row, col] = [Math.floor(at / size), at % size];
    return [Array.from({ length: size }, (_, i) => row * size + i), Array.from({ length: size }, (_, i) => i * size + col)];
  };
  const three = (cells: Cells, line: readonly number[], i: number): boolean => i >= 0 && i + 2 < size && !!cells[line[i]!] && cells[line[i]!] === cells[line[i + 1]!] && cells[line[i]!] === cells[line[i + 2]!];
  const ok = (cells: Cells, at: number): boolean => lines(at).every((line) => line.filter((n) => cells[n] === cells[at]).length <= size / 2 && !line.some((_, i) => three(cells, line, i)));
  const values = [1, 2];
  const [answer] = waysToFill(Array.from({ length: size * size }, () => null), values, ok, { stop: 1, rng }) as [number[]];
  const given = fewest(rng, answer, (cells) => waysToFill(cells, values, ok).length === 1);
  const bad = (cells: Cells, at: number): boolean => lines(at).some((line) => {
    const i = line.indexOf(at);
    return [i - 2, i - 1, i].some((from) => three(cells, line, from)) || line.filter((n) => cells[n] === cells[at]).length > size / 2;
  });
  return {
    columns: size, rows: size, answer, start: given.map((one) => one ?? 0), label: "Change this shirt",
    faces: [
      { color: "#8d8371" }, { color: "#fffaf0", glow: 0.4 }, { color: "#2c3a55", glow: 0.1 },
      { color: "#fffaf0", glow: 0.4, mark: words("!") }, { color: RED, glow: 0.3, mark: words("!") },
      { color: "#fffaf0", glow: 0.4, mark: words("•") }, { color: "#5d7096", glow: 0.1, mark: words("•") },
    ],
    can: (i) => given[i] === null,
    turn: (value) => (value + 1) % 3,
    look: (cells) => cells.map((value, i) => (!value ? 0 : given[i] !== null ? value + 4 : bad(cells, i) ? value + 2 : value)),
    fits: (cells) => cells.every((value, i) => value > 0 && ok(cells, i)),
  };
}

export const TOWER_RULES = ["Every square is a tower, as tall as its number.", "Each line has one tower of every height.", "A number outside counts the towers you see from there.", "Tall towers hide whatever is behind them."] as const;

/** How many towers someone at this end of a street sees. */
export function seen(street: readonly number[]): number {
  let [tallest, count] = [0, 0];
  for (const one of street) if (one > tallest) [tallest, count] = [one, count + 1];
  return count;
}

/** A town seen from its edges. The numbers around it say how many towers show from there. */
export function towerBoard(rng: Rng, size: number): Board {
  const near = mates(size, false);
  const wide = size + 2;
  const range = Array.from({ length: size }, (_, i) => i);
  /** Every place to stand, on the whole board, and the street it looks down. */
  const views = range.flatMap((n) => {
    const [down, across] = [range.map((i) => i * size + n), range.map((i) => n * size + i)];
    return [
      { at: n + 1, street: down }, { at: (wide - 1) * wide + n + 1, street: [...down].reverse() },
      { at: (n + 1) * wide, street: across }, { at: (n + 1) * wide + wide - 1, street: [...across].reverse() },
    ];
  });
  const count = (cells: Cells, street: readonly number[]): number | null => (street.every((n) => cells[n]) ? seen(street.map((n) => cells[n]!)) : null);
  const values = range.map((i) => i + 1);
  const latin = (cells: Cells, at: number): boolean => near[at]!.every((n) => cells[n] !== cells[at]);
  const blank = range.flatMap(() => range.map(() => null));
  const [towers] = waysToFill(blank, values, latin, { stop: 1, rng }) as [number[]];
  const rule = (clues: Cells) => (cells: Cells, at: number): boolean =>
    latin(cells, at) && views.every(({ street }, i) => clues[i] === null || !street.includes(at) || [clues[i], null].includes(count(cells, street)));
  const clues = fewest(rng, views.map(({ street }) => seen(street.map((n) => towers[n]!))), (some) => waysToFill(blank, values, rule(some)).length === 1);
  /** From a place in the town to a place on the board. */
  const place = (i: number): number => (Math.floor(i / size) + 1) * wide + (i % size) + 1;
  const inside = blank.map((_, i) => place(i));
  const spread = (town: readonly number[]): number[] => {
    const out = Array.from({ length: wide * wide }, () => 0);
    town.forEach((value, i) => (out[place(i)] = value));
    return out;
  };
  const numbers = (color: string, glow = 0.15): Face[] => values.map((n) => ({ color, glow, mark: words(String(n)) }));
  const shades = ["#7d6a5a", "#a08a6c", "#c8b184", "#f0dfae"];
  return {
    columns: wide, rows: wide, answer: spread(towers), start: spread(blank.map(() => 0)), label: "Build this one higher",
    // Around the town, in it, towers, towers in the wrong place, numbers outside, and those that don't add up.
    faces: [{ color: "#4a3626", glow: 0 }, { color: "#5b6a72" }, ...values.map((n): Face => ({ color: shades[n - 1 + 4 - size]!, mark: words(String(n)) })), ...numbers(RED, 0.3), ...numbers(PAPER), ...numbers("#e08a7a")],
    can: (i) => inside.includes(i),
    turn: (value) => (value + 1) % (size + 1),
    look: (cells) => {
      const town = inside.map((i) => cells[i]!);
      const out = cells.map(() => 0);
      town.forEach((value, i) => (out[place(i)] = !value ? 1 : near[i]!.some((n) => town[n] === value) ? 1 + size + value : 1 + value));
      views.forEach(({ at, street }, i) => {
        const clue = clues[i];
        if (clue !== null) out[at] = 1 + size * ([clue, null].includes(count(town, street)) ? 2 : 3) + clue!;
      });
      return out;
    },
    fits: (cells) => {
      const town = inside.map((i) => cells[i]!);
      return town.every((value, i) => value > 0 && rule(clues)(town, i));
    },
  };
}

export const FROG_RULES = ["Every plant gets one frog of its own, right beside it.", "Frogs never touch, not even at the corners.", "A number says how many frogs sit in that line."] as const;

/** A frog for every plant. */
export function frogBoard(rng: Rng, size: number, plants: number): Board {
  const many = size * size;
  const [row, col] = [(i: number): number => Math.floor(i / size), (i: number): number => i % size];
  const apart = (a: number, b: number): readonly [number, number] => [Math.abs(row(a) - row(b)), Math.abs(col(a) - col(b))];
  const every = Array.from({ length: many }, (_, i) => i);
  const around = every.map((a) => every.filter((b) => a !== b && Math.max(...apart(a, b)) === 1));
  const beside = every.map((a) => every.filter((b) => apart(a, b)[0] + apart(a, b)[1] === 1));
  /** Can every plant have one of its own? */
  const matches = (homes: readonly number[], frogs: readonly number[]): boolean =>
    !homes.length || beside[homes[0]!]!.some((frog) => frogs.includes(frog) && matches(homes.slice(1), frogs.filter((one) => one !== frog)));
  const line = (i: number, of: (at: number) => number): number[] => every.filter((at) => of(at) === of(i));
  for (;;) {
    const frogs: number[] = [];
    const homes: number[] = [];
    for (const at of shuffled(rng, every)) {
      if (frogs.length === plants) break;
      if (homes.includes(at) || around[at]!.some((n) => frogs.includes(n))) continue;
      const free = shuffled(rng, beside[at]!.filter((n) => !homes.includes(n) && !frogs.includes(n)));
      if (!free.length) continue;
      frogs.push(at);
      homes.push(free[0]!);
    }
    if (frogs.length < plants || homes.some((home) => frogs.includes(home))) continue;
    const counts = { row: every.map((i) => frogs.filter((frog) => row(frog) === row(i)).length), col: every.map((i) => frogs.filter((frog) => col(frog) === col(i)).length) };
    // 2 is known to be empty: plants, and anywhere too far from one.
    const start = every.map((i) => (homes.includes(i) || !beside[i]!.some((n) => homes.includes(n)) ? 0 : null));
    const ok = (cells: Cells, at: number): boolean =>
      (cells[at] !== 1 || !around[at]!.some((n) => cells[n] === 1)) &&
      ([[row, counts.row], [col, counts.col]] as const).every(([of, wanted]) => {
        const all = line(at, of);
        const have = all.filter((n) => cells[n] === 1).length;
        return have <= wanted[at]! && have + all.filter((n) => cells[n] === null).length >= wanted[at]!;
      });
    const right = (cells: readonly number[]): boolean => {
      const sat = every.filter((i) => cells[i] === 1);
      return sat.length === plants && every.every((i) => ok(cells, i)) && !sat.some((i) => homes.includes(i)) && matches(homes, sat);
    };
    if (waysToFill(start, [0, 1], ok, { whole: right }).length !== 1) continue;
    const wide = size + 1;
    const place = (i: number): number => (row(i) + 1) * wide + col(i) + 1;
    const inside = every.map(place);
    const spread = (cells: readonly number[]): number[] => {
      const out = Array.from({ length: wide * wide }, () => 0);
      cells.forEach((value, i) => (out[place(i)] = value));
      return out;
    };
    const most = Math.max(...counts.row, ...counts.col);
    const numbers = (color: string): Face[] => Array.from({ length: most + 1 }, (_, n) => ({ color, mark: words(String(n)) }));
    return {
      columns: wide, rows: wide, label: "Frog, or no frog",
      answer: spread(every.map((i) => (frogs.includes(i) ? 1 : 0))), start: spread(every.map(() => 0)),
      faces: [{ color: "#4a3626", glow: 0 }, { color: "#7a5a3e" }, { color: "#b9d69a", mark: { picture: "frog" } }, { color: "#7a5a3e", mark: words("×") }, { color: RED, glow: 0.3, mark: { picture: "frog" } }, { color: "#f4ecdc", mark: { picture: "plant" } }, ...numbers(PAPER), ...numbers("#e08a7a")],
      can: (i) => inside.includes(i) && !homes.includes(inside.indexOf(i)),
      turn: (value) => (value + 1) % 3,
      look: (cells) => {
        const pond = inside.map((i) => cells[i]!);
        const out = cells.map(() => 0);
        pond.forEach((value, i) => (out[place(i)] = homes.includes(i) ? 5 : value === 1 && around[i]!.some((n) => pond[n] === 1) ? 4 : value + 1));
        for (let n = 0; n < size; n++) {
          for (const [at, first, of, wanted] of [[n + 1, n, col, counts.col], [(n + 1) * wide, n * size, row, counts.row]] as const) {
            const over = line(first, of).filter((i) => pond[i] === 1).length > wanted[first]!;
            out[at] = 6 + wanted[first]! + (over ? most + 1 : 0);
          }
        }
        return out;
      },
      fits: (cells) => right(inside.map((i) => (cells[i] === 1 ? 1 : 0))),
    };
  }
}

export const PIPE_RULES = ["Pressing a pipe turns it.", "The water starts at the tap, in gold.", "It has to reach every pipe, and no end may be left open."] as const;

const SIDES = [[-1, 0], [0, 1], [1, 0], [0, -1]] as const;
const turned = (pipe: number): number => ((pipe << 1) | (pipe >> 3)) & 15;

/** Pipes that all hang together, turned any which way. A pipe is the sum of its ends: 1 up, 2 right, 4 down, 8 left. */
export function pipeBoard(rng: Rng, size: number): Board {
  const many = size * size;
  const next = (at: number, side: number): number => {
    const [row, col] = [Math.floor(at / size) + SIDES[side]![0], (at % size) + SIDES[side]![1]];
    return row >= 0 && row < size && col >= 0 && col < size ? row * size + col : -1;
  };
  const answer = Array.from({ length: many }, () => 0);
  const tap = Math.floor(size / 2) * size;
  const reached = new Set([tap]);
  while (reached.size < many) {
    // Not too many ends on one pipe, or there is nothing to turn.
    const open = [...reached].flatMap((at) => (answer[at]!.toString(2).replaceAll("0", "").length > 2 ? [] : SIDES.flatMap((_, side) => (next(at, side) >= 0 && !reached.has(next(at, side)) ? [[at, side] as const] : []))));
    const choices = open.length ? open : [...reached].flatMap((at) => SIDES.flatMap((_, side) => (next(at, side) >= 0 && !reached.has(next(at, side)) ? [[at, side] as const] : [])));
    // The newest one is usually the one that goes on, for long pipes and not only short ones.
    const [at, side] = choices[Math.floor((rng() < 0.6 ? 1 - rng() * 0.2 : rng()) * choices.length * 0.9999)]!;
    const to = next(at, side);
    answer[at]! |= 1 << side;
    answer[to]! |= 1 << ((side + 2) % 4);
    reached.add(to);
  }
  const wet = (pipes: readonly number[]): Set<number> => {
    const got = new Set([tap]);
    for (const at of got) for (let side = 0; side < 4; side++) {
      const to = next(at, side);
      if (to >= 0 && pipes[at]! & (1 << side) && pipes[to]! & (1 << ((side + 2) % 4))) got.add(to);
    }
    return got;
  };
  const fits = (pipes: readonly number[]): boolean => wet(pipes).size === many;
  let start: number[];
  do start = answer.map((pipe) => {
    let now = pipe;
    for (let i = Math.floor(rng() * 4); i > 0; i--) now = turned(now);
    return now;
  });
  while (wet(start).size > many / 3);
  const colored = (color: string, glow = 0.15): Face[] => Array.from({ length: 16 }, (_, sides) => ({ color, glow, mark: { sides } }));
  return {
    columns: size, rows: size, answer, start, label: "Turn this pipe",
    faces: [...colored("#c7b99a"), ...colored("#7cc4e8", 0.4), ...colored("#f0c14e", 0.4)],
    can: () => true,
    turn: turned,
    look: (pipes) => {
      const got = wet(pipes);
      return pipes.map((pipe, i) => pipe + (i === tap ? 32 : got.has(i) ? 16 : 0));
    },
    // As many joints as it takes to reach everything uses up every end there is.
    fits,
  };
}
