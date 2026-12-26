import { CONFIG } from "../config";

export type Difficulty = keyof typeof CONFIG.difficulty;
export const DIFFICULTIES = Object.keys(CONFIG.difficulty) as Difficulty[];

export interface Mode {
  name: string;
  /** What it changes, in a few plain words. */
  effect: string;
  /** Added to every floor's clock. */
  extraSeconds: number;
  /** A hit doesn't cost you the keycard. */
  keepsCard: boolean;
  /** Extra rules on each stretch of the run, in the same order as the time tiers. */
  rules: readonly { least: number; most: number }[];
}

export function isDifficulty(value: unknown): value is Difficulty {
  return DIFFICULTIES.includes(value as Difficulty);
}
