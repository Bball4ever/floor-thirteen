import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import { CONFIG } from "../config";
import type { Motions } from "../core/motions";
import { TextPanel } from "../core/text-panel";
import { beside, carry, fixed, loose, shift, type WallAt } from "../floors/fixtures";
import type { FloorContext, Usable } from "../floors/types";
import type { Mark } from "./art";
import { PictureSheet } from "./pictures";

const LIT = "#ffd27a";
const INK = "#3a2a1c";
const BLANK = "\u2013";

/** Anything on a wall with one right answer. */
export interface Lock {
  readonly solved: boolean;
  readonly usables: readonly Usable[];
  /** The next right thing to press, or null once it is open. */
  readonly step: Usable | null;
}

interface Answered {
  readonly at: WallAt;
  /** Runs once, when the answer is right. */
  onSolved(): void;
  /** What the building says about a wrong answer. Under 15 words. */
  readonly wrong: string;
}

function refuse(ctx: FloorContext, line: string): void {
  ctx.mistake();
  ctx.say(line);
}

/** Numbers to turn, and a button to try them. They start out blank. */
export class Dials implements Lock {
  solved = false;
  readonly values: (number | null)[];
  private readonly dials: readonly Usable[];
  private readonly button: Usable;

  constructor(ctx: FloorContext, private readonly answers: readonly number[], options: Answered & { labels?: readonly string[]; button: string; /** What each dial can show, in place of the digits. */ faces?: readonly (readonly string[])[] }) {
    const { scope, sound } = ctx;
    const { at } = options;
    const apart = CONFIG.fixtures.dials;
    const middle = (i: number): number => (i - answers.length / 2) * apart;
    this.values = answers.map(() => null);
    fixed(scope, at, [middle(0) - apart * 0.55, middle(answers.length) + apart * 0.55, -0.34, options.labels ? 0.52 : 0.34, 0, 0.02], "#4d4038");
    this.dials = answers.map((_, i) => {
      const here = beside(at, middle(i), 0, 0.03);
      const digit = new TextPanel(scope, "dial", { width: 0.42, height: 0.52, size: 0.75, background: "#2c2c2c", at: here, facing: at.facing });
      digit.set(BLANK, LIT);
      if (options.labels) new TextPanel(scope, "dial-name", { width: 0.46, height: 0.16, size: 0.55, background: "#f7efd8", at: beside(at, middle(i), 0.4, 0.03), facing: at.facing }).set(options.labels[i]!, INK);
      return {
        spot: beside(here, 0, 0, 0.08), label: "Turn the dial",
        use: () => {
          const faces = options.faces?.[i];
          const now = (this.values[i] = ((this.values[i] ?? -1) + 1) % (faces?.length ?? 10));
          digit.set(faces?.[now] ?? String(now), LIT);
          sound.creak();
        },
      };
    });
    const knob = loose(scope, beside(at, middle(answers.length)), [-0.1, 0.1, -0.1, 0.1, 0.02, 0.09], "#b0413a", 0.35, "button");
    this.button = {
      spot: beside(at, middle(answers.length), 0, 0.12), label: options.button,
      use: () => {
        if (this.solved) return;
        if (this.values.includes(null)) return sound.thud();
        if (!this.right) return refuse(ctx, options.wrong);
        this.solved = true;
        knob.material = scope.material("#5fc26a", 0.8);
        sound.ding();
        options.onSolved();
      },
    };
  }

  private get right(): boolean {
    return this.values.every((value, i) => value === this.answers[i]);
  }

  get usables(): readonly Usable[] {
    return this.solved ? [] : [...this.dials, this.button];
  }

  get step(): Usable | null {
    if (this.solved) return null;
    return this.dials[this.values.findIndex((value, i) => value !== this.answers[i])] ?? this.button;
  }
}

/** Switches that are up or down, and a lever that tries them all at once. */
export class Switches implements Lock {
  solved = false;
  readonly up: boolean[];
  private readonly switches: readonly Usable[];
  private readonly lever: Usable;

  constructor(ctx: FloorContext, motions: Motions, private readonly answers: readonly boolean[], options: Answered & { lever: string }) {
    const { scope, sound } = ctx;
    const { at } = options;
    const apart = CONFIG.fixtures.switches;
    const middle = (i: number): number => (i - answers.length / 2) * apart;
    // They all start down.
    this.up = answers.map(() => false);
    fixed(scope, at, [middle(0) - apart * 0.6, middle(answers.length) + apart * 0.6, -0.26, 0.26, 0, 0.02], "#59636a");
    this.switches = answers.map((_, i) => {
      const here = beside(at, middle(i));
      fixed(scope, here, [-0.08, 0.08, -0.18, 0.18, 0.02, 0.03], "#e8e0cc");
      const handle = loose(scope, here, [-0.045, 0.045, -0.15, -0.03, 0.03, 0.1], "#2f2a28", 0, "switch");
      const self = this;
      return {
        spot: beside(here, 0, 0, 0.1),
        get label() {
          return `Switch ${i + 1}: ${self.up[i] ? "up" : "down"}`;
        },
        use: () => {
          this.up[i] = !this.up[i];
          shift(motions, at, handle, 0, this.up[i] ? 0.18 : -0.18);
          sound.tick();
        },
      };
    });
    const pull = loose(scope, beside(at, middle(answers.length)), [-0.04, 0.04, -0.05, 0.22, 0.02, 0.1], "#b0413a", 0.35, "lever");
    this.lever = {
      spot: beside(at, middle(answers.length), 0, 0.12), label: options.lever,
      use: () => {
        if (this.solved) return;
        if (!this.right) return refuse(ctx, options.wrong);
        this.solved = true;
        shift(motions, at, pull, 0, -0.2);
        sound.ding();
        options.onSolved();
      },
    };
  }

