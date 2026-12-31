import type { GameSound } from "../audio/sound";
import { CONFIG } from "../config";
import type { Rng } from "../core/rng";
import type { Scope } from "../core/scope";
import { TextPanel } from "../core/text-panel";
import { beside, onRight, type WallAt } from "../floors/fixtures";
import type { Usable } from "../floors/types";
import { pipeBoard } from "../puzzles/boards";
import { Bulbs } from "../puzzles/bulbs";
import { WallGrid } from "../puzzles/wall-grid";
import { ELEVATOR_FRONT } from "../floors/kit";

/** Something on the wall of the elevator to work on while it climbs. Lights and pipes take turns, and it is a new one each time. */
export class LiftLights {
  /** What it says when it is done. */
  readonly praise: string;
  private readonly puzzle: { readonly usables: readonly Usable[]; readonly step: Usable | null };

  constructor(private readonly scope: Scope, sound: Pick<GameSound, "tick" | "ding">, rng: Rng, which: number, onSolved: () => void) {
    const at = onRight(ELEVATOR_FRONT.halfWidth, -2.28, 1.38);
    const pipes = which % 2 === 1;
    this.puzzle = pipes ? turnPipes(scope, sound, rng, at, onSolved) : new Bulbs({ scope, sound, riddleRng: rng }, { at, columns: CONFIG.lift.size, rows: CONFIG.lift.size, scale: CONFIG.lift.scale, presses: CONFIG.lift.presses[which]!, onSolved });
    new TextPanel(scope, "lift-lights", { width: 0.84, height: 0.2, size: 0.36, background: "#f3e7cd", at: beside(at, 0, 0.55, 0.01), facing: at.facing }).set(pipes ? `Join every pipe: +${CONFIG.lift.seconds} seconds\nPress one to turn it. No loose ends.` : `Light all nine: +${CONFIG.lift.seconds} seconds\nEach one changes its neighbors.`, "#3a2a1c");
    this.praise = pipes ? "Not a drop spilled. The elevator gives you more time." : "All nine. The elevator is impressed, and gives you more time.";
    scope.finishDetails();
  }

  get usables(): readonly Usable[] {
    return this.puzzle.usables;
  }

  get step(): Usable | null {
    return this.puzzle.step;
  }

  dispose(): void {
    this.scope.dispose();
  }
}

/** Pipes that have to hang together, from the gold one. */
function turnPipes(scope: Scope, sound: Pick<GameSound, "tick" | "ding">, rng: Rng, at: WallAt, onSolved: () => void): { readonly usables: readonly Usable[]; readonly step: Usable | null } {
  const board = pipeBoard(rng, CONFIG.lift.size);
  const values = [...board.start];
  let solved = false;
  const grid = new WallGrid({ scope, sound }, {
    at, cell: CONFIG.lift.pipes, columns: board.columns, rows: board.rows, faces: board.faces, start: board.look(values),
    press: {
      can: (i) => board.can(i),
      label: () => board.label,
      use: (i) => {
        values[i] = board.turn(values[i]!);
        board.look(values).forEach((face, n) => grid.show(n, face));
        if (!board.fits(values)) return;
        solved = true;
        sound.ding();
        onSolved();
      },
    },
  });
  const open = values.flatMap((_, i) => (board.can(i) ? [i] : []));
  return {
    get usables() {
      return solved ? [] : grid.usables;
    },
    get step() {
      return solved ? null : grid.usables[open.findIndex((i) => values[i] !== board.answer[i])] ?? null;
    },
  };
}
