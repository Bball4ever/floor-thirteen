import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { GameSound } from "../audio/sound";
import { CONFIG } from "../config";
import type { Player } from "../core/player";
import type { Scope } from "../core/scope";
import { TextPanel } from "../core/text-panel";
import type { Notebook, Usable } from "../floors/types";
import { CODE_LENGTH, type Hatch } from "../puzzles/hatches";
import type { Keepsake } from "../puzzles/keepsakes";
import { PictureSheet } from "../puzzles/pictures";

const BACK = -2.8;
const LEFT = -1.5;
const ROW = 6;
const SIZE = 0.3;
const PAD = { z: -2.2, y: 1.52, apart: 0.145, key: 0.125 };
const HATCH = { z: -0.62, apart: 0.5, wide: 0.42, low: 0.98, high: 1.28 };

/** What was behind each hatch. */
const FOUND = [
  { mark: { picture: "candle" }, line: "A flashlight. Some blank things aren't blank. The hatch kept your three keepsakes." },
  { mark: { picture: "key" }, line: "A screwdriver. The building won't miss it. The hatch kept three more." },
  { mark: { text: "9½" }, line: "A button marked 9½. Nobody mentioned a 9½. The hatch kept three more." },
] as const;

/** Where a keepsake stands on the shelves at the back of the elevator. */
const place = (i: number) => ({ x: 1.05 - (i % ROW) * 0.42, y: i < ROW ? 1.72 : 1.26, z: BACK + 0.1 });

export interface CabinParts {
  readonly scope: Scope;
  readonly player: Player;
  readonly sound: GameSound;
  readonly keepsakes: readonly Keepsake[];
  readonly hatches: readonly Hatch[];
  /** One was just opened. */
  onOpened(): void;
  say(text: string): void;
  /** What the button marked 9½ would do now, or nothing if it has no reason to work. */
  offer(): string;
  onButton(): void;
  /** Something in here was used, so the elevator takes its time. */
  onUse(): void;
}

/** What a guest does to the elevator over a run: keepsakes on the shelf, and three hatches with a keypad. The elevator itself never changes. */
export class Cabin {
  /** Hatches opened so far, always in order. The first two hold tools. */
  opened = 0;
  private count = 0;
  private typed: number[] = [];
  private readonly shelf: readonly Mesh[];
  private readonly turned = new Set<number>();
  private readonly backs: readonly Usable[];
  private readonly keys: readonly Usable[];
  private readonly doors: readonly Mesh[];
  private readonly lights: readonly { readonly red: Mesh; readonly green: Mesh }[];
  private readonly screen: TextPanel | null = null;
  /** The button behind the last hatch. */
  private readonly halfway = { x: LEFT + 0.05, y: (HATCH.low + HATCH.high) / 2, z: HATCH.z };

  constructor(private readonly parts: CabinParts) {
    const { scope, keepsakes, hatches } = parts;
    for (const y of [1.08, 1.54]) scope.box("shelf", { minX: -1.32, maxX: 1.32, minY: y, maxY: y + 0.03, minZ: BACK, maxZ: BACK + 0.2 }, "#8a5a3c", { solid: false });
    const sheet = keepsakes.length ? new PictureSheet(scope, keepsakes.map(({ picture }) => ({ picture })), "", null) : null;
    this.shelf = keepsakes.map((_, i) => sheet!.flat(i, place(i), Math.PI, SIZE));
    const self = this;
    this.backs = keepsakes.map((one, i) => ({
      spot: place(i),
      get label() {
        return self.turned.has(i) ? `${one.name}, floor ${one.floor}: ${one.number} on the back` : `Turn over the ${one.name}`;
      },
      use: () => this.turnOver(i),
    }));

    if (hatches.length) {
      const { z, y, apart, key } = PAD;
      scope.box("keypad", { minX: LEFT, maxX: LEFT + 0.03, minY: y - 0.38, maxY: y + 0.42, minZ: z - 0.26, maxZ: z + 0.26 }, "#3a4248", { solid: false });
      this.screen = new TextPanel(scope, "keypad-screen", { width: 0.42, height: 0.14, size: 0.7, background: "#17120e", font: "monospace", at: { x: LEFT + 0.035, y: y + 0.31, z }, facing: -Math.PI / 2 });
      const digits = new PictureSheet(scope, Array.from({ length: 10 }, (_, i) => ({ text: String(i) })), "#c99a3f");
      this.keys = Array.from({ length: 10 }, (_, digit) => {
        // Like a telephone: 1 to 9 in rows of three, then 0 under the 8.
        const [col, row] = digit ? [(digit - 1) % 3, Math.floor((digit - 1) / 3)] : [1, 3];
        const spot = { x: LEFT + 0.04, y: y + 0.15 - row * apart, z: z + (col - 1) * apart };
        digits.flat(digit, spot, -Math.PI / 2, key);
        return { spot, label: `Press ${digit}`, use: () => this.press(digit) };
      });
    } else this.keys = [];
    const inside = hatches.length ? new PictureSheet(scope, FOUND.map(({ mark }) => mark), "#8a5a3c") : null;
    const middle = (i: number): number => HATCH.z - (hatches.length - 1 - i) * HATCH.apart;
    const boxAt = (i: number, inset: number, thick: number) => ({ minX: LEFT, maxX: LEFT + thick, minY: HATCH.low + inset, maxY: HATCH.high - inset, minZ: middle(i) - HATCH.wide / 2 + inset, maxZ: middle(i) + HATCH.wide / 2 - inset });
    this.doors = hatches.map((_, i) => {
      scope.box("hatch-frame", boxAt(i, 0, 0.02), "#c99a3f", { solid: false });
      inside!.flat(i, { x: LEFT + 0.025, y: (HATCH.low + HATCH.high) / 2, z: middle(i) }, -Math.PI / 2, 0.25);
      return scope.box("hatch", boxAt(i, 0.025, 0.045), "#8d9694", { solid: false, moves: true });
    });
    this.lights = hatches.map((_, i) => {
      const lamp = (color: string): Mesh => scope.box("hatch-light", { minX: LEFT, maxX: LEFT + 0.05, minY: HATCH.high + 0.02, maxY: HATCH.high + 0.05, minZ: middle(i) - 0.03, maxZ: middle(i) + 0.03 }, color, { solid: false, glow: 0.9, moves: true });
      return { red: lamp("#c9402f"), green: lamp("#4fbf5a") };
    });
    this.show(0);
    this.refresh();
  }

