import type { Notebook, Usable } from "../floors/types";

/** One part of a room's puzzle. Solving it leads to the next. */
export interface Link {
  /** At the top of the screen while this is what comes next. Under 15 words, one line. */
  readonly clue: string;
  /** What getting this far has told them. It stays in the notebook. */
  readonly note?: string;
  /** What belongs to this part and can be pressed. */
  readonly usables?: readonly Usable[];
  /** The next right thing to press, or null when it takes something else. */
  readonly step: Usable | null;
  /** From a nudge to the plain answer. */
  readonly hints: readonly string[];
}

/** A room's puzzle from the first clue to the keycard. Every part leads to the next, and what is solved stays solved. */
export class Trail {
  /** Which part comes next. */
  at = 0;

  constructor(readonly links: readonly Link[], private readonly heading = "") {}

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
    return this.now.step;
  }

  /** Everything that isn't behind them. Clever people may try a later lock early. */
  get usables(): readonly Usable[] {
    return [...new Set(this.links.slice(this.at).flatMap(({ usables = [] }) => usables))];
  }

  get notebook(): Notebook {
    const lines = this.links.slice(0, this.at + 1).flatMap(({ note }) => (note ? [note] : []));
    return { heading: this.heading, lines, enough: this.done };
  }
}
