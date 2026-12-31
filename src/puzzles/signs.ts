import { CONFIG } from "../config";
import { TextPanel } from "../core/text-panel";
import { beside, fixed, type WallAt } from "../floors/fixtures";
import type { FloorContext, Usable } from "../floors/types";
import { makeTruths, type Truths } from "./truths";

/** Places with signs on them, a few more each time. One wrong guess, and it starts over with new signs. */
export class Signs {
  round = 0;
  now!: Truths;
  private readonly all: readonly Usable[];
  private readonly panels: readonly TextPanel[];

  constructor(private readonly ctx: FloorContext, places: readonly WallAt[], private readonly options: { /** How many signs are true, out of so many. */ honest(many: number): number; readonly place: string; readonly thing: string; readonly wrong: string; readonly next: string; readonly verb: string; readonly color: string }) {
    const { scope } = ctx;
    const { place, verb, color } = options;
    this.panels = places.map((at, i) => {
      fixed(scope, at, [-0.62, 0.62, -0.78, 0.62, 0, 0.03], color);
      new TextPanel(scope, "number", { width: 0.4, height: 0.3, size: 0.8, background: color, at: beside(at, 0, 0.44, 0.04), facing: at.facing }).set(String(i + 1), "#fffaf0");
      // Something to open, under what it says about itself.
      fixed(scope, beside(at, 0, -0.5), [-0.42, 0.42, -0.16, 0.16, 0.03, 0.07], "#2a2320");
      fixed(scope, beside(at, 0, -0.5), [-0.34, 0.34, -0.03, 0.03, 0.07, 0.08], "#d9b05a", 0.3);
      return new TextPanel(scope, "sign", { width: 1.12, height: 0.6, size: 0.24, background: "#fbf3dc", at: beside(at, 0, -0.02, 0.05), facing: at.facing });
    });
    this.all = places.map((at, i) => ({ spot: beside(at, 0, -0.3, 0.1), label: `${verb} ${place} ${i + 1}`, use: () => this.open(i) }));
    this.deal();
  }

  private deal(): void {
    const { place, thing, honest } = this.options;
    const many = CONFIG.suite.signs[this.round]!;
    this.now = makeTruths(this.ctx.riddleRng, many, honest(many), (i) => `${place} ${i + 1}`, thing);
    this.panels.forEach((panel, i) => panel.set(this.now.signs[i] ?? "Out of order.", i < many ? "#3a2a1c" : "#b7a98a"));
  }

  private open(i: number): void {
    const { sound } = this.ctx;
    if (i !== this.now.at) {
      this.round = 0;
      sound.thud();
      this.ctx.say(this.options.wrong);
      return this.deal();
    }
    this.round++;
    sound.ding();
    if (this.done) return;
    this.ctx.say(this.options.next);
    this.deal();
  }

  get done(): boolean {
    return this.round >= CONFIG.suite.signs.length;
  }

  get usables(): readonly Usable[] {
    return this.done ? [] : this.all.slice(0, CONFIG.suite.signs[this.round]);
  }

  /** What the front desk would say about these signs. */
  get plain(): string {
    return `It's ${this.options.place} ${this.now.at + 1}. A wrong one brings new signs.`;
  }

  get step(): Usable | null {
    return this.done ? null : this.all[this.now.at]!;
  }
}
