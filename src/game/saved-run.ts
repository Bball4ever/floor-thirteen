import { CONFIG } from "../config";
import { isDifficulty, type Difficulty } from "./difficulty";
import type { PlaceProgress } from "../floors/types";
import { hidingOn } from "../puzzles/story";
import { perkIds, type PerkId } from "./perks";

/** Enough to build the same run again, up to the last floor you reached. */
export interface SavedRun {
  seed: string;
  difficulty: Difficulty;
  cleared: number;
  losses: number;
  /** Places in the run that a perk went past. */
  skipped: number[];
  /** Once-a-run perks that are used up. */
  spent: PerkId[];
  /** Perks from the last lobby, for this run only. */
  gifts: PerkId[];
  /** Hatches opened in the elevator. */
  opened: number;
  /** Hidden things found, such as "ink-4". */
  found: string[];
  /** Has been through the floor between. */
  metGuest: boolean;
  /** How many times the Master key still works. */
  masterKey: number;
  /** Every floor in order. If a new version would plan it differently, the save is no good. */
  floors: string[];
  /** Seconds left on the floor it was put away on. Left out, the floor hasn't begun. */
  clock?: number;
  /** How often that floor already gave time for getting somewhere. */
  bonuses?: number;
  /** What is solved on the roof. */
  roof?: PlaceProgress;
}

/** Only names that could be real, once each. */
const hiddenThings = (found: readonly unknown[]): string[] =>
  [...new Set(found)].filter((one): one is string => typeof one === "string" && hidingOn(Number(one.split("-")[1])).some((kind) => one === `${kind}-${Number(one.split("-")[1])}`));

/** A list of places that could be real, once each. Anything else means the roof starts over. */
function readRoof(saved: unknown): Pick<SavedRun, "roof"> {
  const { solved, named } = (saved ?? {}) as Partial<Record<keyof PlaceProgress, unknown>>;
  const count = (value: unknown): value is number => Number.isSafeInteger(value) && (value as number) >= 0;
  return count(solved) && Array.isArray(named) && named.every(count) ? { roof: { solved, named: [...new Set(named)] } } : {};
}

type Fields = Partial<Record<keyof SavedRun, unknown>>;

/** Reads saved text. Anything broken or edited into nonsense counts as no save at all. */
export function parseRun(text: string | null): SavedRun | null {
  let saved: Fields | null;
  try {
    saved = JSON.parse(text ?? "null") as Fields | null;
  } catch {
    return null;
  }
  if (!saved || typeof saved !== "object") return null;
  const { seed, difficulty, cleared, losses, skipped, spent, gifts, opened, found, metGuest, masterKey, floors, clock, bonuses, roof } = saved;
  const count = (value: unknown): value is number => Number.isSafeInteger(value) && (value as number) >= 0;
  if (typeof seed !== "string" || !seed || !isDifficulty(difficulty) || !count(cleared) || !count(losses)) return null;
  const list = (value: unknown): value is unknown[] => Array.isArray(value);
  if (!list(floors) || !floors.every((id) => typeof id === "string") || cleared < 1 || cleared > floors.length) return null;
  // Losing goes back past a skipped floor, so it can lie ahead. Nobody can be waiting on one, though.
  if (!list(skipped) || !skipped.every((at) => count(at) && at < floors.length && at !== cleared) || !list(spent)) return null;
  return { seed, difficulty, cleared, losses, skipped: skipped as number[], floors: floors as string[], spent: perkIds(spent), gifts: perkIds(gifts), opened: count(opened) ? opened : 0, found: list(found) ? hiddenThings(found) : [], metGuest: metGuest === true, masterKey: count(masterKey) ? Math.min(masterKey, CONFIG.masterKey.uses) : 0, ...(typeof clock === "number" && clock > 0 ? { clock, bonuses: count(bonuses) ? bonuses : 0 } : {}), ...readRoof(roof) };
}

const STORAGE_KEY = "floor-thirteen/run";

/** The one run that can be gone back to. */
export class RunStore {
  private current = parseRun(read());

  get value(): SavedRun | null {
    return this.current;
  }

  /** Keeps how far a run got. A new run only takes an old one's place once it has cleared a floor. */
  keep(run: SavedRun): void {
    if (run.cleared > 0) this.set(run);
    else if (run.seed === this.current?.seed) this.clear();
  }

  clear(): void {
    this.set(null);
  }

  private set(run: SavedRun | null): void {
    this.current = run;
    try {
      if (run) localStorage.setItem(STORAGE_KEY, JSON.stringify(run));
      else localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Saving can be blocked, such as in private windows. It still counts until the page closes.
    }
  }
}

function read(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}
