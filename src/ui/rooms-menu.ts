import type { FloorDef } from "../floors/types";

export interface RoomList {
  readonly rooms: readonly FloorDef[];
  /** What anyone who gets here should know first. */
  readonly note: string;
  enter(room: FloorDef): void;
}

/** The page with rooms that are not in the game yet. It says so before it shows any of them. */
export class RoomsMenu {
  readonly element = document.createElement("div");
  private readonly news = document.createElement("p");
  private readonly list = document.createElement("div");
  private readonly sure = document.createElement("button");
  private readonly buttons = new Map<string, HTMLButtonElement>();
  /** Has said who they are since the page was loaded. */
  private known = false;

  constructor(private readonly options: RoomList, start: (action: () => void) => void, private readonly onClose: () => void) {
    this.element.id = "rooms";
    this.element.className = "card";
    this.element.hidden = true;
    const title = document.createElement("h1");
    title.textContent = "Possible room adds";
    const note = document.createElement("p");
    note.id = "rooms-note";
    note.textContent = options.note;
    this.news.id = "rooms-news";
    this.news.setAttribute("role", "status");
    this.list.className = "room-list";
    options.rooms.forEach((room, i) => {
      const button = document.createElement("button");
      button.type = "button";
      button.dataset.room = room.id;
      button.textContent = `${i + 1}. ${room.name}`;
      button.addEventListener("click", () => start(() => options.enter(room)));
      this.buttons.set(room.id, button);
      this.list.append(button);
    });
    this.sure.type = "button";
    this.sure.id = "rooms-sure";
    this.sure.textContent = "I'm Zane";
    this.sure.addEventListener("click", () => {
      this.known = true;
      this.refresh();
      this.list.querySelector("button")?.focus();
    });
    const back = document.createElement("button");
    back.type = "button";
    back.id = "rooms-back";
    back.className = "quiet";
    back.textContent = "Back to the real game";
    back.addEventListener("click", () => this.close());
    const footer = document.createElement("div");
    footer.className = "buttons";
    footer.append(this.sure, back);
    this.element.append(title, note, this.news, this.list, footer);
    window.addEventListener("keydown", (event) => {
      if (!this.element.hidden && event.code === "Escape" && !event.repeat) this.close();
    });
  }

  /** `news` is how the last one went. */
  open(news = ""): void {
    this.news.textContent = news || `${this.options.rooms.length} rooms to try. Pick any of them, in any order.`;
    this.element.hidden = false;
    this.element.scrollTop = 0;
    this.refresh();
  }

  private refresh(): void {
    this.sure.hidden = this.known;
    this.list.hidden = this.news.hidden = !this.known;
  }

  finished(id: string): void {
    const button = this.buttons.get(id);
    if (button && !button.textContent!.endsWith("✓")) button.textContent += " ✓";
  }

  close(): void {
    if (this.element.hidden) return;
    this.element.hidden = true;
    this.onClose();
  }
}
