import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Scope } from "../core/scope";
import type { Keepsake } from "../puzzles/keepsakes";
import { PictureSheet } from "../puzzles/pictures";

const BACK = -2.8;
const ROW = 6;
const SIZE = 0.3;

/** Where a keepsake stands on the shelves at the back of the elevator. */
const place = (i: number) => ({ x: 1.05 - (i % ROW) * 0.42, y: i < ROW ? 1.72 : 1.26, z: BACK + 0.1 });

/** What a guest has done to the elevator this run. The elevator itself never changes. */
export class Cabin {
  private readonly shelf: readonly Mesh[];

  constructor(private readonly scope: Scope, keepsakes: readonly Keepsake[]) {
    for (const y of [1.08, 1.54]) scope.box("shelf", { minX: -1.32, maxX: 1.32, minY: y, maxY: y + 0.03, minZ: BACK, maxZ: BACK + 0.2 }, "#8a5a3c", { solid: false });
    const sheet = keepsakes.length ? new PictureSheet(scope, keepsakes.map(({ picture }) => ({ picture })), "", null) : null;
    this.shelf = keepsakes.map((_, i) => sheet!.flat(i, place(i), Math.PI, SIZE));
    this.show(0);
  }

  /** Puts out what the first few floors left behind. */
  show(count: number): void {
    this.shelf.forEach((mesh, i) => mesh.setEnabled(i < count));
  }

  dispose(): void {
    this.scope.dispose();
  }
}
