import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import { CreateCylinder } from "@babylonjs/core/Meshes/Builders/cylinderBuilder";
import { CONFIG } from "../config";
import type { Motions } from "../core/motions";
import type { Vec3 } from "../core/physics";
import type { Scope } from "../core/scope";
import { TextPanel } from "../core/text-panel";
import type { Mark, Picture } from "../puzzles/art";
import { PictureSheet } from "../puzzles/pictures";
import { shade } from "./shapes";

/** A place on a wall. `facing` is which way someone looks to see it: 0 is toward +z, and only quarter turns. */
export interface WallAt extends Vec3 {
  readonly facing: number;
}

const { height: MIDDLE } = CONFIG.fixtures;

/** Places on the four walls of a room, or on both sides of a wall across it. */
export const onLeft = (minX: number, z: number, y: number = MIDDLE): WallAt => ({ x: minX + 0.01, y, z, facing: -Math.PI / 2 });
export const onRight = (maxX: number, z: number, y: number = MIDDLE): WallAt => ({ x: maxX - 0.01, y, z, facing: Math.PI / 2 });
/** For someone looking away from the elevator. */
export const onFar = (x: number, z: number, y: number = MIDDLE): WallAt => ({ x, y, z: z - 0.01, facing: 0 });
/** For someone looking back toward the elevator. */
export const onNear = (x: number, z = 0, y: number = MIDDLE): WallAt => ({ x, y, z: z + 0.01, facing: Math.PI });

/** A point near a place on a wall: to its right, up, and out into the room. */
export function beside({ x, y, z, facing }: WallAt, right: number, up = 0, out = 0): WallAt {
  const [c, s] = [Math.round(Math.cos(facing)), Math.round(Math.sin(facing))];
  return { x: x + c * right - s * out, y: y + up, z: z - s * right - c * out, facing };
}

/** Left, right, bottom, top, back and front, around a place on a wall. */
export type Slab = readonly [number, number, number, number, number, number];

function boxAt(at: WallAt, [left, right, low, high, back, front]: Slab) {
  const [a, b] = [beside(at, left, low, back), beside(at, right, high, front)];
  return { minX: Math.min(a.x, b.x), maxX: Math.max(a.x, b.x), minY: a.y, maxY: b.y, minZ: Math.min(a.z, b.z), maxZ: Math.max(a.z, b.z) };
}

/** Part of something on a wall that never moves. */
export const fixed = (scope: Scope, at: WallAt, slab: Slab, color: string, glow = 0): void => scope.detail(boxAt(at, slab), color, glow);

/** Part of something on a wall that moves or goes away. */
export const loose = (scope: Scope, at: WallAt, slab: Slab, color: string, glow = 0, name = "fixture"): Mesh =>
  scope.box(name, boxAt(at, slab), color, { solid: false, glow, moves: true });

/** Makes one mesh carry others along. */
export function carry(mesh: Mesh, ...parts: Mesh[]): Mesh {
  for (const part of parts) {
    part.position.subtractInPlace(mesh.position);
    part.unfreezeWorldMatrix();
    part.parent = mesh;
  }
  return mesh;
}

/** Slides along the wall or up it, and leans. */
export function shift(motions: Motions, { facing }: WallAt, mesh: Mesh, right: number, up: number, lean = 0, out = 0): void {
  const [c, s] = [Math.round(Math.cos(facing)), Math.round(Math.sin(facing))];
  motions.move(mesh, [c * right - s * out, up, -s * right - c * out], [s * lean, 0, c * lean]);
}

/** Several parts that move as one, drawn in one go. */
export const cluster = (scope: Scope, at: WallAt, parts: readonly (readonly [slab: Slab, color: string, glow?: number])[], name = "fixture"): Mesh =>
  scope.cluster(name, at, () => parts.forEach(([slab, color, glow]) => fixed(scope, at, slab, color, glow)));

/** A note on the wall that isn't there until something is written on it. */
export function hiddenNote(scope: Scope, at: WallAt, width = 0.56, height = 0.56): { write(text: string): void } {
  return {
    write(text) {
      new TextPanel(scope, "note", { width, height, size: 0.45, background: "#fbf3dc", frame: "#d8cba6", at: beside(at, 0, 0, 0.004), facing: at.facing }).set(text, INK);
    },
  };
}

const WOOD = "#7a5638";
const BRASS = "#d9b05a";
const INK = "#3a2a1c";