  private get right(): boolean {
    return this.up.every((up, i) => up === this.answers[i]);
  }

  get usables(): readonly Usable[] {
    return this.solved ? [] : [...this.switches, this.lever];
  }

  get step(): Usable | null {
    if (this.solved) return null;
    return this.switches[this.up.findIndex((up, i) => up !== this.answers[i])] ?? this.lever;
  }
}

/** Several things to press in the right order. Judged only once all of them are pressed, so the first wrong one gives nothing away. */
export class Order implements Lock {
  solved = false;
  readonly pressed: number[] = [];
  private readonly all: readonly Usable[];
  private readonly lamps: readonly Mesh[];

  /** `answer` lists the places, from left to right, in the order to press them. */
  constructor(private readonly ctx: FloorContext, private readonly answer: readonly number[], options: Omit<Answered, "at"> & { places: readonly WallAt[]; label(i: number): string; onPress?(i: number): void; /** They all go back to how they were. */ onWrong?(): void; /** Where the little lamp is: how far up, and how far out. */ lamp?: readonly [up: number, out: number] }) {
    const { scope, sound } = ctx;
    this.lamps = options.places.map((at) => loose(scope, beside(at, 0, ...(options.lamp ?? [0.36, 0] as const)), [-0.05, 0.05, -0.05, 0.05, 0, 0.05], "#4a4238", 0, "order-lamp"));
    this.all = options.places.map((at, i) => ({
      spot: beside(at, 0, 0, 0.1), label: options.label(i),
      use: () => {
        if (this.solved || this.pressed.includes(i)) return;
        this.pressed.push(i);
        sound.creak();
        options.onPress?.(i);
        this.show();
        if (this.pressed.length < answer.length) return;
        if (!this.pressed.every((at, n) => at === answer[n])) {
          this.pressed.length = 0;
          this.show();
          options.onWrong?.();
          return refuse(ctx, options.wrong);
        }
        this.solved = true;
        sound.ding();
        options.onSolved();
      },
    }));
  }

  private show(): void {
    const { scope } = this.ctx;
    this.lamps.forEach((lamp, i) => (lamp.material = this.pressed.includes(i) ? scope.material("#ffd45a", 1) : scope.material("#4a4238")));
  }

  get usables(): readonly Usable[] {
    return this.solved ? [] : this.all.filter((_, i) => !this.pressed.includes(i));
  }

  get step(): Usable | null {
    if (this.solved) return null;
    const next = this.answer.findIndex((place, n) => this.pressed[n] !== place);
    // Someone who went wrong has to finish before they can start again.
    const onTrack = this.pressed.every((place, n) => place === this.answer[n]);
    return onTrack ? this.all[this.answer[next]!]! : this.usables[0]!;
  }
}

/** A little door in the wall with a keyhole. */
export class WallSafe {
  open = false;
  readonly usable: Usable;
  private readonly note: TextPanel;

  constructor(ctx: FloorContext, motions: Motions, at: WallAt, options: { /** Do they have the key? */ key(): boolean; onOpen(): void; label?: string; color?: string }) {
    const { scope, sound } = ctx;
    const { label = "the wall safe", color = "#59636a" } = options;
    fixed(scope, at, [-0.36, 0.36, -0.32, 0.32, 0, 0.02], "#3a3230");
    this.note = new TextPanel(scope, "safe-note", { width: 0.62, height: 0.54, size: 0.45, background: "#fbf3dc", at: beside(at, 0, 0, 0.025), facing: at.facing });
    this.note.fade(0);
    const door = carry(
      loose(scope, at, [-0.33, 0.33, -0.29, 0.29, 0.03, 0.09], color, 0.05, "safe-door"),
      loose(scope, at, [-0.05, 0.05, -0.08, 0.08, 0.09, 0.1], "#d9b05a", 0.3), loose(scope, at, [-0.015, 0.015, -0.05, 0.02, 0.1, 0.104], "#17120e"),
      loose(scope, at, [0.2, 0.25, -0.12, 0.12, 0.09, 0.14], "#a9b4b2"),
    );
    const self = this;
    this.usable = {
      spot: beside(at, 0, 0, 0.12),
      get label() {
        return options.key() ? `Unlock ${label}` : `${label[0]!.toUpperCase()}${label.slice(1)} needs a key`;
      },
      use() {
        if (self.open) return;
        if (!options.key()) return sound.thud();
        self.open = true;
        shift(motions, at, door, -0.66, 0);
        sound.ding();
        options.onOpen();
      },
    };
  }

  /** What is written inside. */
  write(text: string): void {
    this.note.set(text, INK);
    this.note.fade(1);
  }
}

/** Pictures or words on small plates, side by side. */
export function plates(ctx: FloorContext, marks: readonly Mark[], places: readonly WallAt[], accent: string, size = 0.5): void {
  const sheet = new PictureSheet(ctx.scope, marks, accent);
  marks.forEach((_, i) => sheet.flat(i, beside(places[i]!, 0, 0, 0.02), places[i]!.facing, size));
}
