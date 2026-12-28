import type { Scope } from "../core/scope";

const FUR = "#d98a3c";
const PALE = "#f3dcb4";
const DARK = "#3a2a1c";

/** The hotel cat, sitting up. `facing` is which way someone looks to see its face. Call finishDetails after. */
export function sitCat(scope: Scope, x: number, y: number, z: number, facing: number): void {
  const [right, back] = [{ x: Math.round(Math.cos(facing)), z: -Math.round(Math.sin(facing)) }, { x: Math.round(Math.sin(facing)), z: Math.round(Math.cos(facing)) }];
  /** Left to right, up, and front to back, as someone facing it sees it. */
  const part = (r0: number, r1: number, u0: number, u1: number, b0: number, b1: number, color: string): void => {
    const xs = [r0, r1].flatMap((r) => [b0, b1].map((b) => x + right.x * r + back.x * b));
    const zs = [r0, r1].flatMap((r) => [b0, b1].map((b) => z + right.z * r + back.z * b));
    scope.detail({ minX: Math.min(...xs), maxX: Math.max(...xs), minY: y + u0, maxY: y + u1, minZ: Math.min(...zs), maxZ: Math.max(...zs) }, color);
  };
  part(-0.12, 0.12, 0, 0.24, -0.06, 0.16, FUR);
  part(-0.09, 0.09, 0.2, 0.32, -0.08, 0.1, FUR);
  part(-0.06, 0.06, 0.04, 0.26, -0.075, -0.06, PALE);
  for (const side of [-1, 1]) {
    part(side * 0.07 - 0.03, side * 0.07 + 0.03, 0, 0.06, -0.13, -0.05, PALE);
    part(side * 0.07 - 0.03, side * 0.07 + 0.03, 0.47, 0.54, -0.04, 0, FUR);
    part(side * 0.05 - 0.016, side * 0.05 + 0.016, 0.39, 0.43, -0.135, -0.13, DARK);
  }
  part(-0.11, 0.11, 0.3, 0.48, -0.13, 0.06, FUR);
  part(-0.045, 0.045, 0.32, 0.37, -0.145, -0.13, PALE);
  part(-0.015, 0.015, 0.36, 0.38, -0.15, -0.14, "#b8573a");
  // Two darker stripes, and a tail wrapped around the side.
  for (const up of [0.1, 0.17]) part(-0.125, 0.125, up, up + 0.03, 0, 0.12, "#b56a28");
  part(0.12, 0.17, 0, 0.05, -0.1, 0.16, FUR);
  part(0.12, 0.17, 0, 0.05, -0.15, -0.1, PALE);
}
