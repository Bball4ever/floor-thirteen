import { CONFIG } from "../config";

/** Everything the player can press, in the order the menu lists it. */
export const ACTIONS = {
  forward: { label: "Walk forward", key: "KeyW" },
  back: { label: "Walk backward", key: "KeyS" },
  left: { label: "Step left", key: "KeyA" },
  right: { label: "Step right", key: "KeyD" },
  sprint: { label: "Sprint", key: "ShiftLeft" },
  jump: { label: "Jump", key: "Space" },
  interact: { label: "Interact", key: "KeyE" },
  help: { label: "Ask for a hint (Easy)", key: "KeyH" },
  skip: { label: "Skip or leave a floor", key: "KeyQ" },
  master: { label: "Use the Master key", key: "KeyG" },
  pause: { label: "Pause", key: "Escape" },
} as const;

export type Action = keyof typeof ACTIONS;
export type Keys = Record<Action, string>;

export interface Settings {
  keys: Keys;
  /** Multiplies mouse turning. */
  sensitivity: number;
  /** 0 is silent and 1 is full. */
  volume: number;
  /** Multiplies the size of the riddle on screen. */
  riddleSize: number;
  /** Null follows the computer's own setting until the player chooses. */
  reducedMotion: boolean | null;
}

const NAMES = Object.keys(ACTIONS) as Action[];
/** Actions that older saves don't have. */
const ADDED_LATER: readonly Action[] = ["skip", "help", "master"];
/** Keys to try when an action's usual one is taken. */
const SPARES = ["KeyR", "KeyF", "KeyG", "KeyT", "KeyZ", "KeyX", "KeyC", "KeyV", "KeyB", "KeyY", "KeyH", "KeyN", "KeyM"];
const STORAGE_KEY = "floor-thirteen/settings";

export function defaults(): Settings {
  const keys = Object.fromEntries(NAMES.map((name) => [name, ACTIONS[name].key])) as Keys;
  const { sensitivity, volume, riddleSize } = CONFIG.settings;
  return {
    keys,
    sensitivity: sensitivity.start,
    volume: volume.start,
    riddleSize: riddleSize.start,
    reducedMotion: null,
  };
}

export function wantsReducedMotion(settings: Settings): boolean {
  return settings.reducedMotion ?? globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
}


/** Left and right Shift count as one key. */
export function normalizeKey(code: string): string {
  return code === "ShiftRight" ? "ShiftLeft" : code;
}

/** Keys the browser or computer needs, such as Ctrl, which with W would close the tab. */
export function canUseKey(code: string, action?: Action): boolean {
  // Esc always pauses, so it can't do anything else.
  if (code === "Escape") return action === "pause";
  return code !== "" && !/^(ContextMenu|CapsLock|F\d+|(Control|Alt|Meta|OS)(Left|Right)?)$/.test(code);
}

/** Gives an action a key. If another action had that key, the two swap, so nothing ends up without one. */
export function rebind(keys: Keys, action: Action, code: string): { keys: Keys; swapped: Action | null } {
  const key = normalizeKey(code);
  const swapped = NAMES.find((name) => name !== action && keys[name] === key) ?? null;
  const next = { ...keys, [action]: key };
  if (swapped) {
    // Only pause may have Esc, so the other one goes back to a normal key that nobody is using.
    const used = new Set(NAMES.filter((name) => name !== swapped).map((name) => next[name]));
    const normals = [swapped, ...NAMES].map((name): string => ACTIONS[name].key);
    const spare = [...normals, ...SPARES].find((normal) => canUseKey(normal, swapped) && !used.has(normal))!;
    next[swapped] = canUseKey(keys[action], swapped) ? keys[action] : spare;
  }
  return { keys: next, swapped };
}

export function keyLabel(code: string): string {
  const named: Record<string, string> = {
    Escape: "Esc", ShiftLeft: "Shift", ArrowLeft: "←", ArrowRight: "→", ArrowUp: "↑", ArrowDown: "↓",
    Minus: "-", Equal: "=", BracketLeft: "[", BracketRight: "]", Backslash: "\\", Semicolon: ";",
    Quote: "'", Comma: ",", Period: ".", Slash: "/", Backquote: "`",
  };
  return named[code] ?? code.replace(/^(Key|Digit)/, "").replace(/^Numpad/, "Num ");
}

/** Keeps whatever is usable from saved text and fills in the rest, so old or broken saves still load. */
export function parse(text: string | null): Settings {
  const settings = defaults();
  let saved: Partial<Settings> | null = null;
  try {
    saved = JSON.parse(text ?? "null") as Partial<Settings> | null;
  } catch {
    // Not readable, so start fresh.
  }
  if (!saved || typeof saved !== "object") return settings;
  for (const name of ["sensitivity", "volume", "riddleSize"] as const) {
    const value = saved[name];
    const { min, max } = CONFIG.settings[name];
    if (typeof value === "number" && value >= min && value <= max) settings[name] = value;
  }
  if (typeof saved.reducedMotion === "boolean") settings.reducedMotion = saved.reducedMotion;
  const keys = { ...settings.keys };
  for (const name of NAMES) {
    const key = saved.keys?.[name];
    if (typeof key === "string" && canUseKey(key, name)) keys[name] = normalizeKey(key);
  }
  // P was the old starting key for pause. Saves from then also list keys for looking around.
  if (typeof saved.keys === "object" && saved.keys && "lookLeft" in saved.keys && keys.pause === "KeyP") keys.pause = ACTIONS.pause.key;
  // Saved before this action existed. If its usual key is taken, it gets a free one, and their choices stay.
  for (const name of ADDED_LATER) {
    if (saved.keys?.[name] !== undefined) continue;
    const used = NAMES.filter((other) => other !== name).map((other) => keys[other]);
    if (used.includes(keys[name])) keys[name] = SPARES.find((key) => !used.includes(key)) ?? keys[name];
  }
  // Two actions on one key would leave one of them dead.
  if (new Set(Object.values(keys)).size === NAMES.length) settings.keys = keys;
  return settings;
}

export class SettingsStore {
  private current = parse(read());
  private readonly listeners: ((settings: Settings) => void)[] = [];

  get value(): Settings {
    return this.current;
  }

  /** Runs now and after every change. */
  watch(listener: (settings: Settings) => void): void {
    this.listeners.push(listener);
    listener(this.current);
  }

  update(change: Partial<Settings>): void {
    this.current = { ...this.current, ...change };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.current));
    } catch {
      // Saving can be blocked, such as in private windows. The settings still work until the page closes.
    }
    for (const listener of this.listeners) listener(this.current);
  }

  reset(): void {
    this.update(defaults());
  }
}

function read(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}
