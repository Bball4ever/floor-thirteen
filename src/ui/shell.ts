import type { Input } from "../core/input";
import { keyLabel, type SettingsStore } from "../core/settings";
import { PERKS, type ProgressStore } from "../game/perks";
import { DifficultyPicker } from "./difficulty-picker";
import { PerksMenu } from "./perks-menu";
import { RoomsMenu, type RoomList } from "./rooms-menu";
import { SettingsMenu } from "./settings-menu";

/** One page of the overlay. */
export interface Screen {
  title: string;
  text: string;
  button: string;
  /** What the main button does besides closing the overlay. */
  action?: () => void;
  /** Facts listed under the text. */
  details?: [string, string][];
  /** Offers a way back to the title. "confirm" asks first. */
  toTitle?: "yes" | "confirm";
  /** Between runs, when perks and the difficulty can be changed. */
  perks?: boolean;
  /** The main button goes on with an old run, so offer a new one too. */
  fresh?: boolean;
}

/** A run to go back to: where it is, and what takes you there. */
export interface Unfinished {
  text: string;
  resume(): void;
}

/**
 * Decides whether the game is running or paused, and owns the overlay and mouse lock.
 * If the browser has never allowed mouse lock, the game still plays, and moving the mouse over the page looks around.
 */
export class Shell {
  running = false;
  /** Set when the overlay button should do something other than resume. */
  private action: (() => void) | undefined;
  private lockWorked = false;
  private starting = false;
  private pauseKey = "";
  private readonly overlay = byId("overlay");
  private readonly title = byId("overlay-title");
  private readonly text = byId("overlay-text");
  private readonly button = byId("overlay-button");
  private readonly second = byId("overlay-second");
  private readonly details = byId("overlay-details");
  private readonly main = byId("overlay-main");
  private confirmFirst = false;
  private readonly settings: SettingsMenu;
  private readonly perks: PerksMenu;
  private readonly perksButton = byId("perks-button");
  private readonly rooms: RoomsMenu;
  private readonly roomsButton = byId("rooms-button");
  private readonly freshButton = byId("fresh-button");
  private readonly difficulty = byId("difficulty");
  /** The title is showing, or was before the settings opened. */
  private atTitle = false;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly input: Input,
    store: SettingsStore,
    progress: ProgressStore,
    private readonly onChange: (running: boolean) => void,
    /** Sets up a fresh run. */
    private readonly newRun: () => void,
    private readonly unfinished: () => Unfinished | null,
    onErase: () => void,
    rooms: RoomList,
  ) {
    this.settings = new SettingsMenu(store, onErase, () => {
      this.main.hidden = false;
      // Erasing the save takes the old run with it.
      if (this.atTitle && !this.freshButton.hidden && !this.unfinished()) this.showTitle();
      byId("settings-button").focus();
    });
    this.perks = new PerksMenu(progress, () => {
      this.main.hidden = false;
      this.perksButton.focus();
    });
    new DifficultyPicker(this.difficulty, progress);
    this.rooms = new RoomsMenu(rooms, (action) => void this.start(action), () => {
      this.main.hidden = false;
      this.roomsButton.focus();
    });
    this.overlay.append(this.settings.element, this.perks.element, this.rooms.element);
    this.roomsButton.addEventListener("click", () => {
      if (!this.starting) this.showRooms();
    });
    this.perksButton.addEventListener("click", () => {
      if (this.starting) return;
      this.main.hidden = true;
      this.perks.open();
    });
    progress.watch(({ equipped }) => {
      const worn = PERKS.filter((perk) => equipped.includes(perk.id)).map((perk) => perk.name);
      this.perksButton.textContent = worn.length ? `Perks: ${worn.join(" + ")}` : "Perks";
    });
    byId("settings-button").addEventListener("click", () => {
      if (this.starting) return;
      this.main.hidden = true;
      this.settings.open(!this.perksButton.hidden);
    });
    store.watch(({ keys }) => {
      this.pauseKey = keys.pause;
      const move = [keys.forward, keys.left, keys.back, keys.right].map(keyLabel);
      const rows: [string, string][] = [
        [move.join(move.every((key) => key.length === 1) ? "" : " "), "move"],
        ["Mouse", "look"],
        [keyLabel(keys.sprint), "sprint"],
        [keyLabel(keys.jump), "jump"],
        [keyLabel(keys.interact), "interact"],
        [keys.pause === "Escape" ? "Esc" : `Esc or ${keyLabel(keys.pause)}`, "pause"],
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
    this.freshButton.addEventListener("click", () => void this.start(() => this.newRun()));
    this.second.addEventListener("click", () => {
      if (this.starting) return;
      if (this.confirmFirst) {
        this.confirmFirst = false;
        this.second.textContent = "Really leave?";
        return;
      }
      this.newRun();
      this.showTitle();
    });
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
    this.showTitle();
  }

  showTitle(): void {
    const old = this.unfinished();
    this.show({
      title: "Floor Thirteen",
      text: old?.text ?? "Your stay has been extended.",
      button: old ? "Continue" : "Play",
      action: old?.resume,
      fresh: !!old,
      perks: true,
    });
    this.atTitle = true;
    this.roomsButton.hidden = false;
  }

  /** The list of rooms that are not in the game, over the title. */
  showRooms(news = ""): void {
    this.main.hidden = true;
    this.rooms.open(news);
  }

  finishedRoom(id: string): void {
    this.rooms.finished(id);
  }

  show(screen: Screen): void {
    this.running = this.atTitle = false;
    this.input.enabled = false;
    this.input.clear();
    this.action = screen.action;
    this.title.textContent = screen.title;
    this.text.textContent = screen.text;
    this.button.textContent = screen.button;
    this.perksButton.hidden = !screen.perks;
    this.difficulty.hidden = !screen.perks;
    this.freshButton.hidden = !screen.fresh;
    this.roomsButton.hidden = true;
    this.second.hidden = !screen.toTitle;
    this.second.textContent = screen.toTitle === "confirm" ? "Go to title menu" : "Title";
    this.confirmFirst = screen.toTitle === "confirm";
    this.details.hidden = !screen.details;
    this.details.replaceChildren(
      ...(screen.details ?? []).flatMap(([name, value]) => {
        const term = document.createElement("dt");
        term.textContent = name;
        const fact = document.createElement("dd");
        fact.textContent = value;
        return [term, fact];
      }),
    );
    this.overlay.hidden = false;
    this.settings.close();
    this.perks.close();
    this.rooms.close();
    if (document.pointerLockElement) document.exitPointerLock();
    this.onChange(false);
  }

  pause(): void {
    if (!this.running) return;
    this.show({ title: "Paused", text: "Take your time. The building will wait.", button: "Resume", toTitle: "confirm" });
  }

  /** Closes the overlay and plays. Does what the main button is for, unless told otherwise. */
  async start(action = this.action): Promise<void> {
    if (this.starting || this.running) return;
    this.starting = true;
    this.button.blur();
    this.freshButton.blur();
    let locked = await this.requestLock();
    // Chrome refuses to lock again for about a second after Esc, so keep trying briefly.
    for (let i = 0; !locked && this.lockWorked && i < 8; i++) {
      await new Promise((done) => setTimeout(done, 250));
      locked = await this.requestLock();
    }
    this.starting = false;
    if ((!locked && this.lockWorked) || document.hidden) {
      // Still on the list of rooms, where the same button tries again. The big one is for the real game.
      if (!this.rooms.element.hidden) return this.rooms.open("The mouse got away. Pick a room once more.");
      // The next click has to do what this one was for, whichever button it was.
      this.action = action;
      // This page has the button that tries again, wherever the first try came from.
      this.rooms.close();
      this.text.textContent = "The mouse got away. Click once more.";
      return;
    }
    this.overlay.hidden = true;
    this.rooms.close();
    this.input.clear();
    this.input.enabled = true;
    this.running = true;
    this.action = undefined;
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
