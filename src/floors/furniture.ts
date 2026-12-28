import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Box, Vec3 } from "../core/physics";
import type { Scope } from "../core/scope";

/** Things to look in, under and behind. */
export type Piece = "plant" | "bin" | "cabinet" | "crate" | "suitcase" | "armchair" | "carton" | "coat" | "wardrobe" | "mirror";

export interface Place {
  piece: Piece;
  x: number;
  z: number;
  /** Which way its front points: 0 is toward the elevator, then a quarter turn at a time, clockwise from above. */
  turn?: 0 | 1 | 2 | 3;
  /** The height of the ceiling, for a piece that stands on that instead. */
  ceiling?: number;
}

/** minX, maxX, minY, maxY, minZ, maxZ around the middle of the piece, with its front toward -z. */
type Part = readonly [number, number, number, number, number, number];

interface Design {
  /** What pressing the key does. */
  label: string;
  /** Where to look, above or in front of anything solid. */
  spot: readonly [number, number, number];
  solids: readonly Part[];
  parts: readonly (readonly [Part, string])[];
  /** x, z, minY, maxY, and how wide it is at the bottom and the top. */
  rounds?: readonly (readonly [number, number, number, number, number, number, string])[];
  /** The part that moves when someone looks, and how far. */
  lid?: { part: Part; color: string; handle?: Part; to: readonly [number, number, number] };
}

const WOOD = { light: "#b98552", main: "#96653c", dark: "#5f3d26" };
const METAL = { light: "#a9b4b2", main: "#7f8c8c", dark: "#465152" };

