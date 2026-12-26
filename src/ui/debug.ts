import type { FloorDef } from "../floors/types";
import type { Game } from "../game/game";
import type { Shell } from "./shell";

/** The menu at ?debug=1. Pause with Esc to get the mouse back, then use it. */
export class DebugMenu {
  private readonly status: HTMLElement;
  private nextUpdate = 0;

  constructor(private readonly game: Game, shell: Shell, floors: readonly FloorDef[]) {
    const panel = document.createElement("div");
    panel.id = "debug";
    const button = (label: string, run: () => void): HTMLElement => {
      const element = document.createElement("button");
      element.type = "button";
      element.textContent = label;
      element.addEventListener("click", run);
      return element;
    };

    this.status = document.createElement("div");
    const select = document.createElement("select");
    select.setAttribute("aria-label", "Floor");
    for (const floor of floors) select.add(new Option(`${floor.number} ${floor.name}`, floor.id));

    const freeze = document.createElement("label");
    const box = document.createElement("input");
    box.type = "checkbox";
    box.addEventListener("change", () => (game.timer.frozen = box.checked));
    freeze.append(box, " Freeze timer");

    const rules = document.createElement("div");
    rules.textContent = "Stacked rules: none built yet";

    panel.append(
      this.status,
      select,
      button("Go to floor", () => {
        game.jumpTo(select.value);
        shell.show({ title: "Ready", text: "Debug jump.", button: "Go", toTitle: "yes" });
      }),
      freeze,
      button("Give keycard", () => game.takeCard()),
      button("Hit me", () => game.hit()),
      rules,
    );
    document.body.append(panel);
  }

  update(fps: number, now: number): void {
    if (now < this.nextUpdate) return;
    this.nextUpdate = now + 500;
    this.status.textContent = `${fps.toFixed(0)} FPS · ${this.game.phase} · seed ${this.game.seed}`;
  }
}
