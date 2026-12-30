import { CONFIG } from "../config";
import { keyLabel, wantsReducedMotion, type Settings } from "../core/settings";
import { drawMark, type Picture } from "../puzzles/art";
import { nameOf } from "../puzzles/things";
import type { Notebook } from "../floors/types";
import type { DeskState } from "../game/front-desk";
import { byId } from "./shell";

export interface HudState {
  time: string;
  urgent: boolean;
  riddle: string;
  /** The part of it that never changes, on one line. Written smaller once there is a clue to follow. */
  about: string;
  /** Which floor comes next, shown between floors. */
  place: string;
  /** Keycards found, out of the ones this floor needs. */
  cards: { found: number; needed: number };
  /** What is in the player's hand, besides keycards. */
  carrying: Picture | null;
  /** Clues found so far, on floors that hide them. */
  notebook: Notebook | null;
  /** Where to go for whatever comes next, in plain words. */
  where: string;
  /** Hints from the front desk, bought and for sale. */
  desk: DeskState | null;
  /** How many times the Master key still works. */
  masterKey: number;
  /** This place can be left from anywhere, with the key that skips. */
  canLeave: boolean;
  stamina: number;
  prompt: string;
  /** The key that does what the prompt says, if one does. */
  promptKey: "interact" | "skip" | "";
  /** 0 to 1: something is closing in from this side. Both sides means behind. */
  shadowLeft: number;
  shadowRight: number;
  /** 0 to 1: a glowing border around the whole screen. */
  alert: number;
  meter: { label: string; value: number } | null;
  /** Something written near the bottom of the screen. */
  line: string;
}

/** What the game needs from the screen. Tests use a stand-in. */
export interface HudPort {
  update(state: HudState): void;
  /** Lost time, shown next to the timer. */
  pop(text: string): void;
  /** A quick dark blink after a hit. */
  blink(): void;
  reset(): void;
}

export class Hud implements HudPort {
  private readonly timer: HTMLElement;
  private readonly pops: HTMLElement;
  private readonly riddle: HTMLElement;
  private readonly place: HTMLElement;
  private readonly card: HTMLElement;
  private readonly cardCount: HTMLElement;
  private readonly prompt: HTMLElement;
  private readonly stamina: HTMLElement;
  private readonly meter: HTMLElement;
  private readonly line: HTMLElement;
  private readonly shade: HTMLElement;
  private readonly alert: HTMLElement;
  private readonly left: HTMLElement;
  private readonly right: HTMLElement;

  private readonly carrying: HTMLElement;
  private readonly notebook: HTMLElement;
  private readonly desk: HTMLElement;
  private readonly master: HTMLElement;
  /** What the notebook says now. */
  private written = "";
  /** What the carried picture shows now. */
  private drawn: Picture | null = null;

  private keys = { interact: "", skip: "", "": "" };
  private helpKey = "";
  private masterButton = "";

  constructor() {
    byId("hud").innerHTML = `
      <div id="alert"></div>
      <div id="near-left"></div>
      <div id="near-right"></div>
      <div id="shade"></div>
      <div id="top">
        <div id="clock"><span id="timer" role="timer"></span><span id="pops"></span></div>
        <p id="place"></p>
      </div>
      <div id="read">
        <p id="riddle"></p>
        <div id="notebook" hidden><i></i><b></b><p></p><ol></ol></div>
      </div>
      <div id="card" aria-label="Keycard not found">
        <svg viewBox="0 0 48 32" width="60" height="40"><rect x="2" y="2" width="44" height="28" rx="4"/><path d="M2 9h44M8 22h12"/></svg><span id="card-count"></span>
      </div>
      <div id="carrying" hidden><canvas width="128" height="128"></canvas><span></span></div>
      <p id="master" hidden></p>
      <div id="desk" hidden><b>Front desk</b><p></p><span></span></div>
      <div id="dot"></div>
      <div id="prompt"></div>
      <p id="line"></p>
      <div id="meter" hidden><span></span><i><b></b></i></div>
      <div id="stamina"><i></i></div>`;
    this.timer = byId("timer");
    this.pops = byId("pops");
    this.riddle = byId("riddle");
    this.place = byId("place");
    this.card = byId("card");
    this.cardCount = byId("card-count");
    this.carrying = byId("carrying");
    this.notebook = byId("notebook");
    this.desk = byId("desk");
    this.master = byId("master");
    this.prompt = byId("prompt");
    this.stamina = byId("stamina");
    this.meter = byId("meter");
    this.line = byId("line");
    this.shade = byId("shade");
    this.alert = byId("alert");
    this.left = byId("near-left");
    this.right = byId("near-right");
  }