const DESIGNS: Record<Piece, Design> = {
  plant: {
    label: "Look behind the plant",
    spot: [0, 0.75, 0],
    solids: [[-0.24, 0.24, 0, 0.45, -0.24, 0.24]],
    parts: [],
    rounds: [
      [0, 0, 0, 0.38, 0.19, 0.27, "#b8693f"], [0, 0, 0.38, 0.46, 0.3, 0.3, "#cf7f50"], [0, 0, 0.46, 0.47, 0.25, 0.25, "#3b2a1f"],
      [0, 0, 0.47, 0.75, 0.04, 0.04, "#6b4a30"], [0, 0, 0.62, 1.05, 0.42, 0.12, "#3f7a45"], [0, 0, 0.88, 1.3, 0.32, 0.06, "#569a55"], [0, 0, 1.14, 1.55, 0.2, 0, "#74b568"],
    ],
  },
  bin: {
    label: "Dig through the bin",
    spot: [0, 0.75, 0],
    solids: [[-0.22, 0.22, 0, 0.6, -0.22, 0.22]],
    parts: [[[-0.09, 0.05, 0.56, 0.66, -0.08, 0.04], "#f2ead2"], [[0.02, 0.13, 0.56, 0.63, -0.02, 0.1], "#e3c98f"]],
    rounds: [[0, 0, 0, 0.58, 0.17, 0.23, METAL.main], [0, 0, 0.54, 0.6, 0.25, 0.25, METAL.light], [0, 0, 0.6, 0.605, 0.2, 0.2, METAL.dark]],
  },
  cabinet: {
    label: "Open the drawer",
    spot: [0, 1.25, 0],
    solids: [[-0.36, 0.36, 0, 1.1, -0.32, 0.32]],
    parts: [
      [[-0.36, 0.36, 0.06, 1.06, -0.3, 0.32], METAL.main], [[-0.38, 0.38, 1.06, 1.1, -0.33, 0.34], METAL.light], [[-0.32, 0.32, 0, 0.06, -0.26, 0.3], METAL.dark],
      [[-0.32, 0.32, 0.1, 0.38, -0.32, -0.3], METAL.light], [[-0.32, 0.32, 0.42, 0.7, -0.32, -0.3], METAL.light],
      [[-0.1, 0.1, 0.25, 0.28, -0.35, -0.32], METAL.dark], [[-0.1, 0.1, 0.57, 0.6, -0.35, -0.32], METAL.dark], [[-0.3, 0.3, 0.75, 1, -0.305, -0.3], METAL.dark],
    ],
    lid: { part: [-0.32, 0.32, 0.74, 1.02, -0.33, -0.1], color: METAL.light, handle: [-0.1, 0.1, 0.87, 0.9, -0.36, -0.33], to: [0, 0, -0.24] },
  },
  crate: {
    label: "Look in the crate",
    spot: [0, 0.85, 0],
    solids: [[-0.38, 0.38, 0, 0.64, -0.38, 0.38]],
    parts: [
      [[-0.36, 0.36, 0, 0.58, -0.36, 0.36], WOOD.main], [[-0.38, 0.38, 0.04, 0.16, -0.38, 0.38], WOOD.light], [[-0.38, 0.38, 0.23, 0.35, -0.38, 0.38], WOOD.light],
      [[-0.38, 0.38, 0.42, 0.54, -0.38, 0.38], WOOD.light], [[-0.32, 0.32, 0.58, 0.582, -0.32, 0.32], WOOD.dark],
      ...([[-1, -1], [-1, 1], [1, -1], [1, 1]] as const).map(([x, z]): readonly [Part, string] => [[x * 0.35 - 0.05, x * 0.35 + 0.05, 0, 0.58, z * 0.35 - 0.05, z * 0.35 + 0.05], WOOD.dark]),
    ],
    lid: { part: [-0.4, 0.4, 0.585, 0.64, -0.4, 0.4], color: WOOD.light, to: [0.2, 0.03, 0.25] },
  },
  suitcase: {
    label: "Open the suitcase",
    spot: [0, 0.85, 0],
    solids: [[-0.42, 0.42, 0, 0.62, -0.17, 0.17]],
    parts: [
      [[-0.42, 0.42, 0.03, 0.6, -0.16, 0.05], "#8a3f3b"], [[-0.28, -0.2, 0.02, 0.61, -0.175, 0.06], "#d9a968"], [[0.2, 0.28, 0.02, 0.61, -0.175, 0.06], "#d9a968"],
      [[-0.12, -0.08, 0.6, 0.68, -0.08, -0.02], WOOD.dark], [[0.08, 0.12, 0.6, 0.68, -0.08, -0.02], WOOD.dark], [[-0.12, 0.12, 0.68, 0.72, -0.08, -0.02], WOOD.dark],
      [[-0.38, -0.3, 0, 0.03, -0.12, 0.12], "#2a2320"], [[0.3, 0.38, 0, 0.03, -0.12, 0.12], "#2a2320"],
    ],
    lid: { part: [-0.42, 0.42, 0.03, 0.6, 0.05, 0.17], color: "#a34f47", to: [0, 0, 0.12] },
  },
  armchair: {
    label: "Look under the cushion",
    spot: [0, 0.75, -0.1],
    solids: [[-0.46, 0.46, 0, 0.5, -0.4, 0.42], [-0.46, 0.46, 0.5, 1.05, 0.24, 0.42]],
    parts: [
      [[-0.44, 0.44, 0.1, 0.36, -0.38, 0.4], "#4a6f73"], [[-0.46, 0.46, 0.36, 1.05, 0.22, 0.42], "#5b868a"], [[-0.46, -0.3, 0.1, 0.6, -0.4, 0.3], "#5b868a"], [[0.3, 0.46, 0.1, 0.6, -0.4, 0.3], "#5b868a"],
      ...([[-1, -1], [-1, 1], [1, -1], [1, 1]] as const).map(([x, z]): readonly [Part, string] => [[x * 0.38 - 0.03, x * 0.38 + 0.03, 0, 0.1, z * 0.33 - 0.03, z * 0.33 + 0.03], WOOD.dark]),
    ],
    lid: { part: [-0.29, 0.29, 0.36, 0.49, -0.37, 0.22], color: "#d8b45f", to: [0, 0.1, -0.08] },
  },
  carton: {
    label: "Look in the box",
    spot: [0, 0.75, 0],
    solids: [[-0.34, 0.34, 0, 0.5, -0.28, 0.28]],
    parts: [[[-0.34, 0.34, 0, 0.48, -0.28, 0.28], "#c49a62"], [[-0.05, 0.05, 0.1, 0.481, -0.283, 0.283], "#e6cf9a"], [[-0.3, 0.3, 0.48, 0.482, -0.24, 0.24], WOOD.dark]],
    lid: { part: [-0.35, 0.35, 0.485, 0.51, -0.29, 0.29], color: "#d6b07a", to: [-0.3, 0.04, 0.05] },
  },
  coat: {
    label: "Check the coat pockets",
    spot: [0, 1.15, -0.28],
    solids: [[-0.1, 0.1, 0, 1.8, -0.06, 0.06]],
    parts: [
      [[-0.24, 0.24, 1.66, 1.7, -0.02, 0.02], WOOD.dark], [[-0.02, 0.02, 1.6, 1.64, -0.24, 0.24], WOOD.dark], [[-0.2, 0.2, 0.75, 1.55, -0.18, -0.05], "#3f5f86"],
      [[-0.27, -0.2, 0.9, 1.5, -0.16, -0.06], "#4d709a"], [[0.2, 0.27, 0.9, 1.5, -0.16, -0.06], "#4d709a"], [[-0.015, 0.015, 0.8, 1.45, -0.19, -0.18], "#e8c25a"],
      [[-0.16, -0.06, 0.95, 1.07, -0.19, -0.18], "#33506f"], [[0.06, 0.16, 0.95, 1.07, -0.19, -0.18], "#33506f"],
    ],
    rounds: [[0, 0, 0, 0.05, 0.24, 0.22, WOOD.dark], [0, 0, 0.05, 1.8, 0.03, 0.03, WOOD.main], [0, 0, 1.8, 1.88, 0.06, 0.02, WOOD.light]],
  },
  wardrobe: {
    label: "Look in the wardrobe",
    spot: [0, 1.2, -0.42],
    solids: [[-0.5, 0.5, 0, 2, -0.3, 0.3]],
    parts: [
      [[-0.5, 0.5, 0.08, 1.94, -0.22, 0.3], WOOD.main], [[-0.54, 0.54, 1.94, 2.02, -0.33, 0.32], WOOD.light], [[-0.52, 0.52, 0, 0.08, -0.3, 0.3], WOOD.dark],
      [[-0.48, 0, 0.12, 1.9, -0.28, -0.22], WOOD.light], [[-0.4, -0.08, 0.22, 0.9, -0.29, -0.28], WOOD.main], [[-0.4, -0.08, 1.02, 1.8, -0.29, -0.28], WOOD.main],
      [[0.02, 0.46, 0.12, 1.9, -0.225, -0.22], WOOD.dark], [[0.08, 0.2, 0.7, 1.6, -0.24, -0.225], "#b0413a"], [[0.24, 0.38, 0.8, 1.6, -0.24, -0.225], "#3f5f86"],
    ],
    lid: { part: [0.01, 0.48, 0.12, 1.9, -0.28, -0.25], color: WOOD.light, handle: [0.05, 0.08, 0.95, 1.1, -0.31, -0.28], to: [0.4, 0, -0.02] },
  },
  mirror: {
    label: "Look behind the mirror",
    spot: [0, 1.2, -0.3],
    solids: [[-0.4, 0.4, 0, 1.8, -0.14, 0.14]],
    parts: [
      [[-0.38, 0.38, 0.14, 1.78, -0.03, 0.03], WOOD.dark], [[-0.32, 0.32, 0.2, 1.72, -0.035, -0.03], "#b9d3d6"], [[-0.2, -0.1, 0.5, 1.5, -0.04, -0.035], "#dcebec"], [[-0.05, 0, 0.6, 1.4, -0.04, -0.035], "#dcebec"],
      [[-0.42, -0.34, 0, 0.9, -0.03, 0.03], WOOD.main], [[0.34, 0.42, 0, 0.9, -0.03, 0.03], WOOD.main], [[-0.44, -0.32, 0, 0.06, -0.16, 0.16], WOOD.main], [[0.32, 0.44, 0, 0.06, -0.16, 0.16], WOOD.main],
    ],
  },
};

