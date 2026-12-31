import "@babylonjs/core/Engines/Extensions/engine.dynamicTexture";
import { VertexBuffer } from "@babylonjs/core/Buffers/buffer";
import { DynamicTexture } from "@babylonjs/core/Materials/Textures/dynamicTexture";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Scene } from "@babylonjs/core/scene";
import { CONFIG } from "../config";
import { makeRng } from "./rng";

/** Patterns for big surfaces, drawn in code. */
export type Pattern = "carpet" | "tiles" | "planks" | "wallpaper" | "paneling" | "ceiling" | WallPattern | "canvas" | "panes";
/** Other walls than wallpaper. All of them run from the baseboard to the top once. */
export type WallPattern = "brick" | "tiled" | "stripes" | "greenhouse";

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

/** Only a baseboard and a line under the ceiling. */
function trimLow(pen: CanvasRenderingContext2D, w: number, h: number, _accent: string, meters: number): void {
  pen.fillStyle = dark(0.5);
  pen.fillRect(0, h - (0.14 / meters) * h, w, h);
  pen.fillStyle = pale(0.4);
  pen.fillRect(0, 0, w, (0.09 / meters) * h);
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
  brick(pen, w, h, accent, meters) {
    const rows = Math.round(meters / 0.15);
    const row = h / rows;
    for (let i = 0; i < rows; i++) {
      for (const n of [0, 1]) {
        pen.fillStyle = (i * 3 + n * 5) % 4 === 0 ? dark(0.13) : (i + n) % 3 === 0 ? pale(0.09) : dark(0.04);
        pen.fillRect((n / 2 + (i % 2) / 4) * w, i * row, w / 2, row);
      }
      pen.fillStyle = pale(0.22);
      pen.fillRect(0, i * row, w, 3);
      for (const n of [0, 1]) pen.fillRect((n / 2 + (i % 2) / 4) * w, i * row, 3, row);
    }
    trimLow(pen, w, h, accent, meters);
  },
  // White tiles up to the shoulder, and paint above them.
  tiled(pen, w, h, accent, meters) {
    const top = h - (1.5 / meters) * h;
    pen.fillStyle = pale(0.75);
    pen.fillRect(0, top, w, h - top);
    pen.fillStyle = dark(0.16);
    const side = (0.2 / meters) * h;
    for (let y = h; y > top; y -= side) pen.fillRect(0, y - 2, w, 2);
    for (let i = 0; i < 4; i++) pen.fillRect((i * w) / 4, top, 3, h - top);
    pen.fillStyle = accent;
    pen.fillRect(0, top - side * 0.6, w, side * 0.6);
    trimLow(pen, w, h, accent, meters);
  },
  // The inside of a tent.
  stripes(pen, w, h, accent, meters) {
    pen.fillStyle = accent;
    pen.fillRect(0, 0, w / 2, h);
    pen.fillStyle = dark(0.07);
    for (const at of [0.44, 0.94]) pen.fillRect(at * w, 0, w * 0.06, h);
    trimLow(pen, w, h, accent, meters);
  },
  // Panes in a painted frame, with bushes behind them.
  greenhouse(pen, w, h, accent, meters) {
    const low = h - (0.6 / meters) * h;
    const rng = makeRng("bushes");
    pen.fillStyle = "#cfe6dc";
    pen.fillRect(0, 0, w, low);
    for (let i = 0; i < 26; i++) {
      pen.fillStyle = ["#7fb58a", "#9cc79a", "#6aa57c"][i % 3]!;
      const [x, r] = [rng() * w, w * (0.06 + rng() * 0.08)];
      const y = low - rng() * h * 0.3;
      for (const at of [x - w, x, x + w]) {
        pen.beginPath();
        pen.arc(at, y, r, 0, Math.PI * 2);
        pen.fill();
        pen.fillRect(at - r, y, r * 2, low - y);
      }
    }
    pen.fillStyle = accent;
    for (const at of [0, 0.5]) pen.fillRect(at * w, 0, w * 0.035, low);
    for (const at of [0, 0.45]) pen.fillRect(0, at * low, w, h * 0.018);
    pen.fillRect(0, low - h * 0.02, w, h * 0.03);
    trimLow(pen, w, h, accent, meters);
  },
  canvas(pen, w, h, accent) {
    pen.fillStyle = accent;
    pen.fillRect(0, 0, w / 2, h);
    pen.fillStyle = dark(0.08);
    pen.fillRect(0, 0, w, 3);
  },
  panes(pen, w, h, accent) {
    pen.fillStyle = pale(0.25);
    pen.fillRect(w * 0.1, h * 0.1, w * 0.3, h * 0.8);
    pen.fillStyle = accent;
    pen.fillRect(0, 0, w * 0.06, h);
    pen.fillRect(0, 0, w, h * 0.06);
  },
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
