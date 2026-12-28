import type { Rng } from "../core/rng";
import type { Picture } from "./art";
import { shuffled } from "./card-choice";

/** What the three dummies wear, from left to right. */
export type Outfit = readonly [Picture, Picture, Picture];

interface Sign {
  text: string;
  fits(outfit: Outfit): boolean;
}

/** Every way to dress three dummies from these clothes. */
export function outfits(clothes: readonly Picture[]): Outfit[] {
  return clothes.flatMap((a) => clothes.flatMap((b) => clothes.filter((c) => a !== b && a !== c && b !== c).map((c): Outfit => [a, b, c])));
}

/** Everything a sign could say about these clothes. */
function everySign(clothes: readonly Picture[]): Sign[] {
  const signs: Sign[] = [];
  for (const a of clothes) {
    const is = a === "glasses" ? "are" : "is";
    signs.push(
      { text: `The ${a} ${is} at one end.`, fits: (o) => o[0] === a || o[2] === a },
      { text: `The ${a} ${is} in the window, but not on the left.`, fits: (o) => o.indexOf(a) > 0 },
      { text: `The ${a} ${is} in the window, but not on the right.`, fits: (o) => o[0] === a || o[1] === a },
    );
    for (const b of clothes) {
      if (a === b) continue;
      signs.push({ text: `The ${a} ${is} somewhere to the left of the ${b}.`, fits: (o) => o.includes(a) && o.indexOf(a) < o.indexOf(b) });
      if (a > b) continue;
      signs.push(
        { text: `The ${a} and the ${b} stand side by side.`, fits: (o) => o.includes(a) && o.includes(b) && (o[1] === a || o[1] === b) },
        { text: `The ${a} and the ${b} are both here, but never side by side.`, fits: (o) => o[1] !== a && o[1] !== b && o.includes(a) && o.includes(b) },
      );
    }
  }
  return signs;
}

/** Three signs that together allow exactly one outfit. Leave any one out and there is more than one. */
export function makeSigns(rng: Rng, clothes: readonly Picture[], outfit: Outfit): string[] {
  const all = outfits(clothes);
  const count = (signs: readonly Sign[]): number => all.filter((one) => signs.every(({ fits }) => fits(one))).length;
  const signs = shuffled(rng, everySign(clothes).filter(({ fits }) => fits(outfit)));
  for (const [i, a] of signs.entries()) {
    for (const [j, b] of signs.entries()) {
      if (j <= i || count([a, b]) < 2) continue;
      const c = signs.slice(j + 1).find((one) => count([a, b, one]) === 1 && count([a, one]) > 1 && count([b, one]) > 1);
      if (c) return [a, b, c].map(({ text }) => text);
    }
  }
  throw new Error("No three signs settle this outfit");
}