export interface Standing {
  readonly label: string;
  readonly spot: Vec3;
  /** Shows that someone has looked here. */
  open(): void;
}

/** Stands one piece of furniture in the room. */
export function furnish(scope: Scope, { piece, x, z, turn = 0, ceiling }: Place): Standing {
  const design = DESIGNS[piece];
  const height = (y: number): number => (ceiling === undefined ? y : ceiling - y);
  /** Turned around the middle of the piece. */
  const at = (px: number, pz: number): readonly [number, number] => [[px, pz], [pz, -px], [-px, -pz], [-pz, px]][turn] as [number, number];
  const place = ([minX, maxX, minY, maxY, minZ, maxZ]: Part): Box => {
    const [a, b] = [at(minX, minZ), at(maxX, maxZ)];
    const [low, high] = [height(minY), height(maxY)];
    return {
      minX: x + Math.min(a[0], b[0]), maxX: x + Math.max(a[0], b[0]),
      minY: Math.min(low, high), maxY: Math.max(low, high),
      minZ: z + Math.min(a[1], b[1]), maxZ: z + Math.max(a[1], b[1]),
    };
  };
  for (const solid of design.solids) scope.solid(place(solid));
  for (const [part, color] of design.parts) scope.detail(place(part), color);
  for (const [px, pz, minY, maxY, low, high, color] of design.rounds ?? []) {
    const [dx, dz] = at(px, pz);
    const upright = ceiling === undefined;
    scope.round({ x: x + dx, z: z + dz, minY: Math.min(height(minY), height(maxY)), maxY: Math.max(height(minY), height(maxY)), low: upright ? low : high, high: upright ? high : low }, color);
  }
  const { lid } = design;
  const cover: Mesh | null = lid ? scope.box("lid", place(lid.part), lid.color, { solid: false, moves: true }) : null;
  if (cover && lid?.handle) {
    const handle = scope.box("handle", place(lid.handle), METAL.dark, { solid: false, moves: true });
    handle.position.subtractInPlace(cover.position);
    handle.parent = cover;
  }
  const [sx, sy, sz] = design.spot;
  const [ox, oz] = at(sx, sz);
  return {
    label: design.label,
    spot: { x: x + ox, y: height(sy), z: z + oz },
    open() {
      if (!cover || !lid) return;
      const [dx, dz] = at(lid.to[0], lid.to[2]);
      cover.position.x += dx;
      cover.position.y += ceiling === undefined ? lid.to[1] : -lid.to[1];
      cover.position.z += dz;
    },
  };
}
