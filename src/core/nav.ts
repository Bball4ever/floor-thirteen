import type { FloorInstance } from "../floors/types";
import { overlaps, type Box } from "./physics";

const CELL = 0.5;
/** Highest cost a cell may have. Keeps the longest path inside what a Field can hold. */
const MAX_COST = 10;

/** Steps to a target from every cell. -1 means it can't be reached. */
export type Field = Int16Array;

/** A walkable grid over a floor, used to find paths around furniture. */
export class NavGrid {
  readonly free: Uint8Array;
  private readonly cols: number;
  private readonly rows: number;
  private readonly buckets: number[][] = Array.from({ length: MAX_COST + 1 }, () => []);

  /** `allowed` can rule out places that are open but off limits. */
  constructor(
    private readonly bounds: FloorInstance["bounds"],
    solids: Iterable<Box>,
    halfWidth: number,
    allowed: (x: number, z: number) => boolean = () => true,
    /** Heights a walker takes up. On a ceiling, that's just under it. */
    [minY, maxY]: readonly [number, number] = [0.1, 1.7],
    /** Width of a grid cell. */
    private readonly step: number = CELL,
  ) {
    this.cols = Math.round((bounds.maxX - bounds.minX) / this.step);
    this.rows = Math.round(bounds.maxZ / this.step);
    this.free = new Uint8Array(this.cols * this.rows);
    this.free.fill(1);
    const body = { minX: 0, maxX: 0, minY, maxY, minZ: 0, maxZ: 0 };
    // Each solid only blocks the few cells near it, so go solid by solid instead of asking every cell about all of them.
    for (const box of solids) {
      if (minY >= box.maxY || maxY <= box.minY) continue;
      const near = (at: number, from: number): number => Math.floor((at - from) / this.step - 0.5);
      const [left, right] = [Math.max(0, near(box.minX - halfWidth, bounds.minX)), Math.min(this.cols - 1, near(box.maxX + halfWidth, bounds.minX) + 1)];
      const [front, back] = [Math.max(0, near(box.minZ - halfWidth, 0)), Math.min(this.rows - 1, near(box.maxZ + halfWidth, 0) + 1)];
      for (let row = front; row <= back; row++) {
        for (let col = left; col <= right; col++) {
          const cell = row * this.cols + col;
          if (!this.free[cell]) continue;
          const { x, z } = this.center(cell);
          [body.minX, body.maxX, body.minZ, body.maxZ] = [x - halfWidth, x + halfWidth, z - halfWidth, z + halfWidth];
          if (overlaps(body, box)) this.free[cell] = 0;
        }
      }
    }
    for (let i = 0; i < this.free.length; i++) {
      if (!this.free[i]) continue;
      const { x, z } = this.center(i);
      if (!allowed(x, z)) this.free[i] = 0;
    }
  }

  cell(x: number, z: number): number {
    const col = Math.max(0, Math.min(this.cols - 1, Math.floor((x - this.bounds.minX) / this.step)));
    const row = Math.max(0, Math.min(this.rows - 1, Math.floor(z / this.step)));
    return row * this.cols + col;
  }

  center(cell: number): { x: number; z: number } {
    return {
      x: this.bounds.minX + ((cell % this.cols) + 0.5) * this.step,
      z: (Math.floor(cell / this.cols) + 0.5) * this.step,
    };
  }

  get size(): number {
    return this.free.length;
  }

  /**
   * Distances to a point. If the point is inside something, the nearest open cell stands in for it.
   * `cost` makes some cells longer to cross (1 to MAX_COST), so paths bend around them.
   */
  fieldTo(x: number, z: number, out: Field = new Int16Array(this.free.length), cost?: Uint8Array): Field {
    out.fill(-1);
    const start = this.nearestFree(x, z);
    if (start < 0) return out;
    // Cells wait in the bucket for their distance, so they are always settled nearest first.
    const buckets = this.buckets;
    for (const bucket of buckets) bucket.length = 0;
    buckets[0]!.push(start);
    let waiting = 1;
    for (let distance = 0; waiting > 0; distance++) {
      const bucket = buckets[distance % buckets.length]!;
      while (bucket.length) {
        const cell = bucket.pop()!;
        waiting--;
        if (out[cell] !== -1) continue;
        out[cell] = distance;
        const next = buckets[(distance + (cost?.[cell] ?? 1)) % buckets.length]!;
        const col = cell % this.cols;
        const visit = (to: number): void => {
          if (!this.free[to] || out[to] !== -1) return;
          next.push(to);
          waiting++;
        };
        if (col > 0) visit(cell - 1);
        if (col < this.cols - 1) visit(cell + 1);
        if (cell >= this.cols) visit(cell - this.cols);
        if (cell < this.free.length - this.cols) visit(cell + this.cols);
      }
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
