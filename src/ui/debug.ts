import type { FloorDef } from "../floors/types";
import type { Game } from "../game/game";
import type { StackedRule } from "../rules/types";
import type { Shell } from "./shell";

/** The menu at ?debug=1. Pause with Esc to get the mouse back, then use it. */
export class DebugMenu {
  private readonly status: HTMLElement;
  private nextUpdate = 0;

  constructor(private readonly game: Game, shell: Shell, floors: readonly FloorDef[], stacked: readonly StackedRule[], addFloors: () => void) {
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
    // Two at most, and only the ones this floor allows, just like in a run.
    const boxes = stacked.map((rule) => {
      const label = document.createElement("label");
      const check = document.createElement("input");
      check.type = "checkbox";
      label.append(check, ` ${rule.name}`);
      label.style.display = "block";
      check.addEventListener("change", refresh);
      return { rule, check, label };
    });
    function refresh(): void {
      const floor = floors.find((f) => f.id === select.value);
      const on = boxes.filter(({ check }) => check.checked).length;
      for (const { rule, check } of boxes) {
        const allowed = floor?.allows.includes(rule.id) ?? false;
        if (!allowed) check.checked = false;
        check.disabled = !allowed || (on >= 2 && !check.checked);
      }
    }
    select.addEventListener("change", refresh);
    rules.append(...boxes.map(({ label }) => label));
    refresh();

    panel.append(
      this.status,
      select,
      button("Go to floor", () => {
        game.jumpTo(select.value, boxes.filter(({ check }) => check.checked).map(({ rule }) => rule));
        shell.show({ title: "Ready", text: "Debug jump.", button: "Go", toTitle: "yes" });
      }),
      rules,
      freeze,
      button("Give keycard", () => game.takeCard()),
      button("Hit me", () => game.hit()),
      button("Add 10 floors to save", addFloors),
    );
    document.body.append(panel);
  }

  update(fps: number, now: number): void {
    if (now < this.nextUpdate) return;
    this.nextUpdate = now + 500;
    this.status.textContent = `${fps.toFixed(0)} FPS · ${this.game.phase} · seed ${this.game.seed}`;
  }
}
