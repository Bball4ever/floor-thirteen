import { CONFIG } from "../config";
import {
  ACTIONS, canUseKey, keyLabel, rebind, wantsReducedMotion,
  type Action, type SettingsStore,
} from "../core/settings";

const ERASE = "Reset whole game";
type Range = "sensitivity" | "volume" | "riddleSize";

/** The settings page. It takes the place of the overlay's main page while open. */
export class SettingsMenu {
  readonly element = document.createElement("div");
  private readonly keyButtons = new Map<Action, HTMLButtonElement>();
  private readonly ranges = new Map<Range, { input: HTMLInputElement; output: HTMLOutputElement }>();
  private readonly motion = document.createElement("input");
  private readonly note = document.createElement("p");
  private readonly resetButton: HTMLButtonElement;
  private waitingFor: Action | null = null;
  private readonly eraseButton: HTMLButtonElement;
  private confirmingReset = false;
  private confirmingErase = false;

  constructor(private readonly store: SettingsStore, private readonly onErase: () => void, private readonly onClose: () => void) {
    this.element.id = "settings";
    this.element.className = "card";
    this.element.hidden = true;

    const title = document.createElement("h1");
    title.textContent = "Settings";

    const options = document.createElement("div");
    options.className = "options";
    options.append(
      this.range("sensitivity", "Look sensitivity"),
      this.range("volume", "Volume"),
      this.range("riddleSize", "Riddle text size"),
      this.checkbox(),
    );

    const heading = document.createElement("h2");
    heading.textContent = "Controls";
    this.note.id = "key-note";
    this.note.setAttribute("role", "status");
    const keys = document.createElement("div");
    keys.className = "key-list";
    for (const action of Object.keys(ACTIONS) as Action[]) keys.append(this.keyRow(action));

    this.resetButton = button("Reset settings", () => this.reset());
    this.resetButton.className = "quiet";
    this.eraseButton = button(ERASE, () => this.erase());
    this.eraseButton.id = "erase-save";
    this.eraseButton.className = "quiet";
    const done = button("Done", () => this.close());
    done.id = "settings-done";
    const footer = document.createElement("div");
    footer.className = "buttons";
    footer.append(this.resetButton, this.eraseButton, done);
    this.element.append(title, options, heading, this.note, keys, footer);

    store.watch(() => this.refresh());
    // Runs before anything else, so a key being chosen can't also press a button.
    window.addEventListener("keydown", (event) => this.onKey(event), true);
    window.addEventListener("blur", () => this.stopWaiting());
  }

  /** Erasing the save is only offered between runs, so perks never change in the middle of one. */
  open(betweenRuns: boolean): void {
    this.eraseButton.hidden = !betweenRuns;
    this.element.hidden = false;
    this.element.scrollTop = 0;
    this.stopWaiting();
    this.disarmReset();
  }

  close(): void {
    if (this.element.hidden) return;
    this.stopWaiting();
    this.element.hidden = true;
    this.onClose();
  }

  private onKey(event: KeyboardEvent): void {
    if (this.element.hidden) return;
    const action = this.waitingFor;
    // A held key keeps repeating. Only its first press may choose, click or close anything.
    if (event.repeat && (action || ["Enter", "Space", "Escape"].includes(event.code))) {
      event.preventDefault();
      event.stopImmediatePropagation();
      return;
    }
    if (!action) {
      if (event.code === "Escape") this.close();
      return;
    }
    event.preventDefault();
    event.stopImmediatePropagation();
    if (event.code === "Escape" && action !== "pause") {
      this.stopWaiting();
      return;
    }
    if (!canUseKey(event.code, action)) {
      this.note.textContent = "The browser needs that key. Try another.";
      return;
    }
    // Letting go of Space or Enter would otherwise click the button again.
    window.addEventListener("keyup", (up) => up.preventDefault(), { once: true, capture: true });
    const { keys, swapped } = rebind(this.store.value.keys, action, event.code);
    this.stopWaiting();
    this.store.update({ keys });
    if (swapped) this.note.textContent = `${ACTIONS[swapped].label} is now ${keyLabel(keys[swapped])}.`;
  }

