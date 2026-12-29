import { VertexBuffer } from "@babylonjs/core/Buffers/buffer";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { DynamicTexture } from "@babylonjs/core/Materials/Textures/dynamicTexture";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Vector4 } from "@babylonjs/core/Maths/math.vector";
import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import { CreatePlane } from "@babylonjs/core/Meshes/Builders/planeBuilder";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import { CONFIG } from "../config";
import type { Vec3 } from "../core/physics";
import type { Scope } from "../core/scope";
import { drawMark, type Mark } from "./art";

const PAPER = "#f7efd8";

/** Several pictures on one sheet, so a whole floor's worth costs one material. With no paper, each is cut out along its outline. */
export class PictureSheet {
  private readonly material: StandardMaterial;

  constructor(private readonly scope: Scope, private readonly marks: readonly Mark[], frame: string, paper: string | null = PAPER) {
    const { pixels, border } = CONFIG.puzzle.picture;
    this.material = new StandardMaterial("pictures", scope.scene);
    this.material.disableLighting = true;
    this.material.emissiveColor = Color3.White();
    // Logic tests run without a page to draw on.
    if (typeof document !== "undefined") {
      const texture = new DynamicTexture("pictures", { width: pixels * marks.length, height: pixels }, scope.scene, true);
      const pen = texture.getContext() as CanvasRenderingContext2D;
      marks.forEach((mark, i) => {
        const edge = pixels * border;
        if (paper) {
          pen.fillStyle = frame;
          pen.fillRect(i * pixels, 0, pixels, pixels);
          pen.fillStyle = paper;
          pen.fillRect(i * pixels + edge, edge, pixels - edge * 2, pixels - edge * 2);
        }
        drawMark(pen, mark, i * pixels + edge * 2, edge * 2, pixels - edge * 4);
      });
      texture.update();
      // No paper: only the drawing itself shows.
      texture.hasAlpha = !paper;
      this.material.diffuseTexture = this.material.emissiveTexture = texture;
    }
    scope.onDispose(() => this.material.dispose(true, true));
  }

  private part(i: number): Vector4 {
    const share = 1 / this.marks.length;
    return new Vector4(i * share, 0, (i + 1) * share, 1);
  }

  private add(mesh: Mesh, { x, y, z }: Vec3): Mesh {
    mesh.position.set(x, y, z);
    mesh.isPickable = false;
    mesh.material = this.material;
    this.scope.onDispose(() => mesh.dispose());
    return mesh;
  }

  /** A block with the same picture on every side, readable from anywhere. */
  cube(i: number, at: Vec3, size: number = CONFIG.puzzle.picture.cube): Mesh {
    const face = this.part(i);
    const mesh = this.add(CreateBox("picture", { size, faceUV: [face, face, face, face, face, face], wrap: true }, this.scope.scene), at);
    mesh.freezeWorldMatrix();
    return mesh;
  }

  /** Lying on the floor, the right way up for someone coming from the elevator. */
  lying(i: number, at: Vec3, size: number): Mesh {
    const mesh = this.flat(i, at, 0, size);
    mesh.rotation.x = Math.PI / 2;
    return mesh;
  }

  /** Flat on a wall. `facing` is which way someone looks to see it: 0 is toward +z. */
  flat(i: number, at: Vec3, facing: number, size: number, mirrored = false): Mesh {
    const mesh = this.add(CreatePlane("picture", { size }, this.scope.scene), at);
    const part = this.part(i);
    const [left, right] = mirrored ? [part.z, part.x] : [part.x, part.z];
    mesh.setVerticesData(VertexBuffer.UVKind, [left, 0, right, 0, right, 1, left, 1]);
    mesh.rotation.y = facing;
    return mesh;
  }
}
