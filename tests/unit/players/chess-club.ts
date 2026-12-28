import { same, type Move, type Piece, type Square } from "../../../src/entities/chess";
import chessClub from "../../../src/floors/chess-club.floor";
import type { FloorInstance } from "../../../src/floors/types";
import { secondsAt } from "../../../src/game/run";
import type { ClueHunt } from "../../../src/puzzles/clue-hunt";
import type { Hop } from "../../../src/puzzles/chess-walk";
import { drive, type Extra, type Plan } from "../drive";
import { makeGame } from "../harness";

export type Instance = FloorInstance & { board: { pieces: Piece[]; next: Move | null; shownFor: number; at: Square }; squares: Square[]; symbols: string[]; hunt: ClueHunt; puzzle: { walk: Hop[]; step: number; riddles: string[] }; lock: { open: boolean } };
export const SECONDS = secondsAt(12, chessClub);
export const at = ({ col, row }: Square) => ({ x: -10 + (col + 0.5) * 2.5, z: 2 + (row + 0.5) * 2.5 });
export const squareOf = (x: number, z: number): Square => ({ col: Math.floor((x + 10) / 2.5), row: Math.floor((z - 2) / 2.5) });

/** Finds every page, wherever it is. */
export function findAll({ hunt }: { hunt: ClueHunt }): void {
  while (!hunt.done) hunt.step!.use();
}

export function start(seed = "test") {
  const h = makeGame([chessClub], { seed });
  h.open();
  const floor = h.game.instance as Instance;
  return { h, floor, board: floor.board };
}

/** `watches` is the chance it notices each glowing square. */
export const play = (watches: number, sprint: boolean) => (seed: string, spot: number, extra: Extra = {}) =>
  drive<Instance>(chessClub, { seed, spot, seconds: SECONDS, ...extra }, ({ floor, rng }) => {
    let seen: Move | null = null;
    let noticed = false;
    return (): Plan => {
      const { next } = floor.board;
      if (next !== seen) [seen, noticed] = [next, rng() < watches];
      const glowing = noticed ? next : null;
      return {
        sprint,
        avoid: (x, z) =>
          glowing !== null && [-0.3, 0.3].some((dx) => [-0.3, 0.3].some((dz) => same(squareOf(x + dx, z + dz), glowing.to))),
      };
    };
  });
