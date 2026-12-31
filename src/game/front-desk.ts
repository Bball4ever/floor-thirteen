import { CONFIG } from "../config";

export interface DeskState {
  /** The clearest hint paid for so far, for whatever the player is working on now. */
  readonly text: string;
  /** What the next one costs, or null when there is nothing more to say. */
  readonly cost: number | null;
  /** They have been at the same thing for a while. */
  readonly stuck: boolean;
}

/** Sells hints. Each part of a puzzle has its own, from vague to plain, and each one costs more time than the last. */
export class FrontDesk {
  /** How many hints were bought for each part. Going back to one finds them still there. */
  private readonly bought = new Map<string, number>();
  private hints: readonly string[] = [];
  private at = "";
  private quiet = 0;

  /** A new floor. */
  reset(): void {
    this.bought.clear();
    this.hints = [];
    this.at = "";
    this.quiet = 0;
  }

  /** Call every step, with the hints for what the player is working on now. */
  update(dt: number, hints: readonly string[]): void {
    // The last one is the plain answer, and that can change while the task stays the same.
    const at = hints.slice(0, -1).join("\n");
    if (at !== this.at) this.quiet = 0;
    this.quiet += dt;
    this.at = at;
    this.hints = hints;
  }

  private get used(): number {
    return this.bought.get(this.at) ?? 0;
  }

  get state(): DeskState {
    const { costs, stuckAfter } = CONFIG.frontDesk;
    const { used, hints } = this;
    const cost = used < hints.length ? costs[Math.min(used, costs.length - 1)]! : null;
    return { text: hints[used - 1] ?? "", cost, stuck: cost !== null && this.quiet > stuckAfter };
  }

  /** Buys the next hint and says what it cost. Nothing is sold to anyone who can't afford it. */
  call(secondsLeft: number): number | null {
    const { cost } = this.state;
    if (cost === null || secondsLeft <= cost) return null;
    this.bought.set(this.at, this.used + 1);
    this.quiet = 0;
    return cost;
  }
}