  /** Puts out what the first few floors left behind. */
  show(count: number): void {
    this.count = count;
    this.shelf.forEach((mesh, i) => mesh.setEnabled(this.has(i)));
  }

  /** On the shelf now. An open hatch keeps the ones it asked for. */
  private has(i: number): boolean {
    return i < this.count && !this.parts.hatches.slice(0, this.opened).some(({ from }) => from.includes(i));
  }

  /** Everything still on the shelf. */
  get kept(): readonly Keepsake[] {
    return this.parts.keepsakes.filter((_, i) => this.has(i));
  }

  /** Goes back to how a saved run left it. */
  restore(opened: number): void {
    this.opened = Math.min(opened, this.parts.hatches.length);
    this.refresh();
  }

  /** Blank backs can be read once there is a flashlight, and covered ones once there is a screwdriver. */
  get flashlight(): boolean {
    return this.opened > 0;
  }

  get screwdriver(): boolean {
    return this.opened > 1;
  }

  /** Has the button for the floor that isn't there. */
  get button(): boolean {
    return this.opened > 2;
  }

  get hatches(): readonly Hatch[] {
    return this.parts.hatches;
  }

  get next(): Hatch | null {
    return this.parts.hatches[this.opened] ?? null;
  }

  get usables(): readonly Usable[] {
    const offer = this.button ? this.parts.offer() : "";
    const button: Usable[] = offer ? [{ spot: this.halfway, label: offer, use: () => this.parts.onButton() }] : [];
    return [...this.backs.filter((_, i) => this.has(i)), ...(this.next ? this.keys : []), ...button];
  }

  private turnOver(i: number): void {
    const { keepsakes, sound, say, onUse } = this.parts;
    onUse();
    sound.pickup();
    const group = Math.floor(i / CODE_LENGTH);
    if (group === 1 && !this.flashlight) return say("The back is blank. It smells a little of lemon.");
    if (group === 2 && !this.screwdriver) return say("There's a small plate screwed over the back.");
    this.turned.add(i);
    say(`${group === 1 ? "The flashlight finds" : group === 2 ? "Under the plate is" : "Scratched on the back is"} ${keepsakes[i]!.number === 8 ? "an" : "a"} ${keepsakes[i]!.number}.`);
  }

  private press(digit: number): void {
    const { sound, say, onUse } = this.parts;
    const { next } = this;
    onUse();
    if (!next) return;
    sound.tick();
    this.typed.push(digit);
    if (this.typed.length === CODE_LENGTH) {
      const right = this.typed.every((one, i) => one === next.code[i]);
      this.typed = [];
      if (next.from.some((i) => i >= this.count)) {
        sound.thud();
        say("The keypad waits. It wants a keepsake you don't have yet.");
      } else if (right) {
        say(FOUND[this.opened]!.line);
        this.opened++;
        this.parts.onOpened();
        sound.ding();
      } else {
        sound.thud();
        say("The keypad thinks about it. No.");
      }
    }
    this.refresh();
  }

  private refresh(): void {
    this.show(this.count);
    this.screen?.set(this.next ? Array.from({ length: CODE_LENGTH }, (_, i) => this.typed[i] ?? "_").join(" ") : "OPEN", "#ffc861");
    this.doors.forEach((door, i) => door.setEnabled(i >= this.opened));
    this.lights.forEach(({ red, green }, i) => {
      red.setEnabled(i >= this.opened);
      green.setEnabled(i < this.opened);
    });
  }

  /** What is written on the next hatch, for anyone in here who looks at that wall. */
  get notebook(): Notebook | null {
    const { pos, yaw } = this.parts.player;
    const { next } = this;
    if (!next || pos.z > CONFIG.elevator.insideZ + 0.4 || Math.sin(yaw) > -0.6) return null;
    return { title: `Hatch ${this.opened + 1} of ${this.parts.hatches.length}`, heading: "Three numbers.", lines: next.rule, enough: false };
  }

  dispose(): void {
    this.parts.scope.dispose();
  }
}
