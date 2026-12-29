import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import { CreateLathe } from "@babylonjs/core/Meshes/Builders/latheBuilder";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import { CONFIG } from "../config";
import type { Box, Vec3 } from "../core/physics";
import { chooseMove, legalMoves, same, SIZE, type Kind, type Move, type Piece, type Square } from "../entities/chess";
import { pick } from "../core/rng";
import { shuffled } from "../puzzles/card-choice";
import { GlassCase } from "../puzzles/case";
import { pickSquares, pickWalk } from "../puzzles/chess-walk";
import { PictureSheet } from "../puzzles/pictures";
import { ClueHunt } from "../puzzles/clue-hunt";
import type { Place } from "./furniture";
import { buildRope, buildShell } from "./kit";
import { shape } from "./shapes";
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

/** Each is true of only one piece. The rulebook shows how all of them move. */
const RIDDLES: Record<Kind, readonly string[]> = {
  king: ["Everything is about me, yet I only take small steps.", "One step at a time, any way at all."],
  queen: ["I go any way I like, as far as I like.", "Straight or slanted, I never stop until I want to."],
  rook: ["I'm a tower. I go far, but never cut a corner.", "I'm a castle that slides in straight lines."],
  bishop: ["I'll never leave the color I started on.", "However far I go, I only go slanted."],
  knight: ["Nothing blocks my way. I jump right over it.", "Two ahead, one aside, and I land on my hooves."],
};
const CHART: readonly Kind[] = ["king", "queen", "rook", "bishop", "knight"];
const SYMBOLS = ["star", "moon", "heart", "bolt", "eye", "fish"] as const;

/** The table by the elevator with the rules on it. */
const RULEBOOK = { from: 3.4, apart: 1.05, z: 0.5, top: 0.85 };
/** Where the pages with the moves may be: along both ends, never on the board. */
const HIDING: readonly Place[] = [
  { piece: "armchair", x: -8.9, z: 0.6, turn: 2 }, { piece: "bin", x: -6, z: 0.5 }, { piece: "coat", x: -3, z: 0.4, turn: 2 }, { piece: "plant", x: 9.5, z: 0.5 },
  { piece: "carton", x: -6, z: 25.5 }, { piece: "cabinet", x: -1, z: 25.6 }, { piece: "suitcase", x: 6.2, z: 25.6 },
];
const JOKES = ["Quiet, please. The pieces are thinking.", "Club motto: it's only a game.", "Nothing. The pieces saw that.", "A lost pawn's sandwich. Leave it."];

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
  keepsake: { picture: "coin", memories: ["From where everyone waited for me to move first.", "From where nobody walked diagonally by accident.", "From where I had to be taken seriously, or just taken."] },
  allows: ["bad-lights"],
  timeBonus: CONFIG.chess.timeBonus,
  build(ctx) {
    const { scope, player, sound, rng, riddleRng } = ctx;
    const bounds = { minX: LEFT, maxX: -LEFT, maxZ: 26 };
    buildShell(scope, bounds, 4, { floor: "#4a3b35", wall: "#8c6b58", ceiling: "#d8c8a4", accent: "#7b3f61", ground: "planks" });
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
    const puzzle = { walk, step: 0, riddles: walk.map(({ kind }) => pick(riddleRng, RIDDLES[kind])) };
    const pages = puzzle.riddles.map((riddle, i) => `Move ${i + 1}, from ${i ? "there" : `the ${symbols[walk[0]!.from]}`}:\n${riddle}`);
    const hunt = new ClueHunt(ctx, HIDING, pages, JOKES, { spares: shuffled(riddleRng, CHART).slice(0, 2).map((kind) => `From last week's game:\n${pick(riddleRng, RIDDLES[kind])}`) });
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
      get label() {
        return hunt.done ? `Claim the ${symbols[i]}` : "Find every move first";
      },
      use() {
        if (!hunt.done) return sound.thud();
        if (puzzle.walk[puzzle.step]!.to !== i) {
          ctx.mistake();
          ctx.say("That was no legal move. Start again.");
          puzzle.step = 0;
          return;
        }
        puzzle.step++;
        sound.flip();
        if (puzzle.step === hops) lock.unlock();
      },
    }));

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
    const instance = {
      bounds,
      height: 4,
      cardSpots,
      board,
      lock,
      squares,
      symbols,
      puzzle,
      hunt,
      get notebook() {
        return lock.open ? null : hunt.notebook;
      },
      get clue() {
        if (lock.open) return "Good game. Take your prize.";
        if (!hunt.done) return "You are a piece, too. Three pages know which.";
        return `Start on the ${symbols[walk[0]!.from]}. Move like each page says. Claim where you land.`;
      },
      get hints() {
        if (lock.open) return ["Watch the red square. That's where the next piece lands."];
        if (!hunt.done) return hunt.hints;
        const { kind, to } = puzzle.walk[puzzle.step]!;
        return [`Move ${puzzle.step + 1} is about a piece. The rulebook shows how they all move.`, `For this move, you're a ${kind}.`, `Go stand on the ${symbols[to]}, and claim it.`];
      },
      cardPlaced: (spot: Vec3) => lock.place(spot),
      outOfReach: () => lock.outOfReach(),
      get usables() {
        const { step, walk } = puzzle;
        // Nobody claims the square they start from.
        return lock.open ? [] : [...hunt.usables, ...claims.filter((_, i) => i !== walk[step]!.from && standsOn(squares[i]!))];
      },
      nextStep: () => (lock.open ? null : (hunt.step ?? claims[puzzle.walk[puzzle.step]!.to]!)),
      gates: [rope.box],
      update(dt: number) {
        rope.update(dt);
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
    };
    return instance;
  },
};

export default chessClub;
