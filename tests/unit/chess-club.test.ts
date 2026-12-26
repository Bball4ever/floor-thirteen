import { describe, expect, it } from "vitest";
import { CONFIG } from "../../src/config";
import { NavGrid } from "../../src/core/nav";
import { makeRng } from "../../src/core/rng";
import { chooseMove, legalMoves, same, type Move, type Piece, type Square } from "../../src/entities/chess";
import chessClub from "../../src/floors/chess-club.floor";
import type { FloorInstance } from "../../src/floors/types";
import { secondsAt } from "../../src/game/run";
import { drive, sweepSpots, type Plan } from "./drive";
import { makeGame } from "./harness";

type Instance = FloorInstance & { board: { pieces: Piece[]; next: Move | null; shownFor: number; at: Square } };
const SECONDS = secondsAt(12, chessClub);
const at = ({ col, row }: Square) => ({ x: -10 + (col + 0.5) * 2.5, z: 2 + (row + 0.5) * 2.5 });
const squareOf = (x: number, z: number): Square => ({ col: Math.floor((x + 10) / 2.5), row: Math.floor((z - 2) / 2.5) });

function start() {
  const h = makeGame([chessClub]);
  h.open();
  return { h, board: (h.game.instance as Instance).board };
}

/** `watches` is the chance it notices each glowing square. */
const play = (watches: number, sprint: boolean) => (seed: string, spot: number) =>
  drive<Instance>(chessClub, { seed, spot, seconds: SECONDS }, ({ floor, rng }) => {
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

describe("chess moves", () => {
  it("follow the real rules", () => {
    const go = (kind: Piece["kind"], others: Piece[] = []) => {
      const piece = { kind, col: 3, row: 3 };
      return legalMoves(piece, [piece, ...others]).length;
    };
    expect(go("king")).toBe(8);
    expect(go("knight")).toBe(8);
    expect(go("rook")).toBe(14);
    expect(go("bishop")).toBe(13);
    expect(go("queen")).toBe(27);
    // A piece two squares up leaves the rook one of the four squares that way.
    expect(go("rook", [{ kind: "king", col: 3, row: 5 }])).toBe(11);
  });

  it("never aim at or pass through the player", () => {
    const rng = makeRng("aim");
    const player = { col: 3, row: 4 };
    const pieces: Piece[] = [{ kind: "queen", col: 3, row: 7 }, { kind: "rook", col: 0, row: 4 }];
    for (let i = 0; i < 50; i++) {
      const move = chooseMove(pieces, player, 1, rng, null)!;
      expect(same(move.to, player)).toBe(false);
      expect(move.through.some((square) => same(square, player))).toBe(false);
    }
  });
});

describe("Chess Club", () => {
  it("moves one piece per new square, to the square that was glowing", () => {
    const { h, board } = start();
    for (let row = 0; row < 3; row++) {
      const move = board.next!;
      const before = board.pieces.map(({ col, row: r }) => `${col},${r}`);
      const free = [2, 3, 4].find((col) => !same(move.to, { col, row }) && !board.pieces.some((p) => same(p, { col, row })))!;
      const { x, z } = at({ col: free, row });
      h.player.place(x, 0, z, 0);
      h.run(0.02);
      const changed = board.pieces.filter(({ col, row: r }, i) => `${col},${r}` !== before[i]);
      expect(changed).toEqual([move.piece]);
      expect(same(move.piece, move.to)).toBe(true);
      // Standing still changes nothing.
      const next = board.next;
      h.run(2);
      expect(board.next).toBe(next);
    }
  });

  it("captures only on a square that has glowed long enough, then resets the board", () => {
    const { h, board } = start();
    h.run(CONFIG.floor.safeStart);
    const fresh = board.pieces.map((piece) => ({ ...piece }));
    const step = (): void => {
      const { x, z } = at(board.next!.to);
      h.player.place(x, 0, z, 0);
      h.run(0.02);
    };
    board.shownFor = 0;
    step();
    h.run(1);
    expect(h.pops).toEqual([]);
    step();
    expect(h.pops).toEqual([]);
    h.run(CONFIG.chess.slideSeconds + 0.05);
    expect(h.pops).toEqual(["-10"]);
    expect(h.player.pos.z).toBeLessThan(0.1);
    expect(board.pieces).toEqual(fresh);
  });

  it("never boxes the player in, whatever they do", () => {
    const { h, board } = start();
    const rng = makeRng("wander");
    const { game, world, player } = h;
    for (let i = 0; i < 250; i++) {
      game.timer.reset(60);
      const here = board.at;
      const options = [[0, 1], [0, -1], [1, 0], [-1, 0]]
        .map(([c, r]) => ({ col: here.col + c!, row: here.row + r! }))
        .filter((s) => s.col >= 0 && s.col < 8 && s.row >= 0 && s.row < 8 && !board.pieces.some((p) => same(p, s)) && !same(board.next!.to, s));
      if (options.length) {
        const { x, z } = at(options[Math.floor(rng() * options.length)]!);
        player.place(x, 0, z, 0);
      }
      h.run(0.5);
      const grid = new NavGrid(game.instance.bounds, [...world.solids, ...world.movers], CONFIG.player.halfWidth);
      const home = grid.fieldTo(0, 0.25);
      const { x, z } = player.pos;
      expect(home[grid.cell(x, z)], `turn ${i}`).toBeGreaterThanOrEqual(0);
      for (const spot of game.instance.cardSpots) expect(home[grid.cell(spot.x, 23.6)]).toBeGreaterThan(0);
    }
  });

  it("is fair to someone who watches the squares and rough on someone who doesn't", () => {
    const careful = sweepSpots(5, 10, play(0.85, false));
    const careless = sweepSpots(5, 10, play(0, false));
    const sprinter = sweepSpots(5, 10, play(0, true));
    expect(careful.cleared).toBeGreaterThanOrEqual(0.7);
    expect(careless.unhurt).toBeLessThanOrEqual(0.2);
    expect(sprinter.unhurt).toBeLessThanOrEqual(0.2);
  }, 60_000);
});
