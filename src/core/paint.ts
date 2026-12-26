import "@babylonjs/core/Engines/Extensions/engine.dynamicTexture";
import { VertexBuffer } from "@babylonjs/core/Buffers/buffer";
import { DynamicTexture } from "@babylonjs/core/Materials/Textures/dynamicTexture";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Scene } from "@babylonjs/core/scene";
import { CONFIG } from "../config";
import { makeRng } from "./rng";

/** Patterns for big surfaces, drawn in code. */
export type Pattern = "carpet" | "tiles" | "planks" | "wallpaper" | "paneling" | "ceiling";

export interface Paint {
  pattern: Pattern;
  accent: string;
  /** Room height in meters, for wallpaper, which runs from the baseboard to the top once. */
  height?: number;
}

/** Trim that is the same all the way along a wall. */
function trim(pen: CanvasRenderingContext2D, w: number, h: number, accent: string, meters: number): void {
  const y = (up: number): number => h - (up / meters) * h;
  // Below the rail the wall is darker, like wood paneling.
  pen.fillStyle = dark(0.16);
  pen.fillRect(0, y(1.05), w, h);
  pen.fillStyle = accent;
  pen.fillRect(0, y(1.13), w, y(1.05) - y(1.13));
  pen.fillStyle = dark(0.5);
  pen.fillRect(0, y(0.14), w, h);
  pen.fillStyle = pale(0.4);
  pen.fillRect(0, 0, w, y(meters - 0.09));
}

type Draw = (pen: CanvasRenderingContext2D, w: number, h: number, accent: string, meters: number) => void;

const dark = (amount: number): string => `rgba(20, 12, 8, ${amount})`;
const pale = (amount: number): string => `rgba(255, 248, 230, ${amount})`;

const DRAW: Record<Pattern, Draw> = {
  // Hotel carpet: rows of diamonds, with the floor's color in the middle.
  carpet(pen, w, h, accent) {
    const diamond = (x: number, y: number, r: number, color: string, alpha = 1): void => {
      pen.globalAlpha = alpha;
      pen.fillStyle = color;
      pen.beginPath();
      pen.moveTo(x, y - r);
      pen.lineTo(x + r, y);
      pen.lineTo(x, y + r);
      pen.lineTo(x - r, y);
      pen.fill();
      pen.globalAlpha = 1;
    };
    for (const [x, y] of [[0, 0], [w, 0], [0, h], [w, h], [w / 2, h / 2]] as const) {
      diamond(x, y, w * 0.34, dark(0.22));
      diamond(x, y, w * 0.2, pale(0.12));
      diamond(x, y, w * 0.1, accent, 0.55);
    }
  },
  tiles(pen, w, h) {
    pen.fillStyle = pale(0.1);
    pen.fillRect(0, 0, w / 2, h / 2);
    pen.fillRect(w / 2, h / 2, w / 2, h / 2);
    pen.fillStyle = dark(0.28);
    for (const at of [0, 0.5]) {
      pen.fillRect(w * at, 0, 2, h);
      pen.fillRect(0, h * at, w, 2);
    }
  },
  planks(pen, w, h) {
    const row = h / 4;
    for (let i = 0; i < 4; i++) {
      pen.fillStyle = i % 2 ? dark(0.07) : pale(0.05);
      pen.fillRect(0, i * row, w, row);
      pen.fillStyle = dark(0.3);
      pen.fillRect(0, i * row, w, 2);
      pen.fillStyle = dark(0.08);
      pen.fillRect(((i * 0.37 + 0.1) % 1) * w, i * row, 2, row);
    }
  },
  wallpaper(pen, w, h, accent, meters) {
    pen.fillStyle = pale(0.09);
    pen.fillRect(0, 0, w / 4, h);
    pen.fillRect(w / 2, 0, w / 4, h);
    trim(pen, w, h, accent, meters);
  },
  // For a hallway that secretly slides: nothing on it shows how far you've walked.
  paneling: trim,
  ceiling(pen, w, h) {
    const rng = makeRng("ceiling");
    pen.fillStyle = dark(0.12);
    for (let i = 0; i < 60; i++) pen.fillRect(rng() * w, rng() * h, 2, 2);
    pen.fillStyle = dark(0.2);
    pen.fillRect(0, 0, w, 3);
    pen.fillRect(0, 0, 3, h);
  },
};

/** Draws the pattern over a plain color. Returns null in logic tests, which have no page to draw on. */
export function drawPaint(scene: Scene, base: string, { pattern, accent, height }: Paint): DynamicTexture | null {
  if (typeof document === "undefined") return null;
  const pixels = CONFIG.look.patternPixels;
  const size = { width: pixels, height: height ? pixels * 2 : pixels };
  // The cheapest filter that doesn't shimmer. Sharper ones doubled the cost of a frame on slow computers.
  const texture = new DynamicTexture(pattern, size, scene, true, Texture.BILINEAR_SAMPLINGMODE);
  const pen = texture.getContext() as CanvasRenderingContext2D;
  pen.fillStyle = base;
  pen.fillRect(0, 0, size.width, size.height);
  DRAW[pattern](pen, size.width, size.height, accent, height ?? 1);
  // Under the floor line of a pit, wallpaper just carries on as baseboard.
  texture.wrapU = Texture.WRAP_ADDRESSMODE;
  texture.wrapV = height ? Texture.CLAMP_ADDRESSMODE : Texture.WRAP_ADDRESSMODE;
  texture.anisotropicFilteringLevel = 1;
  texture.update();
  return texture;
}

/** Lines the pattern up with the room, so it has one size everywhere and never stretches. Call it once the mesh is in place. */
export function fitPaint(mesh: Mesh, { pattern, height }: Paint): void {
  const at = mesh.getVerticesData(VertexBuffer.PositionKind)!;
  const out = mesh.getVerticesData(VertexBuffer.NormalKind)!;
  const across = CONFIG.look.patternMeters[pattern];
  const uvs = new Float32Array((at.length / 3) * 2);
  for (let i = 0; i < at.length / 3; i++) {
    const [x, y, z] = [at[i * 3]! + mesh.position.x, at[i * 3 + 1]! + mesh.position.y, at[i * 3 + 2]! + mesh.position.z];
    const [sideways, up] = [Math.abs(out[i * 3]!) > 0.5, Math.abs(out[i * 3 + 1]!) > 0.5];
    uvs[i * 2] = (sideways ? z : x) / across;
    uvs[i * 2 + 1] = up ? z / across : y / (height ?? across);
  }
  mesh.setVerticesData(VertexBuffer.UVKind, uvs);
}
