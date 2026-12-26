import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import { CONFIG } from "../config";
import type { Paint, Pattern } from "../core/paint";
import type { Box } from "../core/physics";
import type { Scope } from "../core/scope";
import { TextPanel } from "../core/text-panel";
import type { FloorInstance } from "./types";

const T = 0.2;
/** Outer half-width and height of the elevator front, which fills the gap in the near wall. */
export const ELEVATOR_FRONT = { halfWidth: 1.5, height: 2.6 };

/** Floor, ceiling and four walls, with a gap in the near wall for the elevator. */
export function buildShell(
  scope: Scope,
  bounds: FloorInstance["bounds"],
  height: number,
  colors: { floor: string; wall: string; ceiling: string; accent: string; ground: Pattern; /** Left out outdoors. */ indoors?: boolean; /** False where the ceiling is needed for something else. */ lamps?: boolean },
  /** Leaves the ground out between two distances from the elevator. */
  pit?: { from: number; to: number; depth: number },
): void {
  const { minX, maxX, maxZ } = bounds;
  const gap = ELEVATOR_FRONT;
  const bottom = pit ? -pit.depth : 0;
  const indoors = colors.indoors !== false;
  const paint = (pattern: Pattern, tall?: number): { paint?: Paint } => (indoors ? { paint: { pattern, accent: colors.accent, height: tall } } : {});
  const ground = paint(colors.ground);
  const paper = paint("wallpaper", height);
  if (pit) {
    scope.box("ledge-near", { minX, maxX, minY: bottom, maxY: 0, minZ: 0, maxZ: pit.from }, colors.floor, ground);
    scope.box("ledge-far", { minX, maxX, minY: bottom, maxY: 0, minZ: pit.to, maxZ }, colors.floor, ground);
  } else {
    scope.box("ground", { minX, maxX, minY: -T, maxY: 0, minZ: 0, maxZ }, colors.floor, ground);
  }
  scope.box("ceiling", { minX, maxX, minY: height, maxY: height + T, minZ: 0, maxZ }, colors.ceiling, paint("ceiling"));
  scope.box("wall-left", { minX: minX - T, maxX: minX, minY: bottom, maxY: height, minZ: 0, maxZ }, colors.wall, paper);
  scope.box("wall-right", { minX: maxX, maxX: maxX + T, minY: bottom, maxY: height, minZ: 0, maxZ }, colors.wall, paper);
  scope.box("wall-far", { minX, maxX, minY: 0, maxY: height, minZ: maxZ, maxZ: maxZ + T }, colors.wall, paper);
  scope.box("near-left", { minX, maxX: -gap.halfWidth, minY: 0, maxY: height, minZ: -T, maxZ: 0 }, colors.wall, paper);
  scope.box("near-right", { minX: gap.halfWidth, maxX, minY: 0, maxY: height, minZ: -T, maxZ: 0 }, colors.wall, paper);
  scope.box(
    "near-top",
    { minX: -gap.halfWidth, maxX: gap.halfWidth, minY: gap.height, maxY: height, minZ: -T, maxZ: 0 },
    colors.wall,
    paper,
  );
  if (indoors && colors.lamps !== false) hangLamps(scope, bounds, height);
}

function hangLamps(scope: Scope, { minX, maxX, maxZ }: FloorInstance["bounds"], height: number): void {
  const { apart, width, depth, headroom, color } = CONFIG.look.lamps;
  const places = [];
  const across = Math.max(1, Math.floor((maxX - minX) / apart));
  const along = Math.max(1, Math.floor(maxZ / apart));
  for (let i = 0; i < across; i++) {
    for (let j = 0; j < along; j++) {
      places.push({ x: minX + ((i + 0.5) * (maxX - minX)) / across, y: height - 0.01, z: ((j + 0.5) * maxZ) / along });
    }
  }
  scope.hangLamps(CreateBox("lamp", { width, height: 0.03, depth }, scope.scene), color, places, { x: width / 2, y: headroom, z: depth / 2 });
}

/** Framed notices. `along` is x on the walls beside the elevator, and z on the side walls. */
export function hangPosters(
  scope: Scope,
  bounds: FloorInstance["bounds"],
  accent: string,
  posters: readonly { wall: "door" | "left" | "right"; along: number; text: string }[],
): void {
  const { width, height, eyeLine } = CONFIG.look.poster;
  posters.forEach(({ wall, along, text }, i) => {
    const [at, facing] =
      wall === "door" ? [{ x: along, y: eyeLine, z: 0.02 }, Math.PI]
      : wall === "left" ? [{ x: bounds.minX + 0.02, y: eyeLine, z: along }, -Math.PI / 2]
      : [{ x: bounds.maxX - 0.02, y: eyeLine, z: along }, Math.PI / 2];
    new TextPanel(scope, `poster-${i}`, { width, height, size: CONFIG.look.poster.size, background: "#f7efd8", frame: accent, at, facing }).set(text, "#3a2a1c");
  });
}

/**
 * A rope across the way in that drops when the safe start ends.
 * Without it, a full sprint crosses most of a floor before anything may hit the player.
 */
export function buildRope(scope: Scope, bounds: FloorInstance["bounds"], z: number, color: string): { box: Box; update(dt: number): void } {
  const { minX, maxX } = bounds;
  const { height, dropSeconds } = CONFIG.rope;
  const box: Box = { minX, maxX, minY: 0, maxY: height, minZ: z - 0.05, maxZ: z + 0.05 };
  const ropes = [0.45, 0.95].map((y) =>
    scope.box("rope", { minX, maxX, minY: y - 0.04, maxY: y + 0.04, minZ: z - 0.04, maxZ: z + 0.04 }, color, { solid: false, moves: true }),
  );
  scope.solid(box);
  let time = 0;
  return {
    box,
    update(dt) {
      time += dt;
      if (time < CONFIG.floor.safeStart) return;
      scope.world.solids.delete(box);
      const left = 1 - (time - CONFIG.floor.safeStart) / dropSeconds;
      ropes.forEach((rope, i) => (left > 0 ? (rope.position.y = [0.45, 0.95][i]! * left) : rope.setEnabled(false)));
    },
  };
}
