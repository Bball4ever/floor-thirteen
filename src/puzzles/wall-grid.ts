import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import { beside, fixed, loose, type WallAt } from "../floors/fixtures";
import type { FloorContext, Usable } from "../floors/types";
import type { Mark } from "./art";
import { PictureSheet } from "./pictures";

/** What one square of a board can look like. */
export interface Face {
  readonly color: string;
  readonly glow?: number;
  readonly mark?: Mark;
}

export interface GridOptions {
  readonly at: WallAt;
  readonly columns: number;
  readonly rows: number;
  /** From the middle of one square to the next. */
  readonly cell: number;
  readonly faces: readonly Face[];
  /** What each square shows first, row by row from the top left. */
  readonly start: readonly number[];
  readonly quarters?: boolean;
  /** Something else changes it, so its squares are drawn one by one. */
  readonly changes?: boolean;
  /** Squares that can be pressed, and what that does. Left out, it is only something to look at. */
  readonly press?: { can(i: number): boolean; label(i: number): string; use(i: number): void };
}

/** A board of squares on a wall. What the squares mean is up to the puzzle. */
export class WallGrid {
  readonly shown: number[];
  readonly usables: readonly Usable[];
  private readonly sheet: PictureSheet | null;
  private readonly marks: readonly number[];
  /** Made the first time each square needs that face. */
  private readonly made: Map<number, Mesh[]>[];

  constructor(private readonly ctx: Pick<FloorContext, "scope"> & { readonly sound: Pick<FloorContext["sound"], "tick"> }, private readonly options: GridOptions) {
    const { at, columns, rows, cell, faces, start, press } = options;
    const { scope, sound } = ctx;
    // The same drawing on another color is still the same drawing.
    const marks = new Map(faces.flatMap(({ mark }) => (mark ? [[JSON.stringify(mark), mark] as const] : [])));
    this.sheet = marks.size ? new PictureSheet(scope, [...marks.values()], "", null) : null;
    this.marks = faces.map(({ mark }) => (mark ? [...marks.keys()].indexOf(JSON.stringify(mark)) : -1));
    const [w, h] = [(columns * cell) / 2 + 0.05, (rows * cell) / 2 + 0.05];
    fixed(scope, at, [-w, w, -h, h, 0, 0.02], "#4a3626");
    if (options.quarters) {
      fixed(scope, at, [-0.018, 0.018, -h, h, 0.02, 0.045], "#e0a93c", 0.3);
      fixed(scope, at, [-w, w, -0.018, 0.018, 0.02, 0.045], "#e0a93c", 0.3);
    }
    this.shown = start.map(() => -1);
    this.made = start.map(() => new Map());
    start.forEach((face, i) => this.show(i, face));
    this.usables = press
      ? start.flatMap((_, i) => (press.can(i) ? [{
        spot: beside(this.place(i), 0, 0, 0.05),
        get label() {
          return press.label(i);
        },
        use() {
          press.use(i);
          sound.tick();
        },
      }] : []))
      : [];
  }

  private place(i: number): WallAt {
    const { at, columns, rows, cell } = this.options;
    return beside(at, ((i % columns) - (columns - 1) / 2) * cell, ((rows - 1) / 2 - Math.floor(i / columns)) * cell);
  }

  show(i: number, face: number): void {
    if (this.shown[i] === face) return;
    this.made[i]!.get(this.shown[i]!)?.forEach((mesh) => mesh.setEnabled(false));
    this.shown[i] = face;
    const old = this.made[i]!.get(face);
    if (old) return old.forEach((mesh) => mesh.setEnabled(true));
    const { cell, faces, press, changes } = this.options;
    const { color, glow = 0.15 } = faces[face]!;
    const half = cell * 0.45;
    const slab = [-half, half, -half, half, 0.02, 0.035] as const;
    const meshes: Mesh[] = [];
    // Nobody can change it: drawn together with everything else that never moves.
    if (press || changes) meshes.push(loose(this.ctx.scope, this.place(i), slab, color, glow, "square"));
    else fixed(this.ctx.scope, this.place(i), slab, color, glow);
    if (this.marks[face]! >= 0) meshes.push(this.sheet!.flat(this.marks[face]!, beside(this.place(i), 0, 0, 0.04), this.options.at.facing, cell * 0.86));
    this.made[i]!.set(face, meshes);
  }
}