/** Things that hang on walls and can be looked behind, under or into. Each has its own riddle. */
export type Kind = "clock" | "mirror" | "telephone" | "map" | "calendar" | "bell" | "vent" | "fish" | "barometer" | "coat";

export interface Fixture {
  readonly at: WallAt;
  readonly spot: Vec3;
  readonly label: string;
  /** Moves aside, and shows what is written behind it. */
  open(text: string): void;
}

const LABELS: Record<Kind, string> = {
  clock: "Look behind the clock", mirror: "Look behind the mirror", telephone: "Pick up the telephone", map: "Look behind the map", calendar: "Look behind the calendar",
  bell: "Pull the bell cord", vent: "Look in the air vent", fish: "Look behind the fish", barometer: "Look behind the barometer", coat: "Check the coat pockets",
};

/** Hangs one on a wall. All of it is made of boxes, except the pictures. */
export function hang(scope: Scope, motions: Motions, kind: Kind, at: WallAt): Fixture {
  const still = (slab: Slab, color: string, glow = 0): void => fixed(scope, at, slab, color, glow);
  const parts: [Slab, string, number?][] = [];
  const part = (slab: Slab, color: string, glow = 0): void => void parts.push([slab, color, glow]);
  /** A picture that goes along with the parts. */
  let face: Mesh | null = null;
  let aside: readonly [number, number, number] = [0.68, -0.06, 0.12];
  /** Where the note is, when it isn't right behind. */
  let written = at;
  switch (kind) {
    case "clock":
      part([-0.31, 0.31, -0.31, 0.31, 0.01, 0.07], WOOD);
      part([-0.12, 0.12, -0.52, -0.31, 0.01, 0.05], WOOD);
      part([-0.04, 0.04, -0.48, -0.36, 0.05, 0.06], BRASS, 0.2);
      face = new PictureSheet(scope, [{ picture: "clock" }], WOOD).flat(0, beside(at, 0, 0, 0.075), at.facing, 0.58);
      break;
    case "mirror":
      part([-0.32, 0.32, -0.44, 0.44, 0.01, 0.05], BRASS);
      part([-0.27, 0.27, -0.39, 0.39, 0.05, 0.055], "#b9d3d6", 0.25);
      part([-0.17, -0.09, -0.26, 0.3, 0.055, 0.058], "#e4f1f1", 0.25);
      part([-0.05, -0.01, -0.2, 0.24, 0.055, 0.058], "#e4f1f1", 0.25);
      break;
    case "telephone":
      still([-0.17, 0.17, -0.3, 0.26, 0.01, 0.13], "#2f2a28");
      still([-0.09, 0.09, 0.02, 0.18, 0.13, 0.15], BRASS, 0.15);
      still([-0.04, 0.04, -0.2, -0.1, 0.13, 0.2], "#4a4340");
      part([-0.28, -0.2, -0.16, 0.22, 0.05, 0.13], "#2f2a28");
      part([-0.3, -0.18, 0.14, 0.24, 0.04, 0.15], "#4a4340");
      part([-0.3, -0.18, -0.18, -0.08, 0.04, 0.15], "#4a4340");
      aside = [-0.12, -0.12, 0];
      written = beside(at, 0, -0.62);
      break;
    case "map":
      part([-0.42, 0.42, -0.3, 0.3, 0.01, 0.025], "#d8c9a0");
      for (const y of [-0.35, 0.3]) part([-0.46, 0.46, y, y + 0.05, 0.005, 0.05], WOOD);
      part([-0.36, -0.12, -0.12, 0.2, 0.025, 0.028], "#7fa36a");
      part([0.02, 0.3, -0.02, 0.24, 0.025, 0.028], "#c08f55");
      part([-0.08, 0.2, -0.26, -0.1, 0.025, 0.028], "#6f9a94");
      part([-0.3, 0.34, -0.035, -0.02, 0.025, 0.03], "#4f7fa0");
      aside = [0, 0.66, 0];
      break;
    case "calendar":
      part([-0.24, 0.24, -0.3, 0.3, 0.01, 0.03], "#f7efd8");
      part([-0.24, 0.24, 0.16, 0.3, 0.03, 0.035], "#b0413a");
      for (let i = 0; i < 12; i++) part([-0.19 + (i % 4) * 0.1, -0.12 + (i % 4) * 0.1, -0.22 + Math.floor(i / 4) * 0.12, -0.15 + Math.floor(i / 4) * 0.12, 0.03, 0.034], "#b7a98a");
      break;
    case "bell":
      still([-0.2, 0.2, 0.3, 0.36, 0.01, 0.16], WOOD);
      part([-0.12, 0.12, 0.06, 0.26, 0.03, 0.2], BRASS, 0.2);
      part([-0.16, 0.16, 0.02, 0.07, 0.01, 0.23], BRASS, 0.2);
      part([-0.015, 0.015, -0.42, 0.02, 0.1, 0.13], "#b0413a");
      part([-0.04, 0.04, -0.5, -0.42, 0.08, 0.15], "#b0413a");
      aside = [0, -0.05, 0.12];
      written = beside(at, 0.56);
      break;
    case "vent":
      still([-0.36, 0.36, -0.28, 0.28, 0.002, 0.006], "#241f1c");
      for (const y of [-0.28, 0.22]) part([-0.36, 0.36, y, y + 0.06, 0.02, 0.04], "#a9b4b2");
      for (const x of [-0.36, 0.3]) part([x, x + 0.06, -0.22, 0.22, 0.02, 0.04], "#a9b4b2");
      for (let i = 0; i < 5; i++) part([-0.3, 0.3, -0.19 + i * 0.09, -0.14 + i * 0.09, 0.02, 0.03], "#7f8c8c");
      aside = [0, -0.62, 0];
      written = beside(at, 0, 0, 0.008);
      break;
    case "fish":
      part([-0.42, 0.42, -0.26, 0.26, 0.01, 0.05], WOOD);
      face = new PictureSheet(scope, [{ picture: "fish" }], "", null).flat(0, beside(at, 0, 0, 0.07), at.facing, 0.62);
      aside = [0.1, -0.72, 0.3];
      break;
    case "barometer":
      part([-0.1, 0.1, -0.42, 0.42, 0.01, 0.05], WOOD);
      part([-0.21, 0.21, -0.3, 0.1, 0.01, 0.06], WOOD);
      part([-0.16, 0.16, -0.25, 0.05, 0.06, 0.065], "#f7efd8", 0.15);
      part([-0.01, 0.01, -0.11, 0.02, 0.065, 0.075], "#b0413a");
      part([-0.02, 0.02, 0.14, 0.36, 0.05, 0.06], "#b0413a");
      break;
    case "coat":
      still([-0.3, 0.3, 0.4, 0.46, 0.01, 0.05], WOOD);
      part([-0.2, 0.2, -0.5, 0.34, 0.03, 0.15], "#3f5f86");
      for (const x of [-0.28, 0.2]) part([x, x + 0.08, -0.3, 0.3, 0.04, 0.13], "#4d709a");
      part([-0.015, 0.015, -0.45, 0.25, 0.15, 0.155], "#e8c25a");
      aside = [0.62, 0, 0];
      break;
  }
  const moving = cluster(scope, at, parts);
  if (face) carry(moving, face);
  const note = hiddenNote(scope, written);
  return {
    at, spot: beside(at, 0, kind === "bell" ? -0.2 : 0, 0.1), label: LABELS[kind],
    open(text) {
      shift(motions, at, moving, ...aside);
      note.write(text);
    },
  };
}

