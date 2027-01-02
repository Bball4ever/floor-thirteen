import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { GameSound } from "../audio/sound";
import { CONFIG } from "../config";
import type { Rng } from "../core/rng";
import { beside, fixed, loose, type WallAt } from "../floors/fixtures";
import type { FloorContext, Usable } from "../floors/types";
import { shuffled } from "./card-choice";
import type { Lock } from "./locks";

/** Bulbs on a wall. Pressing one switches it and the ones right next to it. All of them have to be lit. */
export class Bulbs implements Lock {
  solved = false;
  readonly on: boolean[];
  /** What is left to press. Pressing the same one twice is the same as leaving it alone. */
  private readonly todo = new Set<number>();
  private readonly all: readonly Usable[];

  constructor(ctx: Pick<FloorContext, "scope" | "riddleRng"> & { readonly sound: Pick<GameSound, "tick" | "ding"> }, options: { readonly at: WallAt; readonly columns: number; readonly rows: number; /** How many presses away from done it starts. */ readonly presses: number; /** Smaller, for somewhere small. */ readonly scale?: number; onSolved(): void }) {
    const { scope, sound, riddleRng } = ctx;
    const { at, columns, rows, presses, scale = 1, onSolved } = options;
    const many = columns * rows;
    const [apart, half] = [CONFIG.bulbs.apart * scale, CONFIG.bulbs.half * scale];
    const place = (i: number): WallAt => beside(at, ((i % columns) - (columns - 1) / 2) * apart, ((rows - 1) / 2 - Math.floor(i / columns)) * apart);
    fixed(scope, at, [-(columns * apart) / 2 - 0.08, (columns * apart) / 2 + 0.08, -(rows * apart) / 2 - 0.08, (rows * apart) / 2 + 0.08, 0, 0.02], "#4a3626");
    const glows: Mesh[] = Array.from({ length: many }, (_, i) => {
      fixed(scope, place(i), [-half, half, -half, half, 0.02, 0.06], "#2f2a28");
      return loose(scope, place(i), [-half * 0.8, half * 0.8, -half * 0.8, half * 0.8, 0.06, 0.1], "#ffd978", 1, "bulb");
    });
    this.on = glows.map(() => true);
    const press = (i: number): void => {
      for (let n = 0; n < many; n++) {
        const [dx, dy] = [Math.abs((n % columns) - (i % columns)), Math.abs(Math.floor(n / columns) - Math.floor(i / columns))];
        if (dx + dy > 1) continue;
        this.on[n] = !this.on[n];
        glows[n]!.setEnabled(this.on[n]!);
      }
      if (!this.todo.delete(i)) this.todo.add(i);
    };
    for (const i of shuffled(riddleRng, glows.map((_, n) => n)).slice(0, presses)) press(i);
    this.all = glows.map((_, i) => ({
      spot: beside(place(i), 0, 0, 0.12),
      label: "Press this bulb",
      use: () => {
        if (this.solved) return;
        press(i);
        sound.tick();
        if (!this.on.every(Boolean)) return;
        this.solved = true;
        sound.ding();
        onSolved();
      },
    }));
  }

  /** Which ones to press, counted from the top left. */
  get left(): readonly number[] {
    return [...this.todo].sort((a, b) => a - b);
  }

  get usables(): readonly Usable[] {
    return this.solved ? [] : this.all;
  }

  get step(): Usable | null {
    return this.solved ? null : this.all[[...this.todo][0]!]!;
  }
}

/** Four lamps in a row, on or off. */
export type Row = readonly boolean[];
export const drawRow = (row: Row): string => row.map((on) => (on ? "●" : "○")).join("");

const PLACES = ["first", "second", "third", "last"];
/** Everything that could be said about a row, all of it short and none of it a sum. */
const SAYINGS: readonly { readonly text: string; fits(row: Row): boolean }[] = [
  ...PLACES.flatMap((place, i) => [
    { text: `The ${place} lamp is on.`, fits: (row: Row) => row[i]! },
    { text: `The ${place} lamp is off.`, fits: (row: Row) => !row[i]! },
  ]),
  { text: "The two ends match.", fits: (row) => row[0] === row[3] },
  { text: "The two ends are different.", fits: (row) => row[0] !== row[3] },
  { text: "The middle two match.", fits: (row) => row[1] === row[2] },
  { text: "The middle two are different.", fits: (row) => row[1] !== row[2] },
];

/** Every three sayings that together leave only this row, with none of the three to spare. */
function sayings(row: Row, rows: readonly Row[]): string[][] {
  const true_ = SAYINGS.filter(({ fits }) => fits(row));
  const left = (some: typeof true_): number => rows.filter((one) => some.every(({ fits }) => fits(one))).length;
  const found: string[][] = [];
  for (let a = 0; a < true_.length; a++) for (let b = a + 1; b < true_.length; b++) for (let c = b + 1; c < true_.length; c++) {
    const three = [true_[a]!, true_[b]!, true_[c]!];
    if (left(three) === 1 && three.every((one) => left(three.filter((other) => other !== one)) > 1)) found.push(three.map(({ text }) => text));
  }
  return found;
}

/** Rows for the cards. Whichever turns out to be real, three notes lead to it. */
export function pickRows(rng: Rng, many: number): Row[] {
  const every = Array.from({ length: 16 }, (_, bits) => [8, 4, 2, 1].map((bit) => (bits & bit) > 0));
  for (;;) {
    const rows = shuffled(rng, every).slice(0, many);
    if (rows.every((row) => sayings(row, rows).length > 0)) return rows;
  }
}

/** Three notes that fit this row and no other. */
export const describeRow = (rng: Rng, row: Row, rows: readonly Row[]): string[] => shuffled(rng, shuffled(rng, sayings(row, rows))[0]!);
export const fitsAll = (row: Row, notes: readonly string[]): boolean => notes.every((note) => SAYINGS.find(({ text }) => text === note)!.fits(row));
