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
