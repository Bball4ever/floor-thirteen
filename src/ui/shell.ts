import type { Input } from "../core/input";
import { keyLabel, type SettingsStore } from "../core/settings";
import { SettingsMenu } from "./settings-menu";

/**
 * Decides whether the game is running or paused, and owns the overlay and mouse lock.
 * If the browser has never allowed mouse lock, the game still plays with arrow-key look.
 */
export class Shell {
  running = false;
  /** Set when the overlay button should do something other than resume. */
  private action: (() => void) | null = null;
  private lockWorked = false;
  private starting = false;
  private pauseKey = "";
  private readonly overlay = byId("overlay");
  private readonly title = byId("overlay-title");
  private readonly text = byId("overlay-text");
  private readonly button = byId("overlay-button");
  private readonly main = byId("overlay-main");
  private readonly settings: SettingsMenu;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly input: Input,
    store: SettingsStore,
    private readonly onChange: (running: boolean) => void = () => {},
  ) {
    this.settings = new SettingsMenu(store, () => {
      this.main.hidden = false;
      byId("settings-button").focus();
    });
    this.overlay.append(this.settings.element);
    byId("settings-button").addEventListener("click", () => {
      if (this.starting) return;
      this.main.hidden = true;
      this.settings.open();
    });
    store.watch(({ keys }) => {
      this.pauseKey = keys.pause;
      const move = [keys.forward, keys.left, keys.back, keys.right].map(keyLabel);
      const look = [keys.lookLeft, keys.lookRight, keys.lookUp, keys.lookDown].map(keyLabel);
      const rows: [string, string][] = [
        [move.join(move.every((key) => key.length === 1) ? "" : " "), "move"],
        [`Mouse or ${look.join(" ")}`, "look"],
        [keyLabel(keys.sprint), "sprint"],
        [keyLabel(keys.jump), "jump"],
        [keyLabel(keys.interact), "interact"],
        [`Esc or ${keyLabel(keys.pause)}`, "pause"],
      ];
      byId("overlay-keys").replaceChildren(
        ...rows.map(([key, does]) => {
          const item = document.createElement("span");
          const name = document.createElement("b");
          name.textContent = key;
          item.append(name, ` ${does}`);
          return item;
        }),
      );
    });
    this.button.addEventListener("click", () => void this.start());
    canvas.addEventListener("click", () => {
      if (this.running && !document.pointerLockElement) void this.requestLock();
    });
    document.addEventListener("pointerlockchange", () => {
      if (document.pointerLockElement) this.lockWorked = true;
      else if (this.running) this.pause();
    });
    window.addEventListener("keydown", (event) => {
      if ((event.code === "Escape" || event.code === this.pauseKey) && this.running) this.pause();
    });
    window.addEventListener("blur", () => this.pause());
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) this.pause();
    });
    this.show("Floor Thirteen", "Your stay has been extended.", "Play");
  }

  show(title: string, text: string, button: string, action: (() => void) | null = null): void {
    this.running = false;
    this.input.enabled = false;
    this.input.clear();
    this.action = action;
    this.title.textContent = title;
    this.text.textContent = text;
    this.button.textContent = button;
    this.overlay.hidden = false;
    this.settings.close();
    if (document.pointerLockElement) document.exitPointerLock();
    this.onChange(false);
  }

  pause(): void {
    if (this.running) this.show("Paused", "Take your time. The building will wait.", "Resume");
  }

  async start(): Promise<void> {
    if (this.starting || this.running) return;
    this.starting = true;
    this.button.blur();
    let locked = await this.requestLock();
    // Chrome refuses to lock again for about a second after Esc, so keep trying briefly.
    for (let i = 0; !locked && this.lockWorked && i < 8; i++) {
      await new Promise((done) => setTimeout(done, 250));
      locked = await this.requestLock();
    }
    this.starting = false;
    if ((!locked && this.lockWorked) || document.hidden) {
      this.text.textContent = "The mouse got away. Click once more.";
      return;
    }
    this.overlay.hidden = true;
    this.input.clear();
    this.input.enabled = true;
    this.running = true;
    const action = this.action;
    this.action = null;
    action?.();
    this.onChange(true);
  }

  private requestLock(): Promise<boolean> {
    if (document.pointerLockElement) return Promise.resolve(true);
    return new Promise((resolve) => {
      const finish = (): void => {
        clearTimeout(timer);
        document.removeEventListener("pointerlockchange", finish);
        document.removeEventListener("pointerlockerror", finish);
        resolve(document.pointerLockElement !== null);
      };
      const timer = setTimeout(finish, 1000);
      document.addEventListener("pointerlockchange", finish);
      document.addEventListener("pointerlockerror", finish);
      // Newer browsers return a promise, older ones only fire the events.
      const result = this.canvas.requestPointerLock?.() as Promise<void> | undefined;
      result?.catch?.(finish);
    });
  }
}

export function byId(id: string): HTMLElement {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Missing #${id}`);
  return element;
}
