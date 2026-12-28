import { pick, type Rng } from "../core/rng";
import type { FloorDef } from "../floors/types";
import type { Picture } from "./art";
import { shuffled } from "./card-choice";
import { nameOf } from "./things";

/** One thing from one floor. */
export interface Keepsake {
  readonly picture: Picture;
  readonly name: string;
  /** Where in the run it came from, counting from 1. */
  readonly floor: number;
  /** What the machine says about where it came from. */
  readonly memory: string;
  /** Scratched on the back, from 2 to 8. */
  readonly number: number;
}

export const withArticle = (name: string): string => (name.endsWith("s") ? name : `${/^[aeiou]/.test(name) ? "an" : "a"} ${name}`);

export function makeKeepsakes(rng: Rng, floors: readonly FloorDef[]): Keepsake[] {
  return floors.flatMap(({ keepsake }, i) =>
    keepsake ? [{ picture: keepsake.picture, name: nameOf(keepsake.picture), floor: i + 1, memory: pick(rng, keepsake.memories), number: 2 + Math.floor(rng() * 7) }] : [],
  );
}

export interface Order {
  /** What the machine wants, from left to right. */
  readonly wanted: readonly Keepsake[];
  /** What it says about the crank, once it has them. */
  readonly verse: readonly string[];
  readonly turns: number;
}

const PLACES = ["first", "second", "third", "fourth"] as const;

/** What the machine on the roof wants back, and how far to crank it with the numbers on their backs. */
export function makeOrder(rng: Rng, keepsakes: readonly Keepsake[], most: number): Order {
  const wanted = shuffled(rng, keepsakes).slice(0, most);
  if (wanted.length < 3) return { wanted, verse: ["Turn once for each: the number on the first."], turns: wanted[0]?.number ?? 0 };
  const at = shuffled(rng, wanted.map((_, i) => i));
  const [a, b, c] = at as [number, number, number];
  const sum = wanted[a]!.number + wanted[b]!.number;
  // Two numbers of at least 2 are not always more than the third.
  const less = sum - wanted[c]!.number >= 2;
  return {
    wanted,
    verse: [`Turn once for each: the ${PLACES[a]} and the ${PLACES[b]}.`, less ? `Then take away the ${PLACES[c]}.` : `Then add the ${PLACES[c]}.`],
    turns: less ? sum - wanted[c]!.number : sum + wanted[c]!.number,
  };
}
