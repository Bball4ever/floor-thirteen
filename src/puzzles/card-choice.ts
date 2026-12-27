import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import { CONFIG } from "../config";
import type { Vec3 } from "../core/physics";
import type { Rng } from "../core/rng";
import type { Scope } from "../core/scope";
import type { Decoy } from "../floors/types";
import type { Mark } from "./art";
import { PictureSheet } from "./pictures";

interface Fake extends Decoy {
  mesh: Mesh;
}

export function shuffled<T>(rng: Rng, items: readonly T[]): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/** A card on every stand, each under its own picture. They all look the same, and one is real. */
export class CardChoice<T> {
  private readonly fakes: Fake[];
  /** Which stand has the real card. */
  answer = 0;

  constructor(
    scope: Scope,
    accent: string,
    private readonly spots: readonly Vec3[],
    /** What each stand is about, in the same order as the spots. */
    readonly items: readonly T[],
    draw: (item: T) => Mark,
    /** How far above its card each picture hangs. */
    above: number = CONFIG.puzzle.picture.above,
  ) {
    const sheet = new PictureSheet(scope, items.map(draw), accent);
    this.fakes = spots.map((spot, i) => {
      const { x, y, z } = spot;
      sheet.cube(i, { x, y: y + above, z });
      // The same as the game's own keycard, or the real one would stand out.
      const mesh = scope.box("fake-card", { minX: x - 0.14, maxX: x + 0.14, minY: y - 0.09, maxY: y + 0.09, minZ: z - 0.01, maxZ: z + 0.01 }, accent, { solid: false, glow: 0.6, moves: true });
      return { spot, taken: false, mesh };
    });
    this.place(spots[0]!);
  }

  /** All of them look alike, even through walls. */
  get cards(): readonly Mesh[] {
    return this.fakes.map((fake) => fake.mesh);
  }

  /** Every card but the real one. */
  get decoys(): readonly Decoy[] {
    return this.fakes.filter((_, i) => i !== this.answer);
  }

  /** What the real card's stand is about. */
  get item(): T {
    return this.items[this.answer]!;
  }

  place(spot: Vec3): void {
    const at = this.spots.indexOf(spot);
    if (at >= 0) this.answer = at;
    this.fakes.forEach((fake, i) => {
      fake.taken = false;
      fake.mesh.setEnabled(i !== this.answer);
    });
  }

  take(decoy: Decoy): void {
    (decoy as Fake).mesh.setEnabled(false);
  }

  /** Fakes turn as slowly as the real one. */
  update(dt: number): void {
    for (const { mesh } of this.fakes) mesh.rotation.y += dt;
  }
}
