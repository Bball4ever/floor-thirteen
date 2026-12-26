import { CONFIG } from "../config";
import { DIFFICULTIES, type Difficulty } from "../game/difficulty";
import type { ProgressStore } from "../game/perks";

/** Easy, Normal and Hard, side by side, with a line that says what the chosen one does. */
export class DifficultyPicker {
  constructor(element: HTMLElement, store: ProgressStore) {
    const row = document.createElement("div");
    row.className = "modes";
    row.setAttribute("role", "group");
    row.setAttribute("aria-label", "Difficulty");
    const effect = document.createElement("p");
    effect.id = "difficulty-effect";
    effect.setAttribute("role", "status");
    const buttons = new Map<Difficulty, HTMLButtonElement>();
    for (const id of DIFFICULTIES) {
      const button = document.createElement("button");
      button.type = "button";
      button.dataset.difficulty = id;
      button.textContent = CONFIG.difficulty[id].name;
      button.addEventListener("click", () => store.setDifficulty(id));
      buttons.set(id, button);
      row.append(button);
    }
    element.append(row, effect);
    store.watch(({ difficulty }) => {
      for (const [id, button] of buttons) button.setAttribute("aria-pressed", String(id === difficulty));
      effect.textContent = CONFIG.difficulty[difficulty].effect;
    });
  }
}
