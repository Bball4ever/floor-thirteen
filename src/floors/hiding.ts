import { CONFIG } from "../config";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Motions } from "../core/motions";
import type { Vec3 } from "../core/physics";
import type { Rng } from "../core/rng";
import type { Scope } from "../core/scope";
import { shuffled } from "../puzzles/card-choice";
import { PictureSheet } from "../puzzles/pictures";
import { beside, carry, loose, shift, type WallAt } from "./fixtures";
import type { FloorContext, Usable } from "./types";

/** Somewhere a thing could be hidden. */
export interface Place {
  readonly spot: Vec3;
  readonly label: string;
  /** Moves out of the way, whether or not anything is there. */
  open?(): void;
}

/** What it says in all the places with nothing in them. */
export const EMPTY = {
  chair: ["Somebody's old gum. Nothing else.", "Dust. Quite a lot of it.", "Nothing. The chair looks embarrassed.", "One popcorn kernel. Not a clue.", "Nothing under this one."],
  plant: ["Just dirt. The plant looks away.", "A ladybug. It isn't talking.", "Nothing but leaves back here.", "Someone overwatered this one. Nothing else.", "No. But it says thank you for visiting."],
  drawer: ["Empty, except for one paper clip.", "Forty-one rubber bands. No clue.", "A drawer full of other drawers' handles.", "Nothing filed under that.", "One mitten. Not yours."],
  lamp: ["Warm, bright, and empty.", "Nothing. Only a very surprised moth.", "Just a light bulb, doing its job."],
  talker: ["Not this one. At least they're honest.", "A note, but not the one you need.", "Wrong frame. It wishes you luck."],
  roof: ["Nothing but wind in here.", "A bird's nest. Nobody home.", "Rust, and one lost button."],
  picture: ["Only wallpaper behind this one.", "A nail. It has been very lonely.", "Another, smaller patch of dust.", "Nothing. The picture was hiding nothing.", "The wall is a different color back here."],
} as const;

/** Many places of one kind, and only one with anything in it. The first wrong one is free, and every other one is a mistake. */
export class Hiding {
  found = false;
  /** Every one of them, checked or not. */
  readonly all: readonly Usable[];
  private readonly checked = new Set<number>();

  constructor(ctx: FloorContext, rng: Rng, kind: keyof typeof EMPTY, places: readonly Place[], private readonly right: number, onFound: () => void) {
    const lines = shuffled(rng, EMPTY[kind]);
    this.all = places.map(({ spot, label, open }, i) => ({
      spot, label,
      use: () => {
        if (this.found || this.checked.has(i)) return;
        this.checked.add(i);
        open?.();
        if (i !== right) {
          ctx.sound.thud();
          if (this.checked.size > CONFIG.puzzle.freeLooks) ctx.mistake();
          return ctx.say(lines[(this.checked.size - 1) % lines.length]!);
        }
        this.found = true;
        ctx.sound.ding();
        onFound();
      },
    }));
  }

  /** What is left to check. */
  get usables(): readonly Usable[] {
    return this.found ? [] : this.all.filter((_, i) => !this.checked.has(i));
  }

  get step(): Usable | null {
    return this.found ? null : this.all[this.right]!;
  }
}

/** A row of drawers, each with a label. They slide out a little when opened. */
export function drawers(scope: Scope, motions: Motions, names: readonly string[], places: readonly WallAt[], color: string): Place[] {
  const labels = new PictureSheet(scope, names.map((text) => ({ text })), color);
  return names.map((name, i) => {
    const at = places[i]!;
    const face = labels.flat(i, beside(at, 0, 0.03, 0.05), at.facing, 0.26);
    const front: Mesh = carry(
      loose(scope, at, [-0.31, 0.31, -0.2, 0.2, -0.3, 0.04], color, 0, "drawer"),
      loose(scope, at, [-0.09, 0.09, -0.17, -0.13, 0.04, 0.08], "#d9b05a", 0.2, "handle"), face,
    );
    return { spot: beside(at, 0, 0, 0.1), label: `Open drawer ${name}`, open: () => shift(motions, at, front, 0, 0, 0, 0.26) };
  });
}
