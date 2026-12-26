import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Scope } from "../core/scope";

/** Height of a figure's middle above its feet. */
export const FIGURE_LIFT = 1.1;

/** A plain standing person made of boxes. Move and turn the returned mesh by its middle. */
export function buildFigure(scope: Scope, name: string, color: string, options: { glow?: number; eyes?: string } = {}): Mesh {
  const part = (minX: number, maxX: number, minY: number, maxY: number, depth: number, paint = color, glow = options.glow ?? 0): Mesh =>
    scope.box(name, { minX, maxX, minY, maxY, minZ: -depth / 2, maxZ: depth / 2 }, paint, { solid: false, glow, moves: true });
  const root = part(-0.17, 0.17, 0.8, 1.4, 0.2);
  const parts = [
    part(-0.15, -0.03, 0, 0.8, 0.16),
    part(0.03, 0.15, 0, 0.8, 0.16),
    part(-0.27, -0.19, 0.75, 1.38, 0.12),
    part(0.19, 0.27, 0.75, 1.38, 0.12),
    part(-0.11, 0.11, 1.48, 1.78, 0.22),
  ];
  if (options.eyes) {
    for (const x of [-0.06, 0.06]) {
      const eye = part(x - 0.02, x + 0.02, 1.62, 1.66, 0.02, options.eyes, 1);
      eye.position.z = 0.12;
      parts.push(eye);
    }
  }
  for (const child of parts) {
    child.position.y -= FIGURE_LIFT;
    child.parent = root;
  }
  return root;
}

