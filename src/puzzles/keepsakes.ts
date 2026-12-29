import { pick, type Rng } from "../core/rng";
import type { FloorDef } from "../floors/types";
import type { Picture } from "./art";
import { shuffled } from "./card-choice";
import { OBJECTS } from "./riddles";
import { nameOf } from "./things";

/** Mugs aren't part of any other puzzle, so their riddles live here. */
const MUG = ["I hold your coffee by one ear.", "I start the day full of coffee and end it in the sink.", "Fill me every morning, or nobody gets any work done."];
/** Fine in other rooms, but these would fit two keepsakes: a bottle and a mug, or glasses and a bottle. */
const TWO_ANSWERS = ["I offer you a drink and never take a sip.", "You look right through me, and I don't mind."];
const GLASSES = "I make the small print bigger, right in front of your eyes.";
export function riddlesFor(picture: Picture): readonly string[] {
  if (picture === "mug") return MUG;
  const clear = OBJECTS[picture]!.filter((riddle) => !TWO_ANSWERS.includes(riddle));
  return picture === "glasses" ? [...clear, GLASSES] : clear;
}

/** One thing from one floor. */
export interface Keepsake {
  readonly picture: Picture;
  readonly name: string;
  /** Where in the run it came from, counting from 1. */
  readonly floor: number;
  /** What the machine on the roof asks for it with. It is about the thing itself, so there is nothing to remember. */
  readonly riddle: string;
  /** Scratched on the back, from 2 to 8. */
  readonly number: number;
}

export const withArticle = (name: string): string => (name.endsWith("s") ? name : `${/^[aeiou]/.test(name) ? "an" : "a"} ${name}`);

export function makeKeepsakes(rng: Rng, floors: readonly FloorDef[]): Keepsake[] {
  return floors.flatMap(({ keepsake }, i) =>
    keepsake ? [{ picture: keepsake.picture, name: nameOf(keepsake.picture), floor: i + 1, riddle: pick(rng, riddlesFor(keepsake.picture)), number: 2 + Math.floor(rng() * 7) }] : [],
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
