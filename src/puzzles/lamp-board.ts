import { onLeft, onRight, type WallAt } from "../floors/fixtures";
import { wallText } from "../floors/chambers";
import type { FloorContext, Usable } from "../floors/types";
import { lampsFit, litBy, makeLamps, shinesOn, type LampPuzzle } from "./lamps";
import { WallGrid, type Face } from "./wall-grid";

const FACES: readonly Face[] = [
  { color: "#4d5a66" },
  { color: "#ffe9a3", glow: 0.75 },
  { color: "#f08a24", glow: 0.7, mark: { picture: "candle" } },
  { color: "#b3202a", glow: 0.4, mark: { picture: "candle" } },
  { color: "#17120e", glow: 0 },
  ...[0, 1, 2, 3, 4].map((n): Face => ({ color: "#e8dcc0", mark: { text: String(n) } })),
];
const [DARK, LIT, LAMP, CLASH, WALL, NUMBER] = [0, 1, 2, 3, 4, 5] as const;

function faceOf(puzzle: LampPuzzle, lamps: readonly boolean[], lit: readonly boolean[], i: number): number {
  const wall = puzzle.walls[i]!;
  if (wall === "wall") return WALL;
  if (wall !== null) return NUMBER + wall;
  // Two lamps that shine on each other turn red, so nobody has to guess what went wrong.
  if (lamps[i]) return shinesOn(puzzle, i).some((n) => lamps[n]) ? CLASH : LAMP;
  return lit[i] ? LIT : DARK;
}

/** Small enough to take in at a glance, and it shows every rule. */
export const LAMP_EXAMPLE: LampPuzzle = {
  size: 4,
  walls: [null, null, null, null, 2, null, null, null, null, null, null, null, null, "wall", 1, "wall"],
  lamps: [true, false, false, false, false, true, false, false, false, false, true, false, true, false, false, false],
};
export const LAMP_RULES = ["Light every square.", "A lamp shines in straight lines, up to a wall.", "No lamp may shine on another lamp.", "A number says how many lamps touch it."] as const;

/** Lamps to place on one wall, and across from it the same thing, already done, with the rules. */
export class LampBoard {
  readonly puzzle: LampPuzzle;
  readonly lamps: boolean[];
  readonly usables: readonly Usable[];
  private readonly grid: WallGrid;

  constructor(ctx: FloorContext, options: { readonly half: number; readonly z: number; readonly size: number; readonly share: number; readonly cell: number; /** Leaves out boards with the wrong number of lamps. */ fits?(many: number): boolean }) {
    const { half, z, size, share, cell } = options;
    do this.puzzle = makeLamps(ctx.riddleRng, size, share);
    while (options.fits && !options.fits(this.puzzle.lamps.filter(Boolean).length));
    this.lamps = this.puzzle.walls.map(() => false);
    const board = (at: WallAt, puzzle: LampPuzzle, lamps: readonly boolean[], wide: number, press?: ConstructorParameters<typeof WallGrid>[1]["press"]): WallGrid => {
      const lit = litBy(puzzle, lamps);
      return new WallGrid(ctx, { at, columns: puzzle.size, rows: puzzle.size, cell: wide, faces: FACES, start: lamps.map((_, i) => faceOf(puzzle, lamps, lit, i)), press });
    };
    this.grid = board(onLeft(-half, z, 1.6), this.puzzle, this.lamps, cell, {
      can: (i) => this.puzzle.walls[i] === null,
      label: (i) => (this.lamps[i] ? "Take this lamp away" : "Put a lamp here"),
      use: (i) => {
        this.lamps[i] = !this.lamps[i];
        const lit = litBy(this.puzzle, this.lamps);
        this.lamps.forEach((_, n) => this.grid.show(n, faceOf(this.puzzle, this.lamps, lit, n)));
      },
    });
    this.usables = this.grid.usables;
    board(onRight(half, z + 1.5, 1.6), LAMP_EXAMPLE, LAMP_EXAMPLE.lamps, 0.36);
    wallText(ctx, onRight(half, z - 1.1, 1.6), `ONE THAT IS DONE\n${LAMP_RULES.join("\n")}`, 2.9, 1.5, 0.092);
  }

  get done(): boolean {
    return lampsFit(this.puzzle, this.lamps);
  }

  get step(): Usable | null {
    const open = this.puzzle.walls.flatMap((wall, i) => (wall === null ? [i] : []));
    return this.usables[open.findIndex((i) => this.lamps[i] !== this.puzzle.lamps[i])] ?? null;
  }
}
