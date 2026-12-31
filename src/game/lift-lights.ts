import type { GameSound } from "../audio/sound";
import { CONFIG } from "../config";
import type { Rng } from "../core/rng";
import type { Scope } from "../core/scope";
import { TextPanel } from "../core/text-panel";
import { beside, onRight } from "../floors/fixtures";
import type { Usable } from "../floors/types";
import { Bulbs } from "../puzzles/bulbs";
import { ELEVATOR_FRONT } from "../floors/kit";

/** Nine lights in the elevator to work on while it climbs. It is a new one each time, and a harder one. */
export class LiftLights {
  private readonly bulbs: Bulbs;

  constructor(private readonly scope: Scope, sound: Pick<GameSound, "tick" | "ding">, rng: Rng, which: number, onSolved: () => void) {
    const at = onRight(ELEVATOR_FRONT.halfWidth, -2.28, 1.38);
    this.bulbs = new Bulbs({ scope, sound, riddleRng: rng }, { at, columns: CONFIG.lift.size, rows: CONFIG.lift.size, scale: CONFIG.lift.scale, presses: CONFIG.lift.presses[which]!, onSolved });
    new TextPanel(scope, "lift-lights", { width: 0.84, height: 0.2, size: 0.36, background: "#f3e7cd", at: beside(at, 0, 0.55, 0.01), facing: at.facing }).set(`Light all nine: +${CONFIG.lift.seconds} seconds\nEach one changes its neighbors.`, "#3a2a1c");
    scope.finishDetails();
  }

  get usables(): readonly Usable[] {
    return this.bulbs.usables;
  }

  get step(): Usable | null {
    return this.bulbs.step;
  }

  dispose(): void {
    this.scope.dispose();
  }
}
