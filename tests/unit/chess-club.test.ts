import { describe, expect, it } from "vitest";
import { CONFIG } from "../../src/config";
import { NavGrid } from "../../src/core/nav";
import { makeRng } from "../../src/core/rng";
import { chooseMove, legalMoves, same, type Kind, type Piece } from "../../src/entities/chess";
import { goOn } from "./follow";
import { at, play, start } from "./players/chess-club";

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

describe("the chess puzzle", () => {
  /** What a person would say each riddle means. */
  const READ: [RegExp, Kind][] = [
    [/^You're the king\. One step, any way/, "king"], [/^You're the queen\. Straight or slanted, as far/, "queen"], [/^You're the rook\. Straight lines only, as far/, "rook"],
    [/^You're the bishop\. Slanted lines only, as far/, "bishop"], [/^You're the knight\. Two squares in a straight line, then one to the side/, "knight"],
  ];

  it("has exactly one symbol that each piece could reach, every time", () => {
    const kinds = new Set<Kind>();
    for (let i = 0; i < 150; i++) {
      const { h, floor } = start(`walk-${i}`);
      const { squares, symbols } = floor;
      expect(new Set(squares.map(({ col, row }) => `${col},${row}`)).size).toBe(6);
      for (const square of squares) expect(floor.board.pieces.some((piece) => same(piece, square))).toBe(false);
      // Only one portrait is on nobody's list.
      const beaten = floor.games.beat.flat();
      const never = floor.members.map((_, one) => one).filter((one) => !beaten.includes(one));
      expect(never).toEqual([floor.games.champion]);
      expect(beaten.length).toBe(floor.members.length - 1);
      goOn(h);
      let from = "";
      for (let n = 0; n < 3; n++) {
        const page = floor.notebook!.lines.at(-1)!;
        const [, order, start, riddle] = page.match(/^Move (\d), from (?:the )?(\w+): (.*)$/)!;
        if (n === 0) from = start!;
        // The clue on the screen says the same, short.
        expect(floor.clue).toContain(`From the ${from}, go like a `);
        expect(Number(order)).toBe(n + 1);
        expect(riddle!.split(" ").length).toBeLessThan(15);
        const fits = READ.filter(([hint]) => hint.test(riddle!));
        expect(fits.length, riddle).toBe(1);
        const kind = fits[0]![1];
        kinds.add(kind);
        const piece = { kind, ...squares[symbols.indexOf(from)]! };
        const reached = squares.filter((square) => legalMoves(piece, [piece]).some(({ to }) => same(to, square)));
        expect(reached.length).toBe(1);
        const { x, z } = at(reached[0]!);
        h.player.place(x, 0, z, i);
        floor.usables![0]!.use();
        from = symbols[squares.indexOf(reached[0]!)]!;
      }
      // The key is in the cup with the last symbol on it.
      expect(floor.lock.open).toBe(false);
      floor.usables!.find(({ label }) => label === `Look in the ${from} cup`)!.use();
      expect(floor.lock.open).toBe(true);
      expect(h.pops).toEqual([]);
    }
    expect(kinds.size).toBe(5);
  }, 20_000);

  it("keeps its place after a wrong move, and offers the key only on a symbol", () => {
    const { h, floor } = start();
    h.game.timer.frozen = true;
    h.run(1);
    // Nobody has to find a page first. This is all done without one.
    const { walk } = floor.puzzle;
    const first = at(floor.squares[walk[0]!.to]!);
    h.player.place(first.x, 0, first.z, 2);
    h.run(1 / 60);
    expect(h.hud().prompt).toBe(`Claim the ${floor.symbols[walk[0]!.to]}`);
    h.run(1 / 60, {}, true);
    expect(floor.puzzle.step).toBe(1);
    const right = floor.squares.indexOf(floor.squares[floor.puzzle.walk[1]!.to]!);
    const wrong = floor.squares.findIndex((_, i) => i !== right && i !== floor.puzzle.walk[1]!.from);
    const { x, z } = at(floor.squares[wrong]!);
    h.player.place(x, 0, z, 2);
    h.run(1 / 60);
    expect(h.hud().prompt).toBe(`Claim the ${floor.symbols[wrong]}`);
    h.run(1 / 60, {}, true);
    expect(h.pops).toEqual(["-5"]);
    expect(floor.puzzle.step).toBe(1);
    expect(floor.puzzle.walk).toBe(walk);
    expect(floor.lock.open).toBe(false);
    h.player.place(0, 0, 1, 0);
    h.run(1 / 60);
    expect(h.hud().prompt).toBe("");
  });

  it("offers the key however far up or down they look", () => {
    const { h, floor } = start();
    goOn(h);
    const { x, z } = at(floor.squares[floor.puzzle.walk[0]!.to]!);
    for (const pitch of [-CONFIG.camera.maxPitch, -1, 0, 1, CONFIG.camera.maxPitch]) {
      h.player.place(x, 0, z, 2);
      h.player.pitch = pitch;
      h.run(1 / 60);
      expect(h.hud().prompt, `${pitch}`).toContain("Claim the");
    }
  });

  it("keeps every piece off the symbols, so they can always be reached", () => {
    const { floor } = start();
    const rng = makeRng("bars");
    for (let i = 0; i < 400; i++) {
      const move = chooseMove(floor.board.pieces, { col: Math.floor(rng() * 8), row: Math.floor(rng() * 8) }, 1, rng, null, 0.3, floor.squares);
      if (!move) continue;
      expect(floor.squares.some((square) => same(square, move.to))).toBe(false);
      Object.assign(move.piece, move.to);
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
    expect(h.pops).toEqual(["-5"]);
    expect(h.player.pos.z).toBeLessThan(0.1);
    expect(board.pieces).toEqual(fresh);
  });

  it("never boxes the player in, whatever they do", () => {
    const { h, board } = start();
    const rng = makeRng("wander");
    const { game, world, player } = h;
    h.run(CONFIG.floor.safeStart + 1);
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

  it("ignores someone pacing around off the board", () => {
    const { h, board } = start();
    const before = JSON.stringify(board.pieces);
    for (let i = 0; i < 10; i++) {
      h.player.place(i % 2 ? 0.4 : -0.4, 0, i < 5 ? -1.6 : 0.6, 0);
      h.run(0.1);
    }
    expect(JSON.stringify(board.pieces)).toBe(before);
  });

  it("can't be sprinted across during the safe start", () => {
    let unhurt = 0;
    for (let i = 0; i < 40; i++) {
      const { h } = start(`rush-${i}`);
      for (let t = 0; h.game.phase === "floor" && h.player.pos.z < 22.2 && !h.pops.length && t < 20; t += 0.1) {
        const { x, z } = h.player.pos;
        h.run(0.1, { forward: 1, sprint: true, strafe: 0 });
        // Slip around a piece in the way, still ignoring the glow.
        if (z > 2 && h.player.pos.z - z < 0.1) h.run(0.4, { strafe: x > 0 ? -1 : 1, sprint: true });
      }
      unhurt += Number(!h.pops.length);
    }
    expect(unhurt / 40).toBeLessThanOrEqual(0.35);
  });

  it.each([0, 1, 2, 3, 4])("is fair to a watcher and rough on everyone else, keycard spot %i", (spot) => {
    const tally = (watches: number, sprint: boolean, runs = 48) => {
      const all = Array.from({ length: runs }, (_, i) => play(watches, sprint)(`${spot}-${i}`, spot));
      return {
        cleared: all.filter((r) => r.cleared).length / all.length,
        unhurt: all.filter((r) => r.cleared && !r.hits).length / all.length,
      };
    };
    const careful = tally(0.85, false);
    expect(careful.cleared).toBeGreaterThanOrEqual(0.7);
    expect(careful.unhurt).toBeGreaterThanOrEqual(0.35);
    // Few of these make it, so it takes more of them to be sure.
    expect(tally(0, false, 72).unhurt).toBeLessThanOrEqual(0.2);
    expect(tally(0, true, 72).unhurt).toBeLessThanOrEqual(0.2);
  }, 120_000);
});
