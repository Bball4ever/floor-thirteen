import type { WallAt } from "../floors/fixtures";
import type { FloorContext, Usable } from "../floors/types";
import type { Picture } from "./art";
import { nextTo } from "./paths";
import { nameOf } from "./things";
import { WallGrid, type Face } from "./wall-grid";

export const ROPE_RULES = ["Tie each pair together with one rope.", "Press one of a pair, then square after square, side by side.", "Ropes never cross, and no square stays empty."] as const;

const COLORS = ["#d8605a", "#5f8fd0", "#e0a93c", "#6fae6a", "#a274c0", "#e7894a"];

/** Two of everything, and a rope between each two. */
export class Ropes {
  /** What has been laid so far, from the end somebody started at. */
  readonly laid: number[][];
  readonly usables: readonly Usable[];
  private active = -1;
  private readonly grid: WallGrid;

  constructor(ctx: FloorContext, private readonly size: number, readonly ropes: readonly (readonly number[])[], pictures: readonly Picture[], options: { readonly at: WallAt; readonly cell: number; /** Already tied, only to look at. */ readonly solved?: boolean }) {
    const { at, cell, solved = false } = options;
    this.laid = ropes.map((rope) => (solved ? [...rope] : []));
    const faces: Face[] = [
      { color: "#d9cfb8" },
      ...ropes.flatMap((_, k): Face[] => {
        const color = COLORS[k]!;
        return [{ color, glow: 0.35 }, { color, glow: 0.55, mark: { text: "•" } }, { color: "#fffaf0", mark: { picture: pictures[k]! } }, { color, glow: 0.35, mark: { picture: pictures[k]! } }];
      }),
    ];
    const self = this;
    this.grid = new WallGrid(ctx, {
      at, columns: size, rows: size, cell, faces, start: this.look(),
      press: solved ? undefined : {
        can: () => true,
        label: (i) => {
          const end = self.endOf(i);
          return end >= 0 && !self.reaches(i) ? `Start at the ${nameOf(pictures[end]!)}` : self.owner(i) >= 0 && !self.reaches(i) ? "Go on from here" : "Put rope here";
        },
        use: (i) => self.press(i),
      },
    });
    this.usables = this.grid.usables;
  }

  private endOf(i: number): number {
    return this.ropes.findIndex((rope) => rope[0] === i || rope.at(-1) === i);
  }

  private owner(i: number): number {
    return this.laid.findIndex((rope) => rope.includes(i));
  }

  private tied(k: number): boolean {
    const rope = this.laid[k]!;
    return rope.length > 1 && this.endOf(rope.at(-1)!) === k;
  }

  /** Could the rope in hand go to this square next? */
  private reaches(i: number): boolean {
    const rope = this.laid[this.active];
    if (!rope?.length || !nextTo(this.size, this.size, rope.at(-1)!).includes(i)) return false;
    const end = this.endOf(i);
    return this.owner(i) < 0 && (end < 0 || end === this.active);
  }

  press(i: number): void {
    const [end, owner] = [this.endOf(i), this.owner(i)];
    if (this.reaches(i)) {
      this.laid[this.active]!.push(i);
      if (end >= 0) this.active = -1;
    } else if (end >= 0) {
      this.laid[end] = [i];
      this.active = end;
    } else if (owner >= 0) {
      // Whatever came after this square comes loose.
      this.laid[owner] = this.laid[owner]!.slice(0, this.laid[owner]!.indexOf(i) + 1);
      this.active = owner;
    }
    this.look().forEach((face, n) => this.grid.show(n, face));
  }

  private look(): number[] {
    return Array.from({ length: this.size ** 2 }, (_, i) => {
      const [end, owner] = [this.endOf(i), this.owner(i)];
      if (end >= 0) return 1 + end * 4 + (owner >= 0 ? 3 : 2);
      return owner < 0 ? 0 : 1 + owner * 4 + (owner === this.active && this.laid[owner]!.at(-1) === i ? 1 : 0);
    });
  }

  get done(): boolean {
    return this.laid.every((_, k) => this.tied(k)) && this.laid.flat().length === this.size ** 2;
  }

  get step(): Usable | null {
    const same = (k: number): boolean => this.laid[k]!.every((at, n) => at === this.ropes[k]![n]);
    // Anything laid the wrong way is started over first, so nothing is in the way.
    const wrong = this.ropes.findIndex((_, k) => !same(k));
    if (wrong >= 0) return this.usables[this.ropes[wrong]![0]!]!;
    const k = this.ropes.findIndex((rope, n) => this.laid[n]!.length < rope.length);
    if (k < 0) return null;
    const { length } = this.laid[k]!;
    if (!length) return this.usables[this.ropes[k]![0]!]!;
    return this.usables[k === this.active ? this.ropes[k]![length]! : this.laid[k]!.at(-1)!]!;
  }
}