/** Several framed pictures of the same size, drawn from one sheet. */
export function hangPictures(scope: Scope, motions: Motions, marks: readonly Mark[], places: readonly WallAt[], frame: string, each: (i: number) => { size?: number; over?: boolean; mirrored?: boolean; name?: string }): Fixture[] {
  const sheet = new PictureSheet(scope, marks, shade(frame, -0.3));
  return marks.map((_, i) => hangPicture(scope, motions, sheet, i, places[i]!, { frame, ...each(i) }));
}

/** A framed picture that swings aside. */
function hangPicture(scope: Scope, motions: Motions, sheet: PictureSheet, i: number, at: WallAt, options: { frame?: string; size?: number; /** Hangs the wrong way up. */ over?: boolean; /** Left and right swapped. */ mirrored?: boolean; name?: string } = {}): Fixture {
  const { frame = BRASS, size = CONFIG.fixtures.picture, over = false } = options;
  const half = size / 2;
  const moving = loose(scope, at, [-half - 0.05, half + 0.05, -half - 0.05, half + 0.05, 0.01, 0.045], frame);
  const face = sheet.flat(i, beside(at, 0, 0, 0.05), at.facing, size, options.mirrored);
  if (over) face.rotation.z = Math.PI;
  carry(moving, face);
  const note = hiddenNote(scope, at, size, size);
  return {
    at, spot: beside(at, 0, 0, 0.08), label: options.name ? `Look behind ${options.name}` : "Look behind the picture",
    open(text) {
      shift(motions, at, moving, 0.08, -size - 0.1, 0.12, 0.06);
      note.write(text);
    },
  };
}

