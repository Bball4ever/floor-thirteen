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

export interface Lie {
  readonly text: string;
  /** The same thing, said truthfully. */
  readonly truth: string;
  /** Could it still be this one, once you know the sentence is false? */
  allows(picture: Picture): boolean;
}

/** Written from the wrong end. */
export const backwards = (text: string): string => [...text].reverse().join("");

/** Everything false that can be said about this picture. */
export function liesAbout(picture: Picture): Lie[] {
  return FACTS.map(({ yes, no, of }) => {
    const holds = of.includes(picture);
    return { text: holds ? no : yes, truth: holds ? yes : no, allows: (one) => of.includes(one) === holds };
  });
}

/** Three lies that leave only the real one, and never with one of them missing. Null if these pictures can't do it. */
export function threeLies(rng: Rng, shown: readonly Picture[], real: Picture): Lie[] | null {
  const left = (lies: readonly Lie[]): number => shown.filter((picture) => lies.every((lie) => lie.allows(picture))).length;
  const lies = shuffled(rng, liesAbout(real)).filter((lie) => left([lie]) < shown.length);
  for (const [i, a] of lies.entries()) {
    for (const [j, b] of lies.entries()) {
      if (j <= i || left([a, b]) < 2) continue;
      const c = lies.slice(j + 1).find((one) => left([a, b, one]) === 1 && left([a, one]) > 1 && left([b, one]) > 1);
      if (c) return [a, b, c];
    }
  }
  return null;
}

/** Pictures for the cards. Whichever of them turns out to be real, three lies can settle it. */
export function pickSubjects(rng: Rng, count: number): Picture[] {
  for (;;) {
    const shown = shuffled(rng, SUBJECTS).slice(0, count);
    if (shown.every((real) => threeLies(rng, shown, real))) return shown;
  }
}
