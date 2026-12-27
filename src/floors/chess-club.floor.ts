import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import { CreateLathe } from "@babylonjs/core/Meshes/Builders/latheBuilder";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import { CONFIG } from "../config";
import type { Box, Vec3 } from "../core/physics";
import { chooseMove, legalMoves, same, SIZE, type Kind, type Move, type Piece, type Square } from "../entities/chess";
import { CardChoice, shuffled } from "../puzzles/card-choice";
import type { Picture } from "../puzzles/art";
import { buildRope, buildShell, hangPosters } from "./kit";
import type { Decoy, FloorDef } from "./types";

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

/** Each is true of only one piece. Watching the board is a good way to check. */
const RIDDLES = {
  king: "The whole game is about me, and I only take small steps.",
  queen: "I go any way I like, as far as I like.",
  rook: "I'm a tower. I go far, but never cut a corner.",
  bishop: "I'll never leave the color I started on.",
  knight: "Nothing blocks my way. I jump right over it.",
  pawn: "I can never go back. One day I might wear a crown.",
} satisfies Partial<Record<Picture, string>>;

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
  allows: ["bad-lights"],
  timeBonus: CONFIG.chess.timeBonus + CONFIG.puzzle.think,
  build(ctx) {
    const { scope, player, sound, rng, riddleRng } = ctx;
    const bounds = { minX: LEFT, maxX: -LEFT, maxZ: 26 };
    buildShell(scope, bounds, 4, { floor: "#4a3b35", wall: "#8c6b58", ceiling: "#d8c8a4", accent: "#7b3f61", ground: "planks" });
    hangPosters(scope, bounds, "#7b3f61", [
      { wall: "door", along: -2.7, text: "Quiet, please.\nThe pieces are thinking." },
      { wall: "door", along: 2.7, text: "Pawn shop:\none floor down." },
      { wall: "left", along: 12, text: "Club motto:\nit's only a game." },
    ]);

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
      scope.box("table", { minX: x - 0.35, maxX: x + 0.35, minY: 0, maxY: 1.05, minZ: 24.2, maxZ: 24.9 }, "#5d3a2a");
      return { x, y: 1.3, z: 24.5 };
    });

    const choice = new CardChoice(scope, "#7b3f61", cardSpots, shuffled(riddleRng, Object.keys(RIDDLES) as (keyof typeof RIDDLES)[]).slice(0, cardSpots.length), (picture) => ({ picture }));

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
    const plan = (): void => show(chooseMove(pieces, board.at, ctx.hasCard() ? -1 : 1, rng, last, CONFIG.chess.boldness));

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
      choice,
      get clue() {
        return RIDDLES[choice.item];
      },
      cardPlaced: (spot: Vec3) => choice.place(spot),
      get decoys() {
        return choice.decoys;
      },
      onDecoy: (decoy: Decoy) => choice.take(decoy),
      alsoGlow: choice.cards,
      gates: [rope.box],
      update(dt: number) {
        rope.update(dt);
        choice.update(dt);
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
