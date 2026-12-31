import "@babylonjs/core/Engines/Extensions/engine.dynamicTexture";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { DynamicTexture } from "@babylonjs/core/Materials/Textures/dynamicTexture";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { CreatePlane } from "@babylonjs/core/Meshes/Builders/planeBuilder";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Vec3 } from "./physics";
import type { Scope } from "./scope";

export interface PanelOptions {
  width: number;
  height: number;
  at: Vec3;
  /** Which way someone looks to read it: 0 is toward +z. */
  facing: number;
  /** Letter height as a share of the panel height. */
  size: number;
  background: string;
  /** Color of a thin frame around the writing. */
  frame?: string;
  font?: string;
}

/** A flat sign with writing on it. */
export class TextPanel {
  /** What the sign says now. */
  text = "";
  private color = "";
  readonly plane: Mesh;
  private readonly material: StandardMaterial;
  private readonly texture: DynamicTexture | null = null;

  /** Where it hangs. */
  get at(): Vec3 {
    return this.options.at;
  }

  constructor(scope: Scope, name: string, private readonly options: PanelOptions) {
    const { width, height, at, facing } = options;
    const plane = (this.plane = CreatePlane(name, { width, height }, scope.scene));
    plane.position.set(at.x, at.y, at.z);
    plane.rotation.y = facing;
    plane.isPickable = false;
    plane.freezeWorldMatrix();
    const material = (this.material = new StandardMaterial(name, scope.scene));
    material.disableLighting = true;
    material.emissiveColor = Color3.White();
    plane.material = material;
    // Logic tests run without a page to draw on.
    if (typeof document !== "undefined") {
      const pixels = 256 / height;
      this.texture = new DynamicTexture(name, { width: Math.round(width * pixels), height: 256 }, scope.scene, true);
      material.diffuseTexture = this.texture;
      material.emissiveTexture = this.texture;
    }
    scope.onDispose(() => {
      plane.dispose();
      material.dispose(true, true);
    });
  }

  get shown(): boolean {
    return this.plane.isEnabled();
  }

  /** 1 is as clear as day, and 0 is gone. */
  fade(clear: number): void {
    this.plane.setEnabled(clear > 0);
    this.material.alpha = clear;
  }

  /** Letters between two stars are bold, and in `bright`. */
  set(text: string, color: string, bright = "#c0341d"): void {
    if (text === this.text && color === this.color) return;
    this.text = text;
    this.color = color;
    if (!this.texture) return;
    const context = this.texture.getContext() as CanvasRenderingContext2D;
    const { width, height } = this.texture.getSize();
    context.fillStyle = this.options.background;
    context.fillRect(0, 0, width, height);
    if (this.options.frame) {
      context.strokeStyle = this.options.frame;
      context.lineWidth = height * 0.07;
      context.strokeRect(0, 0, width, height);
    }
    context.fillStyle = color;
    context.textAlign = "center";
    context.textBaseline = "middle";
    // Letters are wider on some computers than on others, so they shrink until all of it fits.
    let size = Math.round(height * this.options.size);
    let lines: string[] = [];
    for (; ; size--) {
      context.font = `${size}px ${this.options.font ?? "Georgia, serif"}`;
      lines = wrap(context, text, width * 0.88);
      const widest = Math.max(...lines.map((line) => context.measureText(line).width));
      const tall = ((lines.length - 1) * 1.25 + 1) * size;
      if (size <= 8 || (widest <= width * 0.9 && tall <= height * 0.96)) break;
    }
    const font = context.font;
    let bold = false;
    lines.forEach((line, i) => {
      const y = height / 2 + (i - (lines.length - 1) / 2) * size * 1.25;
      if (!line.includes("*") && !bold) return context.fillText(line, width / 2, y);
      const parts = line.split("*").map((part, n) => {
        if (n) bold = !bold;
        context.font = bold ? `bold ${font}` : font;
        return { part, bold, wide: context.measureText(part).width };
      });
      let x = (width - parts.reduce((sum, { wide }) => sum + wide, 0)) / 2;
      context.textAlign = "left";
      for (const { part, bold, wide } of parts) {
        context.font = bold ? `bold ${font}` : font;
        context.fillStyle = bold ? bright : color;
        context.fillText(part, x, y);
        x += wide;
      }
      context.textAlign = "center";
      context.fillStyle = color;
      context.font = font;
    });
    this.texture.update();
  }
}

function wrap(context: CanvasRenderingContext2D, text: string, width: number): string[] {
  const lines: string[] = [];
  for (const paragraph of text.split("\n")) {
    let line = "";
    for (const word of paragraph.split(" ")) {
      const longer = line ? `${line} ${word}` : word;
      if (line && context.measureText(longer).width > width) {
        lines.push(line);
        line = word;
      } else {
        line = longer;
      }
    }
    lines.push(line);
  }
  return lines;
}
