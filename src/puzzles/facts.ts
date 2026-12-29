import type { Rng } from "../core/rng";
import type { Picture } from "./art";
import { shuffled } from "./card-choice";

/** Something you can say about a picture, and what it is true of. Nobody could argue about any of these. */
interface Fact {
  readonly yes: string;
  readonly no: string;
  readonly of: readonly Picture[];
}

/** What the cards can be about. */
export const SUBJECTS: readonly Picture[] = ["star", "bolt", "candle", "shoe", "hat", "glasses", "fish", "crab", "giraffe", "chair", "scissors", "book", "umbrella"];

export const FACTS: readonly Fact[] = [
  { yes: "You'd see it in the sky.", no: "You'd never see it in the sky.", of: ["star", "bolt"] },
  { yes: "It gives off light.", no: "It gives off no light.", of: ["star", "bolt", "candle"] },
  { yes: "People wear it.", no: "Nobody ever wears it.", of: ["shoe", "hat", "glasses"] },
  { yes: "It's alive.", no: "It isn't alive.", of: ["fish", "crab", "giraffe"] },
  { yes: "It lives in the sea.", no: "It doesn't live in the sea.", of: ["fish", "crab"] },
  { yes: "It has legs.", no: "It has no legs.", of: ["crab", "giraffe", "chair"] },
  { yes: "You can open and close it.", no: "You can't open or close it.", of: ["scissors", "book", "umbrella"] },
  { yes: "It's made for reading.", no: "It isn't made for reading.", of: ["book"] },
  { yes: "It's sold by the pair.", no: "It isn't sold by the pair.", of: ["shoe", "glasses", "scissors"] },
  { yes: "Somebody made it.", no: "Nobody made it.", of: ["candle", "shoe", "hat", "glasses", "chair", "scissors", "book", "umbrella"] },
  { yes: "It keeps the rain off you.", no: "It won't keep the rain off you.", of: ["umbrella", "hat"] },
  { yes: "It goes on your foot.", no: "It doesn't go on your foot.", of: ["shoe"] },
];

export interface Saying {
  readonly text: string;
  /** Could it be this one, going by that? */
  allows(picture: Picture): boolean;
}

/** Ways to write something from the wrong end. */
export const BACKWARDS = {
  letters: (text: string): string => [...text].reverse().join(""),
  words: (text: string): string => text.split(" ").reverse().join(" "),
} as const;

/** Everything true that can be said about this picture. */
export function truthsAbout(picture: Picture): Saying[] {
  return FACTS.map(({ yes, no, of }) => {
    const holds = of.includes(picture);
    return { text: holds ? yes : no, allows: (one) => of.includes(one) === holds };
  });
}

/** Three truths that leave only the real one, and never with one of them missing. Null if these pictures can't do it. */
export function threeTruths(rng: Rng, shown: readonly Picture[], real: Picture): Saying[] | null {
  const left = (truths: readonly Saying[]): number => shown.filter((picture) => truths.every((one) => one.allows(picture))).length;
  const truths = shuffled(rng, truthsAbout(real)).filter((one) => left([one]) < shown.length);
  for (const [i, a] of truths.entries()) {
    for (const [j, b] of truths.entries()) {
      if (j <= i || left([a, b]) < 2) continue;
      const c = truths.slice(j + 1).find((one) => left([a, b, one]) === 1 && left([a, one]) > 1 && left([b, one]) > 1);
      if (c) return [a, b, c];
    }
  }
  return null;
}

/** Pictures for the cards. Whichever of them turns out to be real, three truths can settle it. */
export function pickSubjects(rng: Rng, count: number): Picture[] {
  for (;;) {
    const shown = shuffled(rng, SUBJECTS).slice(0, count);
    if (shown.every((real) => threeTruths(rng, shown, real))) return shown;
  }
}
