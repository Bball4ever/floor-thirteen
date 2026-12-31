import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import { CreateLathe } from "@babylonjs/core/Meshes/Builders/latheBuilder";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import { CONFIG } from "../config";
import type { Box, Vec3 } from "../core/physics";
import { chooseMove, legalMoves, same, SIZE, type Kind, type Move, type Piece, type Square } from "../entities/chess";
import { shuffled } from "../puzzles/card-choice";
import { GlassCase } from "../puzzles/case";
import { pickSquares, pickWalk } from "../puzzles/chess-walk";
import { PictureSheet } from "../puzzles/pictures";
import { Motions } from "../core/motions";
import { pick, type Rng } from "../core/rng";
import { TextPanel } from "../core/text-panel";
import type { Picture } from "../puzzles/art";
import { follow, PickOne, Trail, type Link } from "../puzzles/trail";
import { beside, fixed, hangPictures, onFar, onLeft, onNear, onRight, treasure } from "./fixtures";
import { buildRope, buildShell, hangPosters } from "./kit";
import { shape } from "./shapes";
import { chandelier, pennant } from "./decor";
import type { FloorDef, Usable } from "./types";

const TILE = 2.5;
/** Where the board starts. */
const NEAR = 2;
const LEFT = (-SIZE / 2) * TILE;
const HALF = 0.5;
/** The column given to someone standing off the board. */
const OFF_BOARD = 3;

const START: readonly (readonly [Kind, number, number])[] = [
  ["rook", 0, 7],
  ["knight", 6, 7],
  ["bishop", 2, 6],
  ["queen", 3, 7],
  ["king", 4, 6],
  ["bishop", 5, 6],
  ["rook", 7, 4],
  ["knight", 1, 4],
];

/** Outlines as [distance from the middle, height]. */
const OUTLINES: Record<Kind, readonly (readonly [number, number])[]> = {
  king: [[0.5, 0], [0.5, 0.2], [0.26, 0.4], [0.18, 1.3], [0.34, 1.45], [0.28, 1.8], [0.08, 1.85], [0.08, 2.2], [0, 2.2]],
  queen: [[0.5, 0], [0.5, 0.2], [0.26, 0.4], [0.17, 1.3], [0.38, 1.75], [0.2, 1.75], [0.12, 1.95], [0, 2]],
  rook: [[0.48, 0], [0.48, 0.2], [0.3, 0.4], [0.27, 1.1], [0.4, 1.2], [0.4, 1.55], [0.25, 1.55], [0.25, 1.4], [0, 1.4]],
  bishop: [[0.46, 0], [0.46, 0.2], [0.24, 0.4], [0.15, 1.15], [0.3, 1.25], [0.27, 1.5], [0.06, 1.8], [0, 1.85]],
  knight: [[0.46, 0], [0.46, 0.2], [0.28, 0.4], [0.24, 0.8], [0, 0.85]],
};

/** How each piece moves, for someone who never played. The rulebook has a picture of each. */
const MOVES: Record<Kind, string> = {
  king: "You're the king. One step, any way you like.",
  queen: "You're the queen. Straight or slanted, as far as you like.",
  rook: "You're the rook. Straight lines only, as far as you like.",
  bishop: "You're the bishop. Slanted lines only, as far as you like.",
  knight: "You're the knight. Two squares in a straight line, then one to the side.",
};
/** The same, short enough for the top of the screen. */
const BRIEFLY: Record<Kind, string> = {
  king: "one step, any way",
  queen: "straight or slanted, any distance",
  rook: "straight lines, any distance",
  bishop: "slanted lines, any distance",
  knight: "two straight, one to the side",
};
const CHART: readonly Kind[] = ["king", "queen", "rook", "bishop", "knight"];
const SYMBOLS = ["star", "moon", "heart", "bolt", "eye", "fish"] as const;

/** The table by the elevator with the rules on it. */
const RULEBOOK = { from: 3.4, apart: 1.05, z: 0.5, top: 0.85 };
/** The club's players, on the wall beside the elevator, and what they are remembered for. */
const PORTRAITS = [-9, -7.6, -6.2, -4.8, -3.4].map((x) => onNear(x));
const MEMBERS: readonly Picture[] = ["king", "queen", "rook", "bishop", "knight", "pawn"];
/** One cup for every symbol, on a shelf at the far end, between the tables. */
const CUPS = [-7.4, -6.6, -5.8, -1.4, -0.6, 0.2].map((x) => onFar(x, 26, 1.5));

