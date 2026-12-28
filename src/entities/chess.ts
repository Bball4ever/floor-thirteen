import { pick, type Rng } from "../core/rng";

export const SIZE = 8;

export type Kind = "king" | "queen" | "rook" | "bishop" | "knight";

/** A square, counted from the near left corner. */
export interface Square {
  col: number;
  row: number;
}

export interface Piece extends Square {
  readonly kind: Kind;
}

export interface Move {
  piece: Piece;
  to: Square;
  /** Squares passed over on the way. Empty for knights, who jump. */
  through: Square[];
}

const STRAIGHT = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;
const DIAGONAL = [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const;
const HOPS = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]] as const;

export const same = (a: Square, b: Square): boolean => a.col === b.col && a.row === b.row;
const onBoard = ({ col, row }: Square): boolean => col >= 0 && row >= 0 && col < SIZE && row < SIZE;
const steps = (a: Square, b: Square): number => Math.max(Math.abs(a.col - b.col), Math.abs(a.row - b.row));

/** Real chess moves, never landing on or passing through another piece. */
export function legalMoves(piece: Piece, pieces: readonly Piece[]): Move[] {
  const moves: Move[] = [];
  const taken = (square: Square): boolean => pieces.some((other) => same(other, square));
  const slide = (directions: readonly (readonly [number, number])[], reach: number): void => {
    for (const [dc, dr] of directions) {
      const through: Square[] = [];
      for (let i = 1; i <= reach; i++) {
        const to = { col: piece.col + dc * i, row: piece.row + dr * i };
        if (!onBoard(to) || taken(to)) break;
        moves.push({ piece, to, through: [...through] });
        through.push(to);
      }
    }
  };
  if (piece.kind === "knight") {
    for (const [dc, dr] of HOPS) {
      const to = { col: piece.col + dc, row: piece.row + dr };
      if (onBoard(to) && !taken(to)) moves.push({ piece, to, through: [] });
    }
  } else {
    const reach = piece.kind === "king" ? 1 : SIZE;
    if (piece.kind !== "bishop") slide(STRAIGHT, reach);
    if (piece.kind !== "rook") slide(DIAGONAL, reach);
  }
  return moves;
}

/**
 * The next move to show. A bold move goes for a square the player is about to need: one beside
 * them, most of all one on the way to where they're going. Other moves keep two squares away.
 */
export function chooseMove(pieces: readonly Piece[], player: Square, forward: 1 | -1, rng: Rng, last: Piece | null, boldness = 1, barred: readonly Square[] = []): Move | null {
  const bold = rng() < boldness;
  let best: Move[] = [];
  let bestScore = -Infinity;
  for (const piece of pieces) {
    for (const move of legalMoves(piece, pieces)) {
      if (move.through.some((square) => same(square, player)) || same(move.to, player) || barred.some((square) => same(square, move.to))) continue;
      const ahead = (move.to.row - player.row) * forward;
      const side = Math.abs(move.to.col - player.col);
      const away = steps(move.to, player);
      let score = bold || away > 1 ? -away : -SIZE;
      if (bold && ahead === 1 && side <= 1) score += side === 0 ? 2 : 1;
      // Taking turns looks better than one piece doing all the work.
      if (piece === last) score -= 1;
      if (score > bestScore) [best, bestScore] = [[], score];
      if (score === bestScore) best.push(move);
    }
  }
  return best.length ? pick(rng, best) : null;
}