  update(state: HudState): void {
    setText(this.timer, state.time);
    this.timer.classList.toggle("urgent", state.urgent);
    this.tell(state.riddle, state.about);
    this.riddle.hidden = !state.riddle;
    setText(this.place, state.place);
    this.place.hidden = !state.place;
    const { found, needed } = state.cards;
    this.card.hidden = needed === 0;
    this.card.classList.toggle("on", needed > 0 && found === needed);
    const many = needed > 1 ? `${found} of ${needed}` : "";
    const label = many ? `Keycards found: ${many}` : found ? "Keycard found" : "Keycard not found";
    if (this.card.getAttribute("aria-label") !== label) this.card.setAttribute("aria-label", label);
    setText(this.cardCount, many);
    this.carry(state.carrying);
    this.write(state.notebook, state.where);
    this.ring(state.desk);
    const badge = state.canLeave ? `${this.keys.skip}  Leave this place` : state.masterKey ? `${this.masterButton}  Master key (${state.masterKey})` : "";
    this.master.hidden = !badge;
    setText(this.master, badge);
    this.timer.hidden = !state.time;
    const key = this.keys[state.promptKey];
    setText(this.prompt, key ? `${key}  ${state.prompt}` : state.prompt);
    setText(this.line, state.line);
    this.line.hidden = !state.line;
    this.meter.hidden = !state.meter;
    if (state.meter) {
      setText(this.meter.firstElementChild as HTMLElement, state.meter.label);
      this.meter.classList.toggle("high", state.meter.value > CONFIG.library.loud);
      this.meter.querySelector("b")!.style.transform = `scaleX(${state.meter.value.toFixed(2)})`;
    }
    this.alert.style.opacity = state.alert.toFixed(2);
    this.left.style.opacity = state.shadowLeft.toFixed(2);
    this.right.style.opacity = state.shadowRight.toFixed(2);
    this.stamina.classList.toggle("on", state.stamina < 1);
    (this.stamina.firstElementChild as HTMLElement).style.transform = `scaleX(${state.stamina.toFixed(2)})`;
  }

  private tell(text: string, about: string): void {
    if (this.riddle.textContent === text) return;
    if (!text.startsWith(`${about}\n`)) return setText(this.riddle, text);
    const small = document.createElement("small");
    small.textContent = about;
    this.riddle.replaceChildren(small, text.slice(about.length));
  }

  private carry(picture: Picture | null): void {
    if (picture === this.drawn) return;
    this.drawn = picture;
    this.carrying.hidden = !picture;
    if (!picture) return;
    const canvas = this.carrying.querySelector("canvas")!;
    const pen = canvas.getContext("2d")!;
    pen.clearRect(0, 0, canvas.width, canvas.height);
    drawMark(pen, { picture }, 4, 4, canvas.width - 8);
    setText(this.carrying.querySelector("span")!, nameOf(picture));
  }

  private ring(desk: DeskState | null): void {
    const { text = "", cost = null, stuck = false } = desk ?? {};
    this.desk.hidden = !text && cost === null;
    this.desk.classList.toggle("stuck", stuck);
    (this.desk.firstElementChild as HTMLElement).hidden = !text;
    const said = this.desk.querySelector("p")!;
    setText(said, text);
    said.hidden = !text;
    const offer = cost === null ? "" : `${this.helpKey}  ${text ? "Ask again" : stuck ? "Stuck? Ask the front desk" : "Ask the front desk"} (${cost ? `-${cost}` : "free"})`;
    const sold = this.desk.querySelector("span")!;
    setText(sold, offer);
    sold.hidden = !offer;
  }

  private write(notebook: Notebook | null, where: string): void {
    const now = notebook ? JSON.stringify([notebook, where]) : "";
    if (now === this.written) return;
    this.written = now;
    // Nothing in it yet: nothing to show.
    this.notebook.hidden = !notebook || !(notebook.title || notebook.heading || notebook.lines.length || where);
    if (!notebook) return;
    const { title, heading, lines, enough } = notebook;
    const place = this.notebook.querySelector("i")!;
    setText(place, where);
    place.hidden = !where;
    const name = this.notebook.querySelector("b")!;
    name.hidden = title === undefined && !lines.length;
    setText(name, title ?? `Notes: ${lines.length}.${enough ? " You have what you need." : ""}`);
    const page = this.notebook.querySelector("p")!;
    setText(page, heading);
    page.hidden = !heading;
    this.notebook.classList.toggle("long", lines.length > CONFIG.hud.longList);
    // Only new clues are added, so only they light up.
    const list = this.notebook.querySelector("ol")!;
    if (lines.length < list.children.length) list.replaceChildren();
    lines.forEach((line, i) => {
      const item = list.children[i] ?? list.appendChild(document.createElement("li"));
      setText(item as HTMLElement, line);
    });
  }

  apply(settings: Settings): void {
    this.keys = { interact: keyLabel(settings.keys.interact), skip: keyLabel(settings.keys.skip), "": "" };
    this.helpKey = keyLabel(settings.keys.help);
    this.masterButton = keyLabel(settings.keys.master);
    // Bigger writing gets a wider corner, so there is still room for notes under it.
    byId("read").style.setProperty("--size", String(settings.riddleSize));
    byId("hud").classList.toggle("reduced", wantsReducedMotion(settings));
  }

  pop(text: string): void {
    const pop = document.createElement("b");
    pop.textContent = text;
    // Time given back isn't bad news.
    if (!text.startsWith("-")) pop.className = "gain";
    pop.addEventListener("animationend", () => pop.remove());
    this.pops.append(pop);
  }

  blink(): void {
    this.shade.classList.remove("on");
    void this.shade.offsetWidth;
    this.shade.classList.add("on");
  }

  reset(): void {
    this.pops.replaceChildren();
    this.shade.classList.remove("on");
  }
}

function setText(element: HTMLElement, text: string): void {
  if (element.textContent !== text) element.textContent = text;
}
