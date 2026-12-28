import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import { CONFIG } from "../config";
import type { Scope } from "../core/scope";

/** Left and right feet, one after the other, fading as they get older. All anyone sees of something invisible. */
export class Footprints {
  private readonly prints: { mesh: Mesh; age: number }[];
  private next = 0;
  private last: { x: number; z: number } | null = null;

  constructor(scope: Scope, color: string) {
    const { width, length, count } = CONFIG.nobody.prints;
    this.prints = Array.from({ length: count }, () => {
      const mesh = scope.box("footprint", { minX: -width / 2, maxX: width / 2, minY: 0, maxY: 0.015, minZ: -length / 2, maxZ: length / 2 }, color, { solid: false, moves: true });
      mesh.setEnabled(false);
      return { mesh, age: Infinity };
    });
  }

  /** Call with where it is now. Leaves a print for every step it takes. */
  walk(x: number, z: number): void {
    const { stride, apart } = CONFIG.nobody.prints;
    this.last ??= { x, z };
    const [dx, dz] = [x - this.last.x, z - this.last.z];
    const moved = Math.hypot(dx, dz);
    if (moved < stride) return;
    const print = this.prints[this.next % this.prints.length]!;
    const side = this.next % 2 ? apart / 2 : -apart / 2;
    print.mesh.position.set(x + (dz / moved) * side, 0.01, z - (dx / moved) * side);
    print.mesh.rotation.y = Math.atan2(dx, dz);
    print.mesh.setEnabled(true);
    print.age = 0;
    this.next++;
    this.last = { x, z };
  }

  update(dt: number): void {
    const { fades } = CONFIG.nobody.prints;
    for (const print of this.prints) {
      if (print.age >= fades) continue;
      print.age += dt;
      print.mesh.visibility = Math.max(0, 1 - print.age / fades);
      if (print.age >= fades) print.mesh.setEnabled(false);
    }
  }

  clear(): void {
    this.last = null;
    for (const print of this.prints) {
      print.age = Infinity;
      print.mesh.setEnabled(false);
    }
  }
}
