import { CONFIG } from "../config";

export type Difficulty = keyof typeof CONFIG.difficulty;
export const DIFFICULTIES = Object.keys(CONFIG.difficulty) as Difficulty[];

export interface Mode {
  name: string;
  /** What it changes, in a few plain words. */
  effect: string;
  /** This many floors at the start of a run have no clock. What hunts there still does. */
  calmFloors: number;
  /** Added to every floor's clock. Below zero takes time away. */
  extraSeconds: number;
  /** The front desk sells hints. */
  hints: boolean;
  /** Losing a floor sends you this many back. 0 tries the same one again. */
  floorsBack: number;
  /** Seconds a hit takes. */
  hitCost: number;
}

export function isDifficulty(value: unknown): value is Difficulty {
  return DIFFICULTIES.includes(value as Difficulty);
}
