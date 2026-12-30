import { pick, type Rng } from "../core/rng";
import type { Picture } from "./art";
import { shuffled } from "./card-choice";
import { KINDS } from "./roof";
import { nameOf } from "./things";

/** Words that turn into other words in a mirror, and drawers that all use the same letters. */
export const MIRRORED = [
  { note: "STOP", answer: "POTS", drawers: ["POTS", "SPOT", "POST", "TOPS"] },
  { note: "TIDE", answer: "EDIT", drawers: ["EDIT", "DIET", "TIED", "TIDE"] },
  { note: "STAR", answer: "RATS", drawers: ["RATS", "ARTS", "TSAR", "STAR"] },
  { note: "LIVE", answer: "EVIL", drawers: ["EVIL", "VEIL", "VILE", "LIVE"] },
] as const;

/** From things that fit in a pocket to one that fits nowhere. Anything in one row is far bigger than anything in the row before. */
export const SIZES: readonly (readonly Picture[])[] = [["needle", "coin", "key"], ["mug", "shoe", "book"], ["chair", "ladder"], ["giraffe"], ["moon"]];

/** Four things, smallest first. */
export function makeSizes(rng: Rng): readonly Picture[] {
  const out = Math.floor(rng() * SIZES.length);
  return SIZES.filter((_, i) => i !== out).map((row) => pick(rng, row));
}

/** Three of a kind, and one that isn't. */
export function makeOdd(rng: Rng): { readonly name: string; readonly pictures: readonly Picture[]; readonly odd: number } {
  const { name, things, unlike } = pick(rng, KINDS);
  const stranger = pick(rng, KINDS[pick(rng, unlike)]!.things);
  const pictures = shuffled(rng, [...shuffled(rng, things).slice(0, 3), stranger]);
  return { name, pictures, odd: pictures.indexOf(stranger) };
}

/** Things on chairs. None of them has a riddle, so nobody mixes them up with what is on the stands. */
export const SEATED: readonly Picture[] = ["fish", "crab", "frog", "tie", "scarf", "saw", "bone", "basket", "apple"];
const CHAIRS = 5;

/** Five things in a row, and a sentence that fits one of them. */
export function makeSeats(rng: Rng): { readonly pictures: readonly Picture[]; readonly right: number; readonly clue: string } {
  const pictures = shuffled(rng, SEATED).slice(0, CHAIRS);
  // Two chairs with two more between them, one of which is ruled out.
  const first = Math.floor(rng() * (CHAIRS - 3));
  const ends = [first, first + 3];
  const not = pick(rng, ends);
  const right = not === first ? first + 2 : first + 1;
  const [a, b] = shuffled(rng, ends).map((i) => nameOf(pictures[i]!)) as [string, string];
  return { pictures, right, clue: `Under a chair between the ${a} and the ${b}, not next to the ${nameOf(pictures[not]!)}.` };
}
