import type { Rng } from "../core/rng";
import { shuffled } from "./card-choice";

/** Lamps in straight lines: every open square has to be lit, and no lamp may shine on another. Squares are counted row by row, from the top left. */
export interface LampPuzzle {
  readonly size: number;
  /** A wall, a wall with a number of lamps that touch it, or null for an open square. */
  readonly walls: readonly (number | "wall" | null)[];
  /** The only answer. */
  readonly lamps: readonly boolean[];
}

const steps = [[0, 1], [1, 0], [0, -1], [-1, 0]] as const;

/** What a lamp here would shine on, in each direction until a wall. Not itself. */
export function shinesOn({ size, walls }: Pick<LampPuzzle, "size" | "walls">, at: number): number[] {
  const out: number[] = [];
  for (const [down, right] of steps) {
    for (let row = Math.floor(at / size) + down, col = (at % size) + right; row >= 0 && row < size && col >= 0 && col < size && walls[row * size + col] === null; row += down, col += right) out.push(row * size + col);
  }
  return out;
}

const touching = (size: number, at: number): number[] =>
  steps.flatMap(([down, right]) => {
    const [row, col] = [Math.floor(at / size) + down, (at % size) + right];
    return row >= 0 && row < size && col >= 0 && col < size ? [row * size + col] : [];
  });

/** Which squares have light on them, lamps included. */
export function litBy(puzzle: Pick<LampPuzzle, "size" | "walls">, lamps: readonly boolean[]): boolean[] {
  const lit = lamps.map(Boolean);
  lamps.forEach((on, i) => on && shinesOn(puzzle, i).forEach((n) => (lit[n] = true)));
  return lit;
}

/** Follows every rule, whichever way it was worked out. */
export function lampsFit(puzzle: Pick<LampPuzzle, "size" | "walls">, lamps: readonly boolean[]): boolean {
  const { size, walls } = puzzle;
  const lit = litBy(puzzle, lamps);
  return walls.every((wall, i) => {
    if (wall === null) return lit[i]! && !(lamps[i] && shinesOn(puzzle, i).some((n) => lamps[n]));
    return !lamps[i] && (wall === "wall" || touching(size, i).filter((n) => lamps[n]).length === wall);
  });
}

/** How many answers there are. Stops at two. */
export function waysToPlace(puzzle: Pick<LampPuzzle, "size" | "walls">): number {
  const { size, walls } = puzzle;
  const seen = walls.map((wall, i) => (wall === null ? shinesOn(puzzle, i) : []));
  const lamps = walls.map(() => false);
  /** How many lamps shine here, and how many times somebody has decided there is no lamp here. */
  const light = walls.map(() => 0);
  const barred = walls.map((wall) => (wall === null ? 0 : 1));
  const numbered = walls.flatMap((wall, i) => (typeof wall === "number" ? [{ wall, near: touching(size, i).filter((n) => walls[n] === null) }] : []));
  const possible = (): boolean => numbered.every(({ wall, near }) => {
    const have = near.filter((n) => lamps[n]).length;
    return have <= wall && have + near.filter((n) => !lamps[n] && !light[n] && !barred[n]).length >= wall;
  });
  let ways = 0;
  const go = (): void => {
    if (ways > 1 || !possible()) return;
    // The dark square with the fewest places to light it from.
    let best: number[] | null = null;
    for (let i = 0; i < walls.length; i++) {
      if (walls[i] !== null || light[i]) continue;
      const from = [i, ...seen[i]!].filter((n) => !light[n] && !barred[n]);
      if (!best || from.length < best.length) best = from;
      if (!best.length) return;
    }
    if (!best) {
      if (lampsFit(puzzle, lamps)) ways++;
      return;
    }
    for (const at of best) {
      lamps[at] = true;
      for (const n of [at, ...seen[at]!]) light[n]!++;
      go();
      for (const n of [at, ...seen[at]!]) light[n]!--;
      lamps[at] = false;
      barred[at]!++;
    }
    for (const at of best) barred[at]!--;
  };
  go();
  return ways;
}

/** A puzzle with one answer, and no more numbers than it needs. */
export function makeLamps(rng: Rng, size: number, share: number): LampPuzzle {
  const many = size * size;
  for (;;) {
    const blank: (number | "wall" | null)[] = Array.from({ length: many }, () => (rng() < share ? "wall" : null));
    const lamps = blank.map(() => false);
    const at = { size, walls: blank };
    let lit = litBy(at, lamps);
    for (const i of shuffled(rng, blank.map((_, n) => n))) {
      if (blank[i] !== null || lit[i]) continue;
      lamps[i] = true;
      lit = litBy(at, lamps);
    }
    const walls = blank.map((wall, i) => (wall ? touching(size, i).filter((n) => lamps[n]).length : null));
    // Something to work out: not all walls, and not a lamp for every other square.
    if (walls.filter((wall) => wall !== null).length < size - 1 || waysToPlace({ size, walls }) !== 1) continue;
    const fewer: (number | "wall" | null)[] = [...walls];
    for (const i of shuffled(rng, walls.flatMap((wall, n) => (wall === null ? [] : [n])))) {
      const kept = fewer[i]!;
      fewer[i] = "wall";
      if (waysToPlace({ size, walls: fewer }) !== 1) fewer[i] = kept;
    }
    if (!fewer.some((wall) => typeof wall === "number")) continue;
    return { size, walls: fewer, lamps };
  }
}
