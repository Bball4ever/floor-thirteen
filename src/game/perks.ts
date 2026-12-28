import { CONFIG } from "../config";
import { isDifficulty, type Difficulty } from "./difficulty";

export type PerkId = "good-shoes" | "thick-skin" | "coffee" | "door-stop" | "good-eyes" | "wrong-floor";

export interface Perk {
  id: PerkId;
  name: string;
  /** What it does, in a few plain words. */
  effect: string;
  /** Unlocked after this many floors cleared, across every run. */
  floors: number;
}

const c = CONFIG.perks;
export const PERKS: readonly Perk[] = [
  { id: "good-shoes", name: "Good Shoes", effect: `Move ${Math.round((c.shoes - 1) * 100)}% faster`, floors: c.unlocks[0] },
  { id: "thick-skin", name: "Thick Skin", effect: "The first hit each run costs no time", floors: c.unlocks[1] },
  { id: "coffee", name: "Coffee", effect: "Sprint recharges faster", floors: c.unlocks[2] },
  { id: "door-stop", name: "Door Stop", effect: `Once per run, hitting zero gives you ${c.doorStop} more seconds`, floors: c.unlocks[3] },
  { id: "good-eyes", name: "Good Eyes", effect: `Every card glows through walls for ${c.eyesSeconds} seconds when the doors open`, floors: c.unlocks[4] },
  { id: "wrong-floor", name: "Wrong Floor", effect: "Skip one floor per run, but never Floor 13", floors: c.unlocks[5] },
];

/** What is kept between runs. */
export interface Progress {
  /** Floors cleared, across every run. */
  floors: number;
  /** Times the player walked out of the building. */
  wins: number;
  equipped: PerkId[];
  /** Won in the lobby. Worn for the whole next run, on top of the others, even if still locked. */
  gifts: PerkId[];
  /** Finished the practice floor. */
  practiced: boolean;
  difficulty: Difficulty;
}

export const FRESH: Progress = { floors: 0, wins: 0, equipped: [], gifts: [], practiced: false, difficulty: "normal" };

/** Anyone who has cleared a real floor already knows how this works. */
export function needsPractice({ floors, practiced }: Progress): boolean {
  return !practiced && floors === 0;
}

/** How many perks can be worn at once. */
export function slots({ wins }: Progress): number {
  return wins > 0 ? 2 : 1;
}

export function unlocked({ floors }: Progress): Perk[] {
  return PERKS.filter((perk) => floors >= perk.floors);
}

/** Puts a perk on, or takes it off. With every slot full, the one worn longest makes room. */
export function toggle(progress: Progress, id: PerkId): Progress {
  const { equipped } = progress;
  if (equipped.includes(id)) return { ...progress, equipped: equipped.filter((one) => one !== id) };
  if (!unlocked(progress).some((perk) => perk.id === id)) return progress;
  return { ...progress, equipped: [...equipped, id].slice(-slots(progress)) };
}

/** The real perks in a saved list. */
export function perkIds(saved: unknown): PerkId[] {
  return Array.isArray(saved) ? PERKS.map(({ id }) => id).filter((id) => saved.includes(id)) : [];
}

/** Keeps whatever makes sense from saved text, so old, broken or edited saves still load. */
export function parseProgress(text: string | null): Progress {
  let saved: Partial<Record<keyof Progress, unknown>> | null = null;
  try {
    saved = JSON.parse(text ?? "null") as Partial<Record<keyof Progress, unknown>> | null;
  } catch {
    // Not readable, so start fresh.
  }
  if (!saved || typeof saved !== "object") return FRESH;
  const count = (value: unknown): number => (Number.isSafeInteger(value) && (value as number) > 0 ? (value as number) : 0);
  const progress: Progress = { floors: count(saved.floors), wins: count(saved.wins), equipped: [], gifts: perkIds(saved.gifts), practiced: saved.practiced === true, difficulty: isDifficulty(saved.difficulty) ? saved.difficulty : FRESH.difficulty };
  // Put on again in the order they were worn, so the one worn longest still makes room first.
  const worn: unknown[] = Array.isArray(saved.equipped) ? saved.equipped : [];
  const owned = unlocked(progress).map((perk) => perk.id);
  progress.equipped = owned.filter((id) => worn.includes(id)).sort((a, b) => worn.indexOf(a) - worn.indexOf(b)).slice(0, slots(progress));
  return progress;
}

const STORAGE_KEY = "floor-thirteen/progress";

export class ProgressStore {
  private current = parseProgress(read());
  private readonly listeners: ((progress: Progress) => void)[] = [];

  get value(): Progress {
    return this.current;
  }

  /** Runs now and after every change. */
  watch(listener: (progress: Progress) => void): void {
    this.listeners.push(listener);
    listener(this.current);
  }

  /** Counts a cleared floor. Returns the perk it unlocked, if any. */
  clearedFloor(): Perk | undefined {
    this.catchUp();
    this.set({ ...this.current, floors: this.current.floors + 1 });
    return PERKS.find((perk) => perk.floors === this.current.floors);
  }

  /** Counts a win, and keeps what the lobby gave for the next run. */
  won(gifts: readonly PerkId[] = []): void {
    this.catchUp();
    this.set({ ...this.current, wins: this.current.wins + 1, gifts: [...gifts] });
  }

  /** The run they were for has begun. It remembers them from here. */
  useGifts(): void {
    this.catchUp();
    if (this.current.gifts.length) this.set({ ...this.current, gifts: [] });
  }

  finishedPractice(): void {
    this.catchUp();
    this.set({ ...this.current, practiced: true });
  }

  setDifficulty(difficulty: Difficulty): void {
    this.catchUp();
    this.set({ ...this.current, difficulty });
  }

  toggle(id: PerkId): void {
    this.catchUp();
    this.set(toggle(this.current, id));
  }

  reset(): void {
    this.set(FRESH);
  }

  /** Another tab may have saved something since. */
  private catchUp(): void {
    const text = read();
    if (text !== null) this.current = parseProgress(text);
  }

  private set(progress: Progress): void {
    this.current = progress;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
    } catch {
      // Saving can be blocked, such as in private windows. It still counts until the page closes.
    }
    for (const listener of this.listeners) listener(progress);
  }
}

function read(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}
