import { furnish, type Place } from "../floors/furniture";
import type { FloorContext, Notebook, Usable } from "../floors/types";
import { shuffled } from "./card-choice";

/** Where something is, for someone looking out of the elevator, in as few words as possible. */
export function whereabouts(x: number, z: number): string {
  const side = Math.abs(x) < 2 ? "straight ahead" : x < 0 ? "on the left" : "on the right";
  return `${side}, ${Math.max(1, Math.round(z))} meters in`;
}

/** Clues hidden around a floor. Each one found goes into the notebook and stays there, even after a hit. */
export class ClueHunt {
  readonly places: readonly { readonly where: string; readonly usable: Usable; readonly clue: number | null; readonly spare: string | null; readonly overhead: boolean; searched: boolean }[];
  /** Which clues have been found. */
  private readonly found: boolean[];
  /** Everything written down so far, in the order it was found: a clue's number, or a note that doesn't matter. */
  private readonly written: (number | string)[] = [];
  /** True notes that don't matter. Something in them, or in the heading, always says so. */
  readonly spares: readonly string[];

  constructor(
    private readonly ctx: FloorContext,
    places: readonly Place[],
    /** In the order they belong in the notebook. */
    private readonly clues: readonly string[],
    /** What the building says when there is nothing there. Under 15 words each. */
    readonly jokes: readonly string[],
    private readonly options: { /** Written in the notebook from the start. */ heading?: string; onFound?(clue: number): void; /** Notes that don't matter, for some of the places without a clue. */ spares?: readonly string[] } = {},
  ) {
    const { scope, riddleRng } = ctx;
    this.found = clues.map(() => false);
    const hiding = shuffled(riddleRng, places.map((_, i) => (i < clues.length ? i : null)));
    const quips = shuffled(riddleRng, jokes);
    let told = 0;
    this.spares = options.spares ?? [];
    // Which empty places have one. The rest have nothing at all.
    const empty = shuffled(riddleRng, places.map((_, i) => i).filter((i) => hiding[i] === null)).slice(0, this.spares.length);
    this.places = places.map((place, i) => {
      const { label, spot, open } = furnish(scope, place);
      const one = {
        where: whereabouts(place.x, place.z),
        overhead: place.ceiling !== undefined,
        clue: hiding[i]!,
        spare: this.spares[empty.indexOf(i)] ?? null,
        searched: false,
        usable: {
          spot, label,
          use: () => {
            if (one.searched) return;
            one.searched = true;
            open();
            if (one.clue === null) {
              if (one.spare !== null) {
                this.written.push(one.spare);
                return ctx.sound.pickup();
              }
              ctx.sound.creak();
              // Looking in the wrong place costs nothing but the walk.
              return ctx.say(quips[told++ % quips.length]!);
            }
            this.found[one.clue] = true;
            this.written.push(one.clue);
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
    return { heading: this.options.heading ?? "", lines: this.written.map((one) => (typeof one === "string" ? one : this.clues[one]!)), enough: this.done };
  }

  private left(here: (overhead: boolean) => boolean): readonly Usable[] {
    return this.done ? [] : this.places.filter(({ searched, overhead }) => !searched && here(overhead)).map(({ usable }) => usable);
  }

  /** Everywhere still worth a look, on whichever surface people are standing. */
  get usables(): readonly Usable[] {
    const up = this.ctx.player.gravity < 0;
    return this.left((overhead) => overhead === up);
  }

  /** What the front desk knows about the next one. */
  get hints(): readonly string[] {
    const next = this.places.find(({ clue, searched }) => clue !== null && !searched);
    if (!next) return [];
    const left = this.found.filter((one) => !one).length;
    return [
      `${left} still hidden. Anything you can open or move might have one.`,
      `Somewhere you can do this: ${next.usable.label.toLowerCase()}.`,
      `${next.usable.label}${next.overhead ? " on the ceiling" : ""}, ${next.where}.`,
    ];
  }

  /** Where someone who doesn't know would look next: the nearest place they haven't tried. */
  get step(): Usable | null {
    const { x, z } = this.ctx.player.pos;
    const far = ({ spot }: Usable): number => Math.hypot(spot.x - x, spot.z - z);
    return [...(this.usables.length ? this.usables : this.left(() => true))].sort((a, b) => far(a) - far(b))[0] ?? null;
  }
}
