import { pick, type Rng } from "../core/rng";
import type { Picture } from "./art";
import { shuffled } from "./card-choice";

interface Word {
  /** Everything here that this word could be about. Always more than one, so no word is enough by itself. */
  readonly fits: readonly Picture[];
  /** "Which word am I?" */
  readonly riddles: readonly string[];
}

/** The words that can be missing from each blank in the poem. */
export const BLANKS: readonly Record<string, Word>[] = [
  {
    rain: { fits: ["hat", "shoe", "umbrella"], riddles: ["I fill the puddles and wash the windows.", "I drum on the roof, and I have no hands."] },
    snow: { fits: ["hat", "shoe", "scarf", "blanket"], riddles: ["Roll me up, add a carrot, and I'm a man.", "I'm white and quiet, and I'm gone by spring."] },
    night: { fits: ["book", "blanket"], riddles: ["Owls wait up for me. The sun never does.", "I come after evening, and I leave before dawn."] },
  },
  {
    wore: { fits: ["hat", "shoe", "scarf"], riddles: ["What the king did with his crown.", "What you did with your pajamas, all night long."] },
    opened: { fits: ["umbrella", "book"], riddles: ["What you did to every present on your birthday.", "What you did to the door before you walked in."] },
    folded: { fits: ["umbrella", "scarf", "blanket"], riddles: ["What you did to paper to make it fly.", "What you did to a map to fit it in your pocket."] },
  },
  {
    head: { fits: ["hat", "umbrella"], riddles: ["A nail has one. A bed has one. So do you.", "It nods when you agree."] },
    feet: { fits: ["shoe", "blanket"], riddles: ["Three of them make a yard. You only have two.", "They do all the walking. Your toes just ride along."] },
    shoulders: { fits: ["scarf", "blanket"], riddles: ["You shrug them when you don't know.", "Parrots and backpacks both ride on them."] },
    lap: { fits: ["book", "blanket"], riddles: ["You have one until you stand up.", "Runners finish one. Cats fall asleep on one."] },
  },
];

/** The same poem for everything it could be about, so only the missing words tell. */
export const POEM = [
  "Whenever the (1)____ came, I'd not go without it.",
  "I (2)____ it with care, and I still dream about it.",
  "I kept it right over my (3)____. Now it's lost.",
  "Bring it to Nobody, whatever the cost.",
].join("\n");

/** The poem with the first few words back in it. */
export const fillIn = (words: readonly string[]): string => words.reduce((poem, word, i) => poem.replace(`(${i + 1})____`, word.toUpperCase()), POEM);

export const LOST: readonly Picture[] = ["hat", "shoe", "scarf", "umbrella", "book", "blanket"];

/** Every way to fill in the poem that leaves exactly this one thing. */
export function fillings(wish: Picture): string[][] {
  const words = BLANKS.map((blank) => Object.keys(blank));
  const all = words.reduce<string[][]>((found, options) => found.flatMap((start) => options.map((word) => [...start, word])), [[]]);
  return all.filter((filling) => {
    const left = LOST.filter((thing) => filling.every((word, i) => BLANKS[i]![word]!.fits.includes(thing)));
    return left.length === 1 && left[0] === wish;
  });
}

/** Something to want, the words that say so, and a riddle for each word, in the order of the blanks. */
export function writePoem(rng: Rng): { wish: Picture; words: string[]; riddles: string[] } {
  const wish = pick(rng, LOST);
  const words = pick(rng, fillings(wish));
  return { wish, words, riddles: words.map((word, i) => pick(rng, BLANKS[i]![word]!.riddles)) };
}

export const lyingAround = (rng: Rng): Picture[] => shuffled(rng, LOST);
