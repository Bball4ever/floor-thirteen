import { PERKS, slots, type PerkId, type ProgressStore } from "../game/perks";

/** The perks page. It takes the place of the overlay's main page while open. */
export class PerksMenu {
  readonly element = document.createElement("div");
  private readonly note = document.createElement("p");
  private readonly buttons = new Map<PerkId, HTMLButtonElement>();

  constructor(private readonly store: ProgressStore, private readonly onClose: () => void) {
    this.element.id = "perks";
    this.element.className = "card";
    this.element.hidden = true;
    const title = document.createElement("h1");
    title.textContent = "Perks";
    this.note.id = "perks-note";
    this.note.setAttribute("role", "status");
    const list = document.createElement("div");
    list.className = "perk-list";
    for (const perk of PERKS) {
      const button = document.createElement("button");
      button.type = "button";
      button.dataset.perk = perk.id;
      const name = document.createElement("b");
      name.textContent = perk.name;
      const effect = document.createElement("span");
      effect.textContent = perk.effect;
      button.append(name, effect, document.createElement("i"));
      button.addEventListener("click", () => this.store.toggle(perk.id));
      this.buttons.set(perk.id, button);
      list.append(button);
    }
    const done = document.createElement("button");
    done.type = "button";
    done.id = "perks-done";
    done.textContent = "Done";
    done.addEventListener("click", () => this.close());
    const footer = document.createElement("div");
    footer.className = "buttons";
    footer.append(done);
    this.element.append(title, this.note, list, footer);
    window.addEventListener("keydown", (event) => {
      if (!this.element.hidden && event.code === "Escape" && !event.repeat) this.close();
    });
    store.watch(() => this.refresh());
  }

  open(): void {
    this.element.hidden = false;
    this.element.scrollTop = 0;
  }

  close(): void {
    if (this.element.hidden) return;
    this.element.hidden = true;
    this.onClose();
  }

  private refresh(): void {
    const progress = this.store.value;
    const room = slots(progress);
    const cleared = `${progress.floors} ${progress.floors === 1 ? "floor" : "floors"} cleared so far.`;
    this.note.textContent = `${cleared} You can wear ${room === 1 ? "one perk. Win once to wear two." : "two perks."}`;
    for (const perk of PERKS) {
      const button = this.buttons.get(perk.id)!;
      const left = perk.floors - progress.floors;
      const on = progress.equipped.includes(perk.id);
      button.disabled = left > 0;
      button.setAttribute("aria-pressed", String(on));
      button.lastElementChild!.textContent = progress.gifts.includes(perk.id) && !on ? "Free next run" : left > 0 ? `${left} more ${left === 1 ? "floor" : "floors"}` : on ? "Wearing" : "Wear";
    }
  }
}