/** Who beat whom: everybody was beaten once, by somebody better, except for the champion. */
export function pickGames(rng: Rng, count: number): { champion: number; beat: number[][] } {
  const best = shuffled(rng, Array.from({ length: count }, (_, i) => i));
  const beat: number[][] = best.map(() => []);
  best.forEach((loser, place) => place && beat[pick(rng, best.slice(0, place))]!.push(loser));
  return { champion: best[0]!, beat };
}

const middle = ({ col, row }: Square): { x: number; z: number } => ({
  x: LEFT + (col + 0.5) * TILE,
  z: NEAR + (row + 0.5) * TILE,
});

const chessClub: FloorDef = {
  id: "chess-club",
  number: 3,
  name: "Chess Club",
  riddle: "You move, they move.\nNobody said you were the king.",
  accent: "#7b3f61",
  keepsake: { picture: "coin" },
  /** A slow clock, and somebody thinking. */
  air: { beat: 0.8, beats: 12, voice: "tick", notes: [[0, 12, 1], [1, 7, 1], [2, 12, 1], [3, 7, 1], [4, 12, 1], [5, 7, 1], [6, 12, 1], [7, 7, 1], [8, 12, 1], [9, 7, 1], [10, 12, 1], [11, 7, 1], [0, -12, 6], [6, -10, 6]] },
  allows: ["bad-lights"],
  stage: 2,
  timeBonus: CONFIG.chess.timeBonus,
  build(ctx) {
    const { scope, player, sound, rng, riddleRng } = ctx;
    const bounds = { minX: LEFT, maxX: -LEFT, maxZ: 26 };
    buildShell(scope, bounds, 4, { floor: "#4a3b35", wall: "#8c6b58", ceiling: "#d8c8a4", accent: "#7b3f61", ground: "planks" });
    for (const z of [7, 17]) chandelier(scope, { x: 0, z }, 4, "#c99a3f", "#ffe6a8");
    for (const [i, z] of [5, 11, 17, 23].entries()) for (const at of [onLeft(bounds.minX, z, 3.6), onRight(bounds.maxX, z, 3.6)]) pennant(scope, at, i % 2 ? "#e8dcc0" : "#7b3f61", i % 2 ? "#7b3f61" : "#d9b05a");
    const rope = buildRope(scope, bounds, NEAR - 0.3, "#7b3f61");

    const light: { x: number; y: number; z: number }[] = [];
    for (let row = 0; row < SIZE; row++) {
      for (let col = 0; col < SIZE; col++) if ((row + col) % 2) light.push({ ...middle({ col, row }), y: 0.005 });
    }
    scope.copies(CreateBox("light-squares", { width: TILE, depth: TILE, height: 0.02 }, scope.scene), "#e6d6b4", light);
    const glow = scope.box(
      "glow",
      { minX: -TILE / 2 + 0.05, maxX: TILE / 2 - 0.05, minY: 0.01, maxY: 0.04, minZ: -TILE / 2 + 0.05, maxZ: TILE / 2 - 0.05 },
      "#e0483a",
      { solid: false, glow: 0.8, moves: true },
    );

    const cardSpots = [-8.5, -3.5, 1.5, 4, 8.5].map((x) => {
      shape(scope, "table", { minX: x - 0.35, maxX: x + 0.35, minY: 0, maxY: 1.05, minZ: 24.2, maxZ: 24.9 }, "#5d3a2a");
      return { x, y: 1.3, z: 24.5 };
    });

    const lock = new GlassCase(ctx);

    // The club rulebook, open on a table by the elevator: a little piece behind a picture of how it moves.
    const charts = new PictureSheet(scope, CHART.map((kind) => ({ moves: kind })), "#7b3f61");
    const { from, apart, z: tableZ, top } = RULEBOOK;
    scope.box("rulebook", { minX: from - 0.55, maxX: from + apart * (CHART.length - 1) + 0.55, minY: 0, maxY: top, minZ: tableZ - 0.35, maxZ: tableZ + 0.45 }, "#5d3a2a");
    CHART.forEach((kind, i) => {
      const x = from + i * apart;
      charts.lying(i, { x, y: top + 0.01, z: tableZ + 0.05 }, 0.72).rotation.y = Math.PI;
      const model = scope.own(CreateLathe("model", { shape: OUTLINES[kind].map(([r, y]) => new Vector3(r * 0.24, y * 0.24, 0)), tessellation: 12 }, scope.scene), "#e6d6b4", 0.1);
      model.position.set(x, top, tableZ - 0.24);
      if (kind === "knight") {
        const [mx, my, mz] = [x, top, tableZ - 0.24];
        scope.detail({ minX: mx - 0.03, maxX: mx + 0.03, minY: my + 0.18, maxY: my + 0.42, minZ: mz - 0.04, maxZ: mz + 0.05 }, "#e6d6b4", 0.1);
        scope.detail({ minX: mx - 0.028, maxX: mx + 0.028, minY: my + 0.33, maxY: my + 0.4, minZ: mz - 0.02, maxZ: mz + 0.13 }, "#e6d6b4", 0.1);
      }
    });

    // Six squares with symbols. You are a piece, you stand on one, and only one other can be reached.
    const { hops } = CONFIG.chess;
    const squares = pickSquares(riddleRng, SYMBOLS.length, hops, START.map(([, col, row]) => ({ col, row })));
    const symbols = shuffled(riddleRng, SYMBOLS);
    const marks = new PictureSheet(scope, symbols.map((picture) => ({ picture })), "#7b3f61");
    squares.forEach((square, i) => {
      const { x, z } = middle(square);
      marks.lying(i, { x, y: 0.025, z }, 1.7);
      // And one up high, to find it from anywhere.
      marks.cube(i, { x, y: 2.95, z }, 0.55);
    });
    const walk = pickWalk(riddleRng, squares, hops);
    const puzzle = { walk, step: 0, riddles: walk.map(({ kind }) => MOVES[kind]) };
    const motions = new Motions();
    hangPosters(scope, bounds, "#7b3f61", [
      { wall: "right", along: 1, text: "Club motto:\nit's only a game." },
      { wall: "left", along: 24.9, text: "Quiet, please.\nThe pieces\nare thinking." },
    ]);
    const members = shuffled(riddleRng, MEMBERS).slice(0, PORTRAITS.length);
    const games = pickGames(riddleRng, members.length);
    const page = (i: number): string => `Move ${i + 1}, from ${i ? "there" : `the ${symbols[walk[0]!.from]}`}: ${puzzle.riddles[i]!}`;
    const portraits = hangPictures(scope, motions, members.map((picture) => ({ picture })), PORTRAITS, "#d9b05a", (i) => ({ size: 0.9, name: `the ${members[i]!}` }));
    PORTRAITS.forEach((at, i) => {
      const won = games.beat[i]!.map((n) => `the ${members[n]!}`);
      const list = won.length > 1 ? `${won.slice(0, -1).join(", ")} and ${won.at(-1)!}` : won[0];
      new TextPanel(scope, "plaque", { width: 1.3, height: 0.42, size: 0.22, background: "#f7efd8", frame: "#7b3f61", at: beside(at, 0, 0.78, 0.02), facing: at.facing })
        .set(`THE ${members[i]!.toUpperCase()}\n${list ? `I beat ${list}.` : "I never beat anyone."}`, "#3a2a1c");
    });
    const champion = new PickOne(ctx, portraits, games.champion, () => {
      portraits[games.champion]!.open(page(0));
      sound.ding();
      trail.solve(0);
    }, "That one lost. And remembers it.");

    // The prize shelf. Every cup has a symbol, and one has the key to the case.
    for (const [from, to] of [[0, 2], [3, 5]] as const) fixed(scope, CUPS[from]!, [-0.4, CUPS[to]!.x - CUPS[from]!.x + 0.4, -0.2, -0.14, 0, 0.36], "#5d3a2a");
    const names = shuffled(riddleRng, symbols);
    const tags = new PictureSheet(scope, names.map((picture) => ({ picture })), "#7b3f61");
    CUPS.forEach((at, i) => {
      const { x, y, z } = beside(at, 0, 0, 0.18);
      scope.round({ x, z, minY: y - 0.14, maxY: y - 0.1, low: 0.1, high: 0.08 }, "#d9b05a", 0.2);
      scope.round({ x, z, minY: y - 0.1, maxY: y - 0.02, low: 0.025, high: 0.025 }, "#d9b05a", 0.2);
      scope.round({ x, z, minY: y - 0.02, maxY: y + 0.2, low: 0.07, high: 0.15 }, "#e8c25a", 0.25);
      tags.flat(i, beside(at, 0, -0.42, 0.03), at.facing, 0.36);
    });
    const final = symbols[walk.at(-1)!.to]!;
    const prize = names.indexOf(final);
    const key = treasure(scope, motions, "key", beside(CUPS[prize]!, 0, 0.2, 0.18));
    const cups = new PickOne(ctx, CUPS.map((at, i) => ({ spot: beside(at, 0, 0.05, 0.2), label: `Look in the ${names[i]!} cup` })), prize, () => {
      key.find();
      lock.unlock();
      trail.solve(hops + 1);
    }, "Nothing in there but second place.");
    const standsOn = ({ col, row }: Square): boolean => Math.floor((player.pos.x - LEFT) / TILE) === col && Math.floor((player.pos.z - NEAR) / TILE) === row;
    const claims = squares.map((square, i): Usable => ({
      /** Standing on the square is enough, whichever way they look. */
      get spot() {
        const { x, z } = middle(square);
        if (!standsOn(square)) return { x, y: 0.3, z };
        const eye = player.eye();
        const ahead = CONFIG.chess.claimAhead;
        const level = Math.cos(player.pitch) * ahead;
        return { x: eye.x + Math.sin(player.yaw) * level, y: eye.y - Math.sin(player.pitch) * ahead, z: eye.z + Math.cos(player.yaw) * level };
      },
      label: `Claim the ${symbols[i]}`,
      use() {
        if (puzzle.walk[puzzle.step]!.to !== i) {
          ctx.mistake();
          ctx.say("That was no legal move. Think again.");
          return;
        }
        puzzle.step++;
        sound.flip();
        trail.solve(puzzle.step);
      },
    }));

    /** Nobody claims the square they start from, or one they aren't standing on. */
    const offered = (): readonly Usable[] => (puzzle.step < hops ? claims.filter((_, i) => i !== walk[puzzle.step]!.from && standsOn(squares[i]!)) : []);
    const trail: Trail = new Trail([
      {
        where: "The wall left of the doors as you step out. Each portrait lists who they beat. Look behind the one on nobody's list.",
        clue: "Behind you: five portraits. Look behind the one nobody ever beat.",
        get usables() { return champion.usables; },
        get step() { return champion.step; },
        hints: ["They hang behind you, beside the elevator. Each says who they beat.", "Cross out everybody who is on somebody's list.", `Nobody ever beat the ${members[games.champion]!}.`],
      },
      ...walk.map(({ kind, from, to }, i): Link => ({
        where: "The board. Stand on the symbol that piece could move to, and claim it.",
        clue: `From the ${symbols[from]!}, go like a ${kind}: ${BRIEFLY[kind]}.`, note: page(i),
        get usables() { return offered(); },
        get step() { return puzzle.step === i ? claims[to]! : null; },
        hints: ["Only one other symbol can be reached that way. Stand there and claim it.", "The rulebook on the table by the elevator shows how every piece moves.", `Go stand on the ${symbols[to]!}, and claim it.`],
      })),
      {
        where: "The shelf of cups at the far end of the room.",
        clue: "You win! Your prize is in the cup with your last symbol.", placed: true,
        note: `Your last move ended on the ${final}.`,
        get usables() { return cups.usables; },
        get step() { return cups.step; },
        hints: ["Six cups stand on a shelf at the far end of the room.", `You ended on the ${final}.`, `Look in the ${final} cup.`],
      },
      {
        where: "The glass case is open. Keep off the red squares.",
        clue: "Good game. Take your card.",
        hints: ["The pieces only move when you do.", "Watch the red square. That's where the next piece lands.", "Never stop on red, and go home the way that's clear."],
      },
    ]);

    const pieces = START.map(([kind, col, row]) => ({ kind, col, row }) as Piece);
    const plain = scope.material("#2b2430");
    const lit = scope.material("#e0483a", 0.45);
    const bodies = new Map<Piece, { mesh: Mesh; box: Box }>();
    for (const piece of pieces) {
      const mesh = scope.own(
        CreateLathe(piece.kind, { shape: OUTLINES[piece.kind].map(([r, y]) => new Vector3(r, y, 0)), tessellation: 14 }, scope.scene),
        "#2b2430",
      );
      if (piece.kind === "knight") {
        // A horse, roughly: a neck and a nose.
        for (const [w, h, d, y, z] of [[0.26, 0.9, 0.36, 1.15, 0.05], [0.24, 0.28, 0.62, 1.5, -0.18]] as const) {
          const part = scope.own(CreateBox("horse", { width: w, height: h, depth: d }, scope.scene), "#2b2430");
          part.parent = mesh;
          part.position.set(0, y, z);
        }
      }
      const box: Box = { minX: 0, maxX: 0, minY: 0, maxY: 2, minZ: 0, maxZ: 0 };
      scope.world.movers.add(box);
      scope.onDispose(() => scope.world.movers.delete(box));
      bodies.set(piece, { mesh, box });
    }

    const put = (piece: Piece, x: number, y: number, z: number): void => {
      const { mesh, box } = bodies.get(piece)!;
      mesh.position.set(x, y, z);
      Object.assign(box, { minX: x - HALF, maxX: x + HALF, minZ: z - HALF, maxZ: z + HALF });
    };

    const board = {
      pieces,
      next: null as Move | null,
      /** How long the glowing square has been showing. */
      shownFor: 0,
      /** The last square the player stood on. Off the board counts as a square of its own. */
      at: { col: OFF_BOARD, row: -1 } as Square,
    };
    let slide: { move: Move; from: Square; time: number; captures: boolean } | null = null;
    let last: Piece | null = null;

    const show = (move: Move | null): void => {
      board.next = move;
      board.shownFor = 0;
      for (const piece of pieces) {
        const { mesh } = bodies.get(piece)!;
        const material = piece === move?.piece ? lit : plain;
        mesh.material = material;
        for (const part of mesh.getChildMeshes()) part.material = material;
      }
      glow.setEnabled(move !== null);
      if (move) {
        const { x, z } = middle(move.to);
        glow.position.x = x;
        glow.position.z = z;
      }
    };
    const plan = (): void => show(chooseMove(pieces, board.at, ctx.hasCard() ? -1 : 1, rng, last, CONFIG.chess.boldness, squares));

    const finishSlide = (): void => {
      if (!slide) return;
      const { x, z } = middle(slide.move.to);
      put(slide.move.piece, x, 0, z);
      if (slide.captures) ctx.hit();
      slide = null;
    };

    const reset = (): void => {
      slide = null;
      last = null;
      START.forEach(([, col, row], i) => {
        const piece = pieces[i]!;
        Object.assign(piece, { col, row });
        const { x, z } = middle(piece);
        put(piece, x, 0, z);
      });
      board.at = { col: OFF_BOARD, row: -1 };
      plan();
    };

    /** Which square the player is on, with a little slack so lines don't flicker. */
    const locate = (): Square => {
      const { x, z } = player.pos;
      const slack = CONFIG.chess.lineSlack;
      const along = (value: number, now: number): number => {
        const square = Math.floor(value);
        const past = square > now ? value - square : square + 1 - value;
        return Math.abs(square - now) === 1 && past < slack / TILE ? now : square;
      };
      const row = Math.max(-1, Math.min(SIZE, along((z - NEAR) / TILE, board.at.row)));
      // Each end of the room is one big square, so pacing about there moves nothing.
      if (row < 0 || row >= SIZE) return { col: OFF_BOARD, row };
      return { col: Math.max(0, Math.min(SIZE - 1, along((x - LEFT) / TILE, board.at.col))), row };
    };

    const step = (): void => {
      const move = board.next;
      const onTarget = move !== null && same(move.to, board.at);
      const captures = onTarget && board.shownFor >= CONFIG.chess.fairWarning && ctx.canBeHit();
      const stillLegal =
        move !== null &&
        !move.through.some((square) => same(square, board.at)) &&
        legalMoves(move.piece, pieces).some((legal) => same(legal.to, move.to));
      if (move && stillLegal && (captures || !onTarget)) {
        slide = { move, from: { col: move.piece.col, row: move.piece.row }, time: 0, captures };
        Object.assign(move.piece, move.to);
        last = move.piece;
        sound.slide();
      }
      if (captures) show(null);
      else plan();
    };

    reset();
    return follow(trail, {
      bounds,
      height: 4,
      cardSpots,
      board,
      lock,
      squares,
      symbols,
      puzzle,
      members,
      games,
      cardPlaced: (spot: Vec3) => lock.place(spot),
      outOfReach: () => lock.outOfReach(),
      gates: [rope.box],
      update(dt: number) {
        rope.update(dt);
        motions.update(dt);
        board.shownFor += dt;
        if (slide) {
          slide.time += dt;
          const t = Math.min(1, slide.time / CONFIG.chess.slideSeconds);
          const from = middle(slide.from);
          const to = middle(slide.move.to);
          const lift = slide.move.piece.kind === "knight" ? Math.sin(t * Math.PI) * CONFIG.chess.knightLift : 0;
          put(slide.move.piece, from.x + (to.x - from.x) * t, lift, from.z + (to.z - from.z) * t);
          if (t === 1) finishSlide();
        }
        // A capture is already on its way, and nothing else moves until it lands.
        if (slide?.captures) return;
        const now = locate();
        if (same(now, board.at)) return;
        finishSlide();
        board.at = now;
        step();
      },
      onHit: reset,
    });
  },
};

export default chessClub;