export interface Lamp {
  readonly spot: Vec3;
  /** Switches it on or off. */
  light(on: boolean): void;
  readonly lit: boolean;
  /** Lifts the shade off whatever is under it. */
  open(): void;
}

/** Something small that was hidden. Once it is found it comes up to whoever found it, and is theirs. */
export function treasure(scope: Scope, motions: Motions, picture: Picture, at: Vec3, up: 1 | -1 = 1): { find(): void } {
  const { size, rise, seconds } = CONFIG.fixtures.found;
  const thing = new PictureSheet(scope, [{ picture }], "", null).cube(0, at, size);
  thing.unfreezeWorldMatrix();
  thing.setEnabled(false);
  return {
    find() {
      thing.setEnabled(true);
      motions.move(thing, [0, up * rise, 0], [0, Math.PI, 0], seconds, () => thing.setEnabled(false));
    },
  };
}

function shades(scope: Scope, at: Vec3, high: number, low: number, tall: number, up: 1 | -1): { on: Mesh; off: Mesh } {
  const make = (color: string, glow: number): Mesh => {
    const mesh = scope.own(CreateCylinder("shade", { diameterTop: up > 0 ? high : low, diameterBottom: up > 0 ? low : high, height: tall, tessellation: 14 }, scope.scene), color, glow);
    mesh.position.set(at.x, at.y, at.z);
    return mesh;
  };
  return { on: make("#e8b45c", 0.6), off: make("#8a7c62", 0) };
}

function switchable({ on, off }: { on: Mesh; off: Mesh }, motions: Motions, spot: Vec3, under: Picture | null, scope: Scope, lift: readonly [number, number, number], start: boolean): Lamp {
  let lit = start;
  const thing = under && treasure(scope, motions, under, spot, lift[1] < 0 ? -1 : 1);
  const show = (): void => {
    on.setEnabled(lit);
    off.setEnabled(!lit);
  };
  show();
  return {
    spot,
    get lit() {
      return lit;
    },
    light(now) {
      lit = now;
      show();
    },
    open() {
      thing?.find();
      for (const mesh of [on, off]) motions.move(mesh, lift, [0, 0, 0.25]);
    },
  };
}

/** A lamp that stands on the floor, or on the ceiling if it is given one. */
export function standLamp(scope: Scope, motions: Motions, { x, z, ceiling }: { x: number; z: number; ceiling?: number }, options: { under?: Picture; lit?: boolean } = {}): Lamp {
  const up = ceiling === undefined ? 1 : -1;
  const y = (high: number): number => (ceiling === undefined ? high : ceiling - high);
  const post = (low: number, high: number, wide: number, color: string): void =>
    scope.round({ x, z, minY: Math.min(y(low), y(high)), maxY: Math.max(y(low), y(high)), low: wide, high: wide }, color);
  post(0, 0.05, 0.2, "#4a3324");
  post(0.05, 1.3, 0.025, BRASS);
  const foot = CONFIG.fixtures.lampFoot;
  scope.solid({ minX: x - foot, maxX: x + foot, minY: Math.min(y(0), y(1.25)), maxY: Math.max(y(0), y(1.25)), minZ: z - foot, maxZ: z + foot });
  const at = { x, y: y(1.5), z };
  return switchable(shades(scope, at, 0.34, 0.56, 0.38, up), motions, at, options.under ?? null, scope, [0, up * 0.42, 0], options.lit ?? true);
}

/** A lamp on a wall. */
export function wallLamp(scope: Scope, motions: Motions, at: WallAt, options: { under?: Picture; lit?: boolean } = {}): Lamp {
  fixed(scope, at, [-0.07, 0.07, -0.16, 0.12, 0, 0.03], "#8a5a2e");
  fixed(scope, at, [-0.02, 0.02, -0.12, -0.08, 0.03, 0.2], BRASS);
  const middle = beside(at, 0, 0.04, 0.2);
  return switchable(shades(scope, middle, 0.2, 0.34, 0.3, 1), motions, middle, options.under ?? null, scope, [0, 0.36, 0], options.lit ?? true);
}
