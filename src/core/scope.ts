import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Scene } from "@babylonjs/core/scene";
import "@babylonjs/core/Meshes/thinInstanceMesh";
import { drawPaint, fitPaint, type Paint } from "./paint";
import { overlaps, type Box, type Vec3, type World } from "./physics";

/** Owns everything built for one place. Disposing the scope removes all of it. */
export class Scope {
  private readonly cleanups: (() => void)[] = [];
  private readonly materials = new Map<string, StandardMaterial>();
  /** Glowing things that shine as brightly as the room is lit. */
  private readonly lit: { material: StandardMaterial; color: Color3 }[] = [];
  /** Ceiling lamps waiting for the rest of the room, so they can keep out of its way. */
  private hanging: { mesh: Mesh; color: string; places: readonly Vec3[]; reach: Vec3 } | null = null;

  constructor(readonly scene: Scene, readonly world: World) {}

  /** Run something when this place is torn down. */
  onDispose(cleanup: () => void): void {
    this.cleanups.push(cleanup);
  }

  material(color: string, glow = 0, paint?: Paint): StandardMaterial {
    const key = [color, glow, ...(paint ? Object.values(paint) : [])].join("/");
    let material = this.materials.get(key);
    if (!material) {
      material = new StandardMaterial(key, this.scene);
      material.diffuseColor = Color3.FromHexString(color);
      material.specularColor = Color3.Black();
      material.emissiveColor = Color3.FromHexString(color).scale(glow);
      const pattern = paint && drawPaint(this.scene, color, paint);
      if (pattern) {
        material.diffuseTexture = pattern;
        material.diffuseColor = Color3.White();
      }
      this.materials.set(key, material);
      const made = material;
      this.onDispose(() => made.dispose(true, true));
    }
    return material;
  }

  /** A box you can see. It is also solid unless `solid` is false. Set `moves` if it will be moved later. */
  box(name: string, box: Box, color: string, options: { solid?: boolean; glow?: number; moves?: boolean; paint?: Paint } = {}): Mesh {
    const mesh = CreateBox(
      name,
      { width: box.maxX - box.minX, height: box.maxY - box.minY, depth: box.maxZ - box.minZ },
      this.scene,
    );
    mesh.position.set((box.minX + box.maxX) / 2, (box.minY + box.maxY) / 2, (box.minZ + box.maxZ) / 2);
    mesh.material = this.material(color, options.glow, options.paint);
    if (options.paint) fitPaint(mesh, options.paint);
    mesh.isPickable = false;
    if (!options.moves) mesh.freezeWorldMatrix();
    this.onDispose(() => mesh.dispose());
    if (options.solid !== false) this.solid(box);
    return mesh;
  }

  /** Take ownership of a mesh built some other way. */
  own(mesh: Mesh, color: string, glow = 0): Mesh {
    mesh.material = this.material(color, glow);
    mesh.isPickable = false;
    this.onDispose(() => mesh.dispose());
    return mesh;
  }

  /** Many copies of one shape, drawn in one go. `flip` turns a copy upside down. */
  copies(mesh: Mesh, color: string, places: readonly { x: number; y: number; z: number; flip?: boolean }[], glow = 0): Mesh {
    this.own(mesh, color, glow);
    if (!places.length) {
      mesh.setEnabled(false);
      return mesh;
    }
    const matrices = new Float32Array(places.length * 16);
    places.forEach(({ x, y, z, flip }, i) => {
      // Half a turn around x keeps the shape the right way out.
      const s = flip ? -1 : 1;
      matrices.set([1, 0, 0, 0, 0, s, 0, 0, 0, 0, s, 0, x, y, z, 1], i * 16);
    });
    mesh.thinInstanceSetBuffer("matrix", matrices, 16, true);
    mesh.freezeWorldMatrix();
    return mesh;
  }

  /** Lamps, all one shape. `reach` is how far each needs to be clear, from its middle, on each side. */
  hangLamps(mesh: Mesh, color: string, places: readonly Vec3[], reach: Vec3): void {
    this.hanging = { mesh, color, places, reach };
  }

  /** Call once everything else is built. Any lamp that would cut into something solid is left out. */
  finishLamps(): void {
    if (!this.hanging) return;
    const { mesh, color, places, reach } = this.hanging;
    this.hanging = null;
    const around = ({ x, y, z }: Vec3): Box => ({ minX: x - reach.x, maxX: x + reach.x, minY: y - reach.y, maxY: y, minZ: z - reach.z, maxZ: z + reach.z });
    const things = [...this.world.solids, ...this.world.movers];
    this.copies(mesh, color, places.filter((place) => !things.some((thing) => overlaps(around(place), thing))), 1);
    this.dimWithRoom(color, 1);
  }

  /** Makes everything with this glowing color go up and down with the lights. */
  dimWithRoom(color: string, glow: number): void {
    this.lit.push({ material: this.material(color, glow), color: Color3.FromHexString(color).scale(glow) });
  }

  /** 1 is fully lit. */
  shine(level: number): void {
    for (const { material, color } of this.lit) color.scaleToRef(level, material.emissiveColor);
  }

  solid(box: Box): void {
    this.world.solids.add(box);
    this.onDispose(() => this.world.solids.delete(box));
  }

  dispose(): void {
    while (this.cleanups.length) this.cleanups.pop()!();
    this.materials.clear();
    this.lit.length = 0;
    this.hanging = null;
  }
}
