import { furnish, type Place } from "../floors/furniture";
import type { FloorContext, Notebook, Usable } from "../floors/types";
import { shuffled } from "./card-choice";

/** Clues hidden around a floor. Each one found goes into the notebook and stays there, even after a hit. */
export class ClueHunt {
  readonly places: readonly { readonly usable: Usable; readonly clue: number | null; searched: boolean }[];
  /** Which clues have been found. */
  private readonly found: boolean[];

  constructor(
    private readonly ctx: FloorContext,
    places: readonly Place[],
    /** In the order they belong in the notebook. */
    private readonly clues: readonly string[],
    /** What the building says when there is nothing there. Under 15 words each. */
    readonly jokes: readonly string[],
    private readonly options: { /** Written in the notebook from the start. */ heading?: string; onFound?(clue: number): void } = {},
  ) {
    const { scope, riddleRng } = ctx;
    this.found = clues.map(() => false);
    const hiding = shuffled(riddleRng, places.map((_, i) => (i < clues.length ? i : null)));
    const quips = shuffled(riddleRng, jokes);
    let told = 0;
    this.places = places.map((place, i) => {
      const { label, spot, open } = furnish(scope, place);
      const one = {
        clue: hiding[i]!,
        searched: false,
        usable: {
          spot, label,
          use: () => {
            if (one.searched) return;
            one.searched = true;
            open();
            if (one.clue === null) {
              ctx.sound.creak();
              // Looking in the wrong place costs nothing but the walk.
              return ctx.say(quips[told++ % quips.length]!);
            }
            this.found[one.clue] = true;
            ctx.sound.pickup();
            this.options.onFound?.(one.clue);
          },
        },
      };
      return one;
    });
  }

  get done(): boolean {
    return this.found.every(Boolean);
  }

  get notebook(): Notebook {
    return { heading: this.options.heading ?? "", lines: this.clues.filter((_, i) => this.found[i]), total: this.clues.length };
  }

  /** Everywhere still worth a look. */
  get usables(): readonly Usable[] {
    return this.done ? [] : this.places.filter(({ searched }) => !searched).map(({ usable }) => usable);
  }

  /** Where someone who doesn't know would look next: the nearest place they haven't tried. */
  get step(): Usable | null {
    const { x, z } = this.ctx.player.pos;
    const far = ({ spot }: Usable): number => Math.hypot(spot.x - x, spot.z - z);
    return [...this.usables].sort((a, b) => far(a) - far(b))[0] ?? null;
  }
}
