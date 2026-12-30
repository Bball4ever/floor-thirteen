import { CONFIG } from "../config";
import type { Rng } from "../core/rng";

/** A walk over every square of a board, once each, that never looks the same twice. Squares are counted row by row. */
export function windingPath(rng: Rng, columns: number, rows: number): number[] {
  const many = columns * rows;
  // Up and down the rows like a lawn mower, then stirred: grab a loose end, hook it onto a neighbor, and turn the rest around.
  let path = Array.from({ length: many }, (_, i) => {
    const row = Math.floor(i / columns);
    return row * columns + (row % 2 ? columns - 1 - (i % columns) : i % columns);
  });
  for (let i = 0; i < many * CONFIG.possible.stir; i++) {
    if (rng() < 0.5) path.reverse();
    const near = nextTo(columns, rows, path[0]!).filter((at) => at !== path[1]);
    const hook = path.indexOf(near[Math.floor(rng() * near.length)]!);
    if (hook > 0) path = [...path.slice(0, hook).reverse(), ...path.slice(hook)];
  }
  return path;
}

/** The squares that share a side with this one. */
export function nextTo(columns: number, rows: number, at: number): number[] {
  const [row, col] = [Math.floor(at / columns), at % columns];
  return [[row - 1, col], [row, col + 1], [row + 1, col], [row, col - 1]].filter(([r, c]) => r! >= 0 && r! < rows && c! >= 0 && c! < columns).map(([r, c]) => r! * columns + c!);
}

/** Ropes that fill a board together. Only their ends are shown. */
export function makeRopes(rng: Rng, size: number, many: number): number[][] {
  const least = 4;
  for (;;) {
    const path = windingPath(rng, size, size);
    const cuts = Array.from({ length: many - 1 }, () => Math.floor(rng() * path.length)).sort((a, b) => a - b);
    const ropes = [0, ...cuts].map((from, i) => path.slice(from, cuts[i] ?? path.length));
    // Two ends that already touch would only be confusing.
    if (ropes.every((rope) => rope.length >= least && !nextTo(size, size, rope[0]!).includes(rope.at(-1)!))) return ropes;
  }
}
