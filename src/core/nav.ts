import type { FloorInstance } from "../floors/types";
import { overlaps, type Box } from "./physics";

const CELL = 0.5;

/** Steps to a target from every cell. -1 means it can't be reached. */
export type Field = Int16Array;

/** A walkable grid over a floor, used to find paths around furniture. */
export class NavGrid {
  readonly free: Uint8Array;
  private readonly cols: number;
  private readonly rows: number;
  private readonly queue: Int32Array;

  /** `allowed` can rule out places that are open but off limits. */
  constructor(
    private readonly bounds: FloorInstance["bounds"],
    solids: Iterable<Box>,
    halfWidth: number,
    allowed: (x: number, z: number) => boolean = () => true,
  ) {
    this.cols = Math.round((bounds.maxX - bounds.minX) / CELL);
    this.rows = Math.round(bounds.maxZ / CELL);
    this.free = new Uint8Array(this.cols * this.rows);
    this.queue = new Int32Array(this.free.length);
    const boxes = [...solids];
    for (let i = 0; i < this.free.length; i++) {
      const { x, z } = this.center(i);
      const body = { minX: x - halfWidth, maxX: x + halfWidth, minY: 0.1, maxY: 1.7, minZ: z - halfWidth, maxZ: z + halfWidth };
      this.free[i] = Number(allowed(x, z) && !boxes.some((box) => overlaps(body, box)));
    }
  }

  cell(x: number, z: number): number {
    const col = Math.max(0, Math.min(this.cols - 1, Math.floor((x - this.bounds.minX) / CELL)));
    const row = Math.max(0, Math.min(this.rows - 1, Math.floor(z / CELL)));
    return row * this.cols + col;
  }

  center(cell: number): { x: number; z: number } {
    return {
      x: this.bounds.minX + ((cell % this.cols) + 0.5) * CELL,
      z: (Math.floor(cell / this.cols) + 0.5) * CELL,
    };
  }

  /** Distances to a point. If the point is inside something, the nearest open cell stands in for it. */
  fieldTo(x: number, z: number, out: Field = new Int16Array(this.free.length)): Field {
    out.fill(-1);
    const start = this.nearestFree(x, z);
    if (start < 0) return out;
    let head = 0;
    let tail = 0;
    this.queue[tail++] = start;
    out[start] = 0;
    while (head < tail) {
      const cell = this.queue[head++]!;
      const col = cell % this.cols;
      const visit = (next: number): void => {
        if (this.free[next] && out[next] === -1) {
          out[next] = out[cell]! + 1;
          this.queue[tail++] = next;
        }
      };
      if (col > 0) visit(cell - 1);
      if (col < this.cols - 1) visit(cell + 1);
      if (cell >= this.cols) visit(cell - this.cols);
      if (cell < this.free.length - this.cols) visit(cell + this.cols);
    }
    return out;
  }

  /** The middle of the next cell on the way, or null when there or cut off. Never cuts corners. */
  next(field: Field, x: number, z: number): { x: number; z: number } | null {
    const from = this.cell(x, z);
    const here = field[from]!;
    if (here === 0) return null;
    const col = from % this.cols;
    const row = Math.floor(from / this.cols);
    const at = (c: number, r: number): number =>
      c < 0 || r < 0 || c >= this.cols || r >= this.rows ? -1 : field[r * this.cols + c]!;
    let best = here < 0 ? Infinity : here;
    let found = -1;
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        const value = at(col + dc, row + dr);
        if (value < 0 || value >= best) continue;
        if (dr && dc && (at(col + dc, row) < 0 || at(col, row + dr) < 0)) continue;
        best = value;
        found = (row + dr) * this.cols + col + dc;
      }
    }
    return found < 0 ? null : this.center(found);
  }

  private nearestFree(x: number, z: number): number {
    const here = this.cell(x, z);
    if (this.free[here]) return here;
    let best = -1;
    let bestDistance = Infinity;
    for (let i = 0; i < this.free.length; i++) {
      if (!this.free[i]) continue;
      const c = this.center(i);
      const d = (c.x - x) ** 2 + (c.z - z) ** 2;
      if (d < bestDistance) [best, bestDistance] = [i, d];
    }
    return best;
  }
}
