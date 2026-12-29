import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import { CONFIG } from "../config";

/** Small moves, like a picture swinging aside. Nothing here is ever solid. */
export class Motions {
  private readonly going: { mesh: Mesh; from: readonly number[]; by: readonly number[]; time: number; seconds: number; done: () => void }[] = [];

  /** Slides a mesh by this much, and tilts it if asked. Something already moving is finished first. */
  move(mesh: Mesh, [x, y, z]: readonly [number, number, number], [rx, ry, rz]: readonly [number, number, number] = [0, 0, 0], seconds: number = CONFIG.fixtures.moveSeconds, done = (): void => {}): void {
    const at = this.going.findIndex((one) => one.mesh === mesh);
    if (at >= 0) this.put(this.going.splice(at, 1)[0]!, 1);
    const { position, rotation } = mesh;
    this.going.push({ mesh, from: [position.x, position.y, position.z, rotation.x, rotation.y, rotation.z], by: [x, y, z, rx, ry, rz], time: 0, seconds, done });
  }

  private put({ mesh, from, by }: (typeof this.going)[number], t: number): void {
    const eased = 1 - (1 - t) ** 3;
    const [x, y, z, rx, ry, rz] = from.map((value, i) => value + by[i]! * eased) as [number, number, number, number, number, number];
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, rz);
  }

  update(dt: number): void {
    for (let i = this.going.length - 1; i >= 0; i--) {
      const one = this.going[i]!;
      one.time += dt;
      this.put(one, Math.min(1, one.time / one.seconds));
      if (one.time < one.seconds) continue;
      this.going.splice(i, 1);
      one.done();
    }
  }
}
