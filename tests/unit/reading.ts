import type { Vec3 } from "../../src/core/physics";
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

/** How long one sign takes, once it is close enough to read, and how close that is. */
const SIGN_SECONDS = 2.5;
const SIGN_RANGE = 2.6;

/** Walks to every sign on the floor before trying anything, nearest first. */
export class Study {
  private readonly unread: Vec3[];
  private spent = 0;
  /** How many clues the notebook had, and how long is left to read the newest. */
  private known = 0;
  private left = 0;

  constructor(private readonly h: Harness) {
    this.unread = [...(h.game.instance.notes ?? [])];
  }

  /** Where the next sign is, or null once they are all read. */
  get goal(): Vec3 | null {
    const { x, z } = this.h.player.pos;
    this.unread.sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z));
    return this.unread[0] ?? null;
  }

  /** Call every frame. True while standing at a sign, or over a clue that was just found. */
  reading(dt: number): boolean {
    const lines = this.h.game.instance.notebook?.lines.length ?? 0;
    if (lines > this.known) this.left = SIGN_SECONDS;
    this.known = lines;
    if ((this.left -= dt) > 0) return true;
    const { goal } = this;
    const { x, z } = this.h.player.pos;
    if (!goal || Math.hypot(goal.x - x, goal.z - z) > SIGN_RANGE) return false;
    this.spent += dt;
    if (this.spent >= SIGN_SECONDS) {
      this.spent = 0;
      this.unread.shift();
    }
    return true;
  }
}

/** Does the sum in the two parts of the fine print, the way a person would. */
export function readPrint([first, then]: readonly [string, string]): number {
  const numbers = (text: string): [number, number] => text.replace(/Part \d:/, "").match(/\d+/g)?.map(Number) as [number, number];
  const [a, b] = numbers(first);
  const start = first.includes("cut in half") ? a / 2 : first.includes("teams") ? a * b : a - b;
  if (then.includes("half")) return start / 2;
  return then.includes("quit") ? start - numbers(then)[0] : start + numbers(then)[0];
}
