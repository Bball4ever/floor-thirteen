import { CONFIG } from "../config";

export type Difficulty = keyof typeof CONFIG.difficulty;
export const DIFFICULTIES = Object.keys(CONFIG.difficulty) as Difficulty[];

export interface Mode {
  name: string;
  /** What it changes, in a few plain words. */
  effect: string;
  /** Added to every floor's clock. Below zero takes time away. */
  extraSeconds: number;
  /** The front desk sells hints. */
  hints: boolean;
}

export function isDifficulty(value: unknown): value is Difficulty {
  return DIFFICULTIES.includes(value as Difficulty);
}
