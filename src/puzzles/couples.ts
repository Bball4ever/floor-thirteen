import type { Rng } from "../core/rng";
import type { Picture } from "./art";
import { shuffled } from "./card-choice";

export interface Couple {
  /** About both of them at once. */
  readonly riddle: string;
  readonly both: readonly [Picture, Picture];
  /** Pictures that someone could argue for. They are never on show with this riddle. */
  readonly never?: readonly Picture[];
}

export const COUPLES: readonly Couple[] = [
  { riddle: "One has teeth, the other has hands. Neither can bite or clap.", both: ["comb", "clock"], never: ["key", "teddy", "scissors"] },
  { riddle: "One has a neck, the other has a spine. No head on either.", both: ["bottle", "book"], never: ["teddy", "chair"] },
  { riddle: "One has a single eye, the other has a tongue. Nobody sees or talks.", both: ["needle", "shoe"], never: ["teddy", "glasses"] },
  { riddle: "One opens in the rain. The other opens doors.", both: ["umbrella", "key"] },
  { riddle: "One gets shorter every night. The other gets rounder, then thinner.", both: ["candle", "moon"], never: ["balloon", "coin"] },
  { riddle: "One has two rings, the other has two lenses. No weddings, no cameras.", both: ["scissors", "glasses"], never: ["coin"] },
  { riddle: "One is full of air. The other is full of stuffing.", both: ["balloon", "teddy"], never: ["bottle", "shoe"] },
  { riddle: "One has a head and a tail. The other only needs a head.", both: ["coin", "hat"], never: ["comb", "glasses", "hammer", "umbrella", "teddy"] },
  { riddle: "One gets broken for breakfast. The other does the breaking.", both: ["egg", "hammer"], never: ["bottle"] },
  { riddle: "One is all steps. The other has four legs and never takes one.", both: ["ladder", "chair"], never: ["teddy", "shoe"] },
];

export interface Quartet {
  readonly riddle: string;
  readonly both: readonly Picture[];
  /** Everything on show, in no particular order. Two of them belong together. */
  readonly shown: readonly Picture[];
}

/** Puzzles with four pictures each. No picture turns up twice. */
export function pickQuartets(rng: Rng, count: number): Quartet[] {
  for (;;) {
    const couples = shuffled(rng, COUPLES).slice(0, count);
    const used = new Set<Picture>(couples.flatMap(({ both }) => both));
    const quartets = couples.map(({ riddle, both, never = [] }) => {
      const others = shuffled(rng, COUPLES.flatMap((one) => one.both).filter((picture) => !used.has(picture) && !never.includes(picture))).slice(0, 2);
      for (const picture of others) used.add(picture);
      return { riddle, both, shown: shuffled(rng, [...both, ...others]) };
    });
    // The two spare pictures must not be a couple of their own, or somebody would try them first.
    const fair = quartets.every(({ both, shown }) => shown.length === 4 && !COUPLES.some((one) => one.both.every((picture) => shown.includes(picture) && !both.includes(picture))));
    if (fair) return quartets;
  }
}