  private keyRow(action: Action): HTMLElement {
    const row = document.createElement("div");
    const label = document.createElement("span");
    label.textContent = ACTIONS[action].label;
    const change = button("", () => {
      const again = this.waitingFor === action;
      this.stopWaiting();
      this.disarmReset();
      if (again) return;
      this.waitingFor = action;
      change.textContent = "Press a key";
      change.classList.add("waiting");
      this.note.textContent = action === "pause" ? "Press the new key. Esc works too." : "Press the new key, or Esc to cancel.";
    });
    change.dataset.action = action;
    this.keyButtons.set(action, change);
    row.append(label, change);
    return row;
  }

  private range(name: Range, text: string): HTMLElement {
    const { min, max, step } = CONFIG.settings[name];
    const label = document.createElement("label");
    const span = document.createElement("span");
    span.textContent = text;
    const input = document.createElement("input");
    Object.assign(input, { type: "range", min: String(min), max: String(max), step: String(step), name });
    const output = document.createElement("output");
    input.addEventListener("input", () => {
      this.disarmReset();
      this.store.update({ [name]: Number(input.value) });
    });
    this.ranges.set(name, { input, output });
    label.append(span, input, output);
    return label;
  }

  private checkbox(): HTMLElement {
    const label = document.createElement("label");
    const span = document.createElement("span");
    span.textContent = "Reduced motion";
    Object.assign(this.motion, { type: "checkbox", name: "reducedMotion" });
    this.motion.addEventListener("change", () => {
      this.disarmReset();
      this.store.update({ reducedMotion: this.motion.checked });
    });
    label.append(span, this.motion);
    return label;
  }

  private reset(): void {
    if (!this.confirmingReset) {
      this.stopWaiting();
      this.disarmReset();
      this.confirmingReset = true;
      this.resetButton.textContent = "Really reset?";
      return;
    }
    this.disarmReset();
    this.store.reset();
    this.note.textContent = "Everything is back to normal. Relatively.";
  }

  /** Floors cleared, wins, perks and the run to go back to. Settings stay as they are. */
  private erase(): void {
    if (!this.confirmingErase) {
      this.stopWaiting();
      this.disarmReset();
      this.confirmingErase = true;
      this.eraseButton.textContent = "Erase everything?";
      this.note.textContent = "This erases your run, floors, wins and perks for good.";
      return;
    }
    this.disarmReset();
    this.onErase();
    this.note.textContent = "Erased. The building has never met you.";
  }

  private disarmReset(): void {
    this.confirmingErase = false;
    this.eraseButton.textContent = ERASE;
    this.confirmingReset = false;
    this.resetButton.textContent = "Reset settings";
  }

  private stopWaiting(): void {
    this.waitingFor = null;
    this.note.textContent = "Pick a control to change its key. Esc always pauses.";
    this.refresh();
  }

  private refresh(): void {
    const settings = this.store.value;
    for (const [action, element] of this.keyButtons) {
      if (action === this.waitingFor) continue;
      const key = keyLabel(settings.keys[action]);
      element.textContent = key;
      element.classList.remove("waiting");
      element.setAttribute("aria-label", `${ACTIONS[action].label}: ${key}. Change key.`);
    }
    for (const [name, { input, output }] of this.ranges) {
      input.value = String(settings[name]);
      output.textContent = `${Math.round(settings[name] * 100)}%`;
    }
    this.motion.checked = wantsReducedMotion(settings);
  }
}

function button(text: string, run: () => void): HTMLButtonElement {
  const element = document.createElement("button");
  element.type = "button";
  element.textContent = text;
  element.addEventListener("click", run);
  return element;
}
