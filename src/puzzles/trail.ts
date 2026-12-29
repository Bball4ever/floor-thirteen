import type { Vec3 } from "../core/physics";
import type { FloorContext, Notebook, Usable } from "../floors/types";

/** One part of a room's puzzle. Solving it leads to the next. */
export interface Link {
  /** At the top of the screen while this is what comes next. Under 15 words, one line. */
  readonly clue: string;
  /** What getting this far has told them. It stays in the notebook. */
  readonly note?: string;
  /** Everything that belongs to this part and can be pressed. All of it from the start, so nothing else gets hung too close. */
  readonly usables?: readonly Usable[];
  /** Nothing here works until the part before it is solved, because that is what puts it there. */
  readonly placed?: boolean;
  /** The next right thing to press, or null when it takes something else. */
  readonly step?: Usable | null;
  /** For parts that are solved by looking, not pressing. The floor decides when they have seen it. */
  readonly look?: { readonly spot: Vec3; see(): void };
  /** From a nudge to the plain answer. */
  readonly hints: readonly string[];
}

/** A room's puzzle from the first clue to the keycard. Every part leads to the next, and what is solved stays solved. */
export class Trail {
  /** Which part comes next. */
  at = 0;

  /** Where any of it is, so a hidden safe or cat never ends up on top of it. */
  readonly spots: readonly Vec3[];

  constructor(readonly links: readonly Link[], private readonly heading = "") {
    this.spots = links.flatMap(({ usables = [], look }) => [...usables.map(({ spot }) => spot), ...(look ? [look.spot] : [])]);
  }

  /** Part `i` is solved. Solving a later one first counts for everything before it. */
  solve(i: number): void {
    this.at = Math.max(this.at, Math.min(this.links.length - 1, i + 1));
  }

  private get now(): Link {
    return this.links[this.at]!;
  }

  /** Nothing left but the last part, which is usually the keycard. */
  get done(): boolean {
    return this.at === this.links.length - 1;
  }

  get clue(): string {
    return this.now.clue;
  }

  get hints(): readonly string[] {
    return this.now.hints;
  }

  get step(): Usable | null {
    return this.now.step ?? null;
  }

  get look(): Link["look"] | null {
    return this.now.look ?? null;
  }

  /** Everything that isn't behind them. Clever people may try a later lock early. */
  get usables(): readonly Usable[] {
    return [...new Set(this.links.slice(this.at).flatMap(({ usables = [], placed }, i) => (placed && i ? [] : usables)))];
  }

  get notebook(): Notebook {
    const lines = this.links.slice(0, this.at + 1).flatMap(({ note }) => (note ? [note] : []));
    return { heading: this.heading, lines, enough: this.done };
  }
}

/** Several things, and the clue fits one of them. A wrong one costs time, and isn't offered again. */
export class PickOne {
  solved = false;
  /** Every one of them, tried or not. */
  readonly all: readonly Usable[];
  private readonly tried = new Set<number>();

  constructor(ctx: FloorContext, options: readonly { readonly spot: Vec3; readonly label: string }[], private readonly right: number, onRight: () => void, wrong: string, onWrong = (): void => {}) {
    this.all = options.map(({ spot, label }, i) => ({
      spot, label,
      use: () => {
        if (this.solved || this.tried.has(i)) return;
        if (i === right) {
          this.solved = true;
          ctx.sound.creak();
          onRight();
          return;
        }
        this.tried.add(i);
        ctx.mistake();
        ctx.say(wrong);
        onWrong();
      },
    }));
  }

  /** What is left to try. */
  get usables(): readonly Usable[] {
    return this.solved ? [] : this.all.filter((_, i) => !this.tried.has(i));
  }

  get step(): Usable | null {
    return this.solved ? null : this.all[this.right]!;
  }
}

/** Adds everything the game asks a floor about its puzzle, straight from the trail. */
export function follow<T extends object>(trail: Trail, floor: T): T & { readonly trail: Trail; readonly clue: string; readonly notebook: Notebook; readonly hints: readonly string[]; readonly usables: readonly Usable[]; nextStep(): Usable | null } {
  const get = <V>(read: () => V): PropertyDescriptor => ({ get: read, enumerable: true, configurable: true });
  return Object.defineProperties(floor, {
    trail: { value: trail, enumerable: true },
    clue: get(() => trail.clue),
    notebook: get(() => trail.notebook),
    hints: get(() => trail.hints),
    usables: get(() => trail.usables),
    nextStep: { value: () => trail.step, enumerable: true, writable: true },
  }) as ReturnType<typeof follow<T>>;
}
