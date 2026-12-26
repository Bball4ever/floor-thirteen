import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Scene } from "@babylonjs/core/scene";
import type { Box, World } from "./physics";

/** Owns everything built for one place. Disposing the scope removes all of it. */
export class Scope {
  private readonly cleanups: (() => void)[] = [];
  private readonly materials = new Map<string, StandardMaterial>();

  constructor(readonly scene: Scene, readonly world: World) {}

  /** Run something when this place is torn down. */
  onDispose(cleanup: () => void): void {
    this.cleanups.push(cleanup);
  }

  material(color: string, glow = 0): StandardMaterial {
    const key = `${color}/${glow}`;
    let material = this.materials.get(key);
    if (!material) {
      material = new StandardMaterial(key, this.scene);
      material.diffuseColor = Color3.FromHexString(color);
      material.specularColor = Color3.Black();
      material.emissiveColor = Color3.FromHexString(color).scale(glow);
      this.materials.set(key, material);
      const made = material;
      this.onDispose(() => made.dispose(true, true));
    }
    return material;
  }

  /** A box you can see. It is also solid unless `solid` is false. Set `moves` if it will be moved later. */
  box(name: string, box: Box, color: string, options: { solid?: boolean; glow?: number; moves?: boolean } = {}): Mesh {
    const mesh = CreateBox(
      name,
      { width: box.maxX - box.minX, height: box.maxY - box.minY, depth: box.maxZ - box.minZ },
      this.scene,
    );
    mesh.position.set((box.minX + box.maxX) / 2, (box.minY + box.maxY) / 2, (box.minZ + box.maxZ) / 2);
    mesh.material = this.material(color, options.glow);
    mesh.isPickable = false;
    if (!options.moves) mesh.freezeWorldMatrix();
    this.onDispose(() => mesh.dispose());
    if (options.solid !== false) this.solid(box);
    return mesh;
  }

  solid(box: Box): void {
    this.world.solids.add(box);
    this.onDispose(() => this.world.solids.delete(box));
  }

  dispose(): void {
    while (this.cleanups.length) this.cleanups.pop()!();
    this.materials.clear();
  }
}
