import type { Harness } from "./harness";

/** How long a test player stands and reads before going anywhere on a floor with something to work out. */
export const READS = 5;
/** Even careful people get it wrong this often, and pay for it. */
const MISREADS = 0.25;

/** Call once, as the floor starts. Returns the mistakes made that way, so they aren't blamed on the floor. */
export function mayMisread(h: Harness, rng: () => number): number {
  if (!h.game.instance.clue || rng() >= MISREADS) return 0;
  h.game.mistake();
  return 1;
}

/** How long a note takes to read once it is found, and a new clue to read, think about and look around for. */
const CLUE_SECONDS = 2.5;
const TRAIL_SECONDS = 6;

/** Stops to read every clue that goes into the notebook. */
export class Study {
  /** How many clues the notebook had, and how long is left to read the newest. */
  private known = 0;
  private clue: string | undefined;
  private left = 0;

  constructor(private readonly h: Harness) {}

  /** Call every frame. True while reading a clue that was just found. */
  reading(dt: number): boolean {
    const lines = this.h.game.instance.notebook?.lines.length ?? 0;
    const { trail, clue } = this.h.game.instance;
    if (lines > this.known) this.left = CLUE_SECONDS;
    if (trail && this.clue !== undefined && clue !== this.clue) this.left = TRAIL_SECONDS;
    this.known = lines;
    this.clue = clue;
    return (this.left -= dt) > 0;
  }
}

/** Does the sum in the two parts of the fine print, the way a person would. */
export function readPrint(parts: readonly [string, string]): number {
  // Only people count, and they are always on the first line.
  const [first, then] = parts.map((part) => part.split("\n")[0]) as [string, string];
  const numbers = (text: string): [number, number] => text.replace(/Part \d:/, "").match(/\d+/g)?.map(Number) as [number, number];
  const [a, b] = numbers(first);
  const start = first.includes("cut in half") ? a / 2 : first.includes("teams") ? a * b : a - b;
  if (then.includes("half")) return start / 2;
  return then.includes("quit") ? start - numbers(then)[0] : start + numbers(then)[0];
}
