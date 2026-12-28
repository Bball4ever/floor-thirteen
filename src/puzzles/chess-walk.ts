import { legalMoves, same, SIZE, type Kind, type Square } from "../entities/chess";
import { pick, type Rng } from "../core/rng";
import { shuffled } from "./card-choice";

const KINDS: readonly Kind[] = ["king", "queen", "rook", "bishop", "knight"];

/** One move: be this piece, start here, and end on the only square of these that it could reach. */
export interface Hop {
  readonly kind: Kind;
  readonly from: number;
  readonly to: number;
}

/** Every move between these squares that has one answer, on a board with nothing else on it. */
export function clearHops(squares: readonly Square[]): Hop[] {
  return squares.flatMap((from, i) =>
    KINDS.flatMap((kind) => {
      const piece = { kind, ...from };
      const moves = legalMoves(piece, [piece]);
      const reached = squares.flatMap((to, n) => (n !== i && moves.some((move) => same(move.to, to)) ? [n] : []));
      return reached.length === 1 ? [{ kind, from: i, to: reached[0]! }] : [];
    }),
  );
}

/** Every way to make this many moves in a row from the first square, always a different piece and somewhere new. */
export function walks(squares: readonly Square[], length: number): Hop[][] {
  const hops = clearHops(squares);
  let found: Hop[][] = [[]];
  for (let i = 0; i < length; i++) {
    found = found.flatMap((walk) =>
      hops
        .filter((hop) => hop.from === (walk.at(-1)?.to ?? 0) && hop.to !== 0 && walk.every((old) => old.kind !== hop.kind && old.to !== hop.to))
        .map((hop) => [...walk, hop]));
  }
  return found;
}

/** Squares for the symbols, chosen so there are plenty of puzzles between them. */
export function pickSquares(rng: Rng, count: number, length: number, taken: readonly Square[]): Square[] {
  const open: Square[] = [];
  for (let row = 1; row < SIZE - 1; row++) {
    for (let col = 0; col < SIZE; col++) if (!taken.some((square) => same(square, { col, row }))) open.push({ col, row });
  }
  for (;;) {
    const squares = shuffled(rng, open).slice(0, count);
    if (walks(squares, length).length >= 6) return squares;
  }
}

export const pickWalk = (rng: Rng, squares: readonly Square[], length: number): Hop[] => pick(rng, walks(squares, length));
