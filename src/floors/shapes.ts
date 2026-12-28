import type { Box } from "../core/physics";
import { makeRng, type Rng } from "../core/rng";
import type { Scope } from "../core/scope";

/** Lighter above 0, darker below. */
export function shade(color: string, amount: number): string {
  const part = (at: number): string => {
    const value = Number.parseInt(color.slice(at, at + 2), 16);
    return Math.round(amount > 0 ? value + (255 - value) * amount : value * (1 + amount)).toString(16).padStart(2, "0");
  };
  return `#${part(1)}${part(3)}${part(5)}`;
}

/** What can fill a shelf. Only for looks, so it is the same on every visit. */
const BOOKS = ["#8a3b32", "#3f5d4a", "#b98a3e", "#4b5f86", "#6d4a6b", "#a8623c", "#c9b88a", "#35525c"];
const GOODS = ["#c9705a", "#5f9a94", "#d9b05a", "#7a8fb0", "#e6dcc4", "#8aa06a", "#b0708a", "#6b5a78"];
const FILES = ["#7f8c8c", "#a8937a", "#5f6f78", "#c2b48f", "#8a5a4a", "#6f7f5f"];

export type Shape =
  /** A thin pillar with a wide top, for one keycard. */
  | "stand"
  | "table"
  | "crate"
  /** Drawers on both sides. The front faces the elevator. */
  | "desk"
  | "counter"
  | "partition"
  /** Open on both long sides, and full of things. */
  | "goods"
  | "books"
  | "files";

/** A solid block that looks like a piece of furniture. It takes up exactly the space of `box`. */
export function shape(scope: Scope, kind: Shape, box: Box, color: string): void {
  scope.solid(box);
  const { minX, maxX, minY, maxY, minZ, maxZ } = box;
  const [wide, deep, tall] = [maxX - minX, maxZ - minZ, maxY - minY];
  const [light, dark] = [shade(color, 0.22), shade(color, -0.3)];
  /** Measured in from the edges of the box, and up from its bottom. */
  const part = (left: number, right: number, low: number, high: number, near: number, far: number, tint: string): void =>
    scope.detail({ minX: minX + left, maxX: maxX - right, minY: minY + low, maxY: minY + high, minZ: minZ + near, maxZ: maxZ - far }, tint);
  switch (kind) {
    case "stand": {
      const inset = Math.min(wide, deep) * 0.24;
      part(0.02, 0.02, 0, 0.07, 0.02, 0.02, dark);
      part(0.07, 0.07, 0.07, 0.13, 0.07, 0.07, color);
      part(inset, inset, 0.13, tall - 0.15, inset, inset, color);
      part(0.07, 0.07, tall - 0.15, tall - 0.07, 0.07, 0.07, dark);
      part(-0.01, -0.01, tall - 0.07, tall, -0.01, -0.01, light);
      return;
    }
    case "table": {
      part(-0.02, -0.02, tall - 0.06, tall, -0.02, -0.02, light);
      part(0.06, 0.06, tall - 0.17, tall - 0.06, 0.06, 0.06, color);
      for (const left of [0.03, wide - 0.11]) for (const near of [0.03, deep - 0.11]) part(left, wide - left - 0.08, 0, tall - 0.06, near, deep - near - 0.08, dark);
      part(0.07, 0.07, 0.16, 0.2, 0.07, 0.07, color);
      return;
    }
    case "crate": {
      part(0.03, 0.03, 0, tall - 0.02, 0.03, 0.03, shade(color, -0.12));
      const slats = Math.max(3, Math.round(tall / 0.24));
      for (let i = 0; i < slats; i++) part(0.01, 0.01, (i * tall) / slats + 0.03, ((i + 1) * tall) / slats - 0.03, 0.01, 0.01, i % 2 ? color : light);
      for (const left of [0, wide - 0.09]) for (const near of [0, deep - 0.09]) part(left, wide - left - 0.09, 0, tall, near, deep - near - 0.09, dark);
      return;
    }
    case "desk": {
      part(-0.03, -0.03, tall - 0.06, tall, -0.03, -0.03, light);
      const drawers = Math.min(0.5, wide * 0.3);
      for (const left of [0.03, wide - 0.03 - drawers]) {
        const right = wide - left - drawers;
        part(left, right, 0.05, tall - 0.06, 0.04, 0.02, color);
        part(left + 0.03, right + 0.03, 0, 0.05, 0.08, 0.05, dark);
        for (let i = 0; i < 3; i++) {
          const low = 0.09 + (i * (tall - 0.18)) / 3;
          part(left + 0.04, right + 0.04, low, low + (tall - 0.18) / 3 - 0.03, 0.02, deep - 0.05, shade(color, 0.1));
          part(left + drawers / 2 - 0.06, right + drawers / 2 - 0.06, low + 0.09, low + 0.12, -0.005, deep - 0.02, "#d9b05a");
        }
      }
      part(0.1, 0.1, 0.25, tall - 0.06, deep - 0.08, 0.04, dark);
      return;
    }
    case "counter": {
      part(0.08, 0.08, 0, 0.1, 0.08, 0.08, dark);
      part(0.03, 0.03, 0.1, tall - 0.07, 0.03, 0.03, color);
      part(-0.03, -0.03, tall - 0.07, tall, -0.03, -0.03, light);
      const along = wide > deep;
      const panels = Math.max(1, Math.round((along ? wide : deep) / 0.9));
      for (let i = 0; i < panels; i++) {
        const size = ((along ? wide : deep) - 0.1) / panels;
        const from = 0.05 + i * size + 0.07;
        const to = (along ? wide : deep) - from - size + 0.14;
        if (along) part(from, to, 0.2, tall - 0.18, 0.01, 0.01, shade(color, 0.12));
        else part(0.01, 0.01, 0.2, tall - 0.18, from, to, shade(color, 0.12));
      }
      return;
    }
    case "partition": {
      const thin = Math.min(wide, deep) * 0.25;
      const [inX, inZ] = wide > deep ? [0.05, thin] : [thin, 0.05];
      part(inX, inX, 0.1, tall - 0.05, inZ, inZ, color);
      part(0, 0, tall - 0.06, tall, 0, 0, "#d8cfb8");
      part(0, 0, 0.04, 0.12, 0, 0, "#d8cfb8");
      const ends = wide > deep ? [[0, wide - 0.06, 0, 0], [wide - 0.06, 0, 0, 0]] : [[0, 0, 0, deep - 0.06], [0, 0, deep - 0.06, 0]];
      for (const [left, right, near, far] of ends) part(left!, right!, 0, tall, near!, far!, "#d8cfb8");
      return;
    }
    default:
      fill(scope, box, color, kind);
  }
}

/** Lamps on both sides of a wall, well above everyone's head. */
export function sconces(scope: Scope, { minX, maxX, minZ, maxZ }: Box, apart: number): void {
  const alongX = maxX - minX > maxZ - minZ;
  const [from, to, near, far] = alongX ? [minX, maxX, minZ, maxZ] : [minZ, maxZ, minX, maxX];
  const count = Math.max(1, Math.round((to - from) / apart));
  for (let i = 0; i < count; i++) {
    const at = from + ((i + 0.5) * (to - from)) / count;
    for (const [v0, v1] of [[near - 0.14, near], [far, far + 0.14]] as const) {
      const put = (half: number, minY: number, maxY: number, thin: number, color: string, glow = 0): void => {
        const [a, b] = v0 < near ? [v1 - thin, v1] : [v0, v0 + thin];
        scope.detail(alongX ? { minX: at - half, maxX: at + half, minY, maxY, minZ: a, maxZ: b } : { minX: a, maxX: b, minY, maxY, minZ: at - half, maxZ: at + half }, color, glow);
      };
      put(0.07, 1.78, 1.98, 0.03, "#8a5a2e");
      put(0.02, 1.84, 1.88, 0.1, "#8a5a2e");
      put(0.09, 1.88, 2.12, 0.14, "#ffe2a0", 0.85);
    }
  }
}

/** Shelves with something on them, seen from both long sides. */
function fill(scope: Scope, { minX, maxX, minY, maxY, minZ, maxZ }: Box, color: string, kind: "goods" | "books" | "files"): void {
  const alongX = maxX - minX > maxZ - minZ;
  const [from, to, near, far] = alongX ? [minX, maxX, minZ, maxZ] : [minZ, maxZ, minX, maxX];
  /** `u` runs along the shelf and `v` across it. */
  const put = (u0: number, u1: number, y0: number, y1: number, v0: number, v1: number, tint: string, faces?: string): void =>
    scope.detail(alongX ? { minX: u0, maxX: u1, minY: y0, maxY: y1, minZ: v0, maxZ: v1 } : { minX: v0, maxX: v1, minY: y0, maxY: y1, minZ: u0, maxZ: u1 }, tint, 0, faces);
  const [dark, light] = [shade(color, -0.35), shade(color, 0.18)];
  const middle = (near + far) / 2;
  const tall = maxY - minY;
  put(from, to, minY, maxY, middle - 0.02, middle + 0.02, dark);
  put(from - 0.01, to + 0.01, maxY - 0.06, maxY, near - 0.02, far + 0.02, light);
  put(from, to, minY, minY + 0.1, near, far, dark);
  const bays = Math.max(1, Math.round((to - from) / 1.25));
  const bay = (to - from) / bays;
  for (let i = 0; i <= bays; i++) {
    const at = Math.min(to - 0.05, Math.max(from, from + i * bay - 0.025));
    put(at, at + 0.05, minY, maxY - 0.06, near, far, color);
  }
  const levels = Math.max(2, Math.round(tall / 0.58));
  const gap = (tall - 0.16) / levels;
  const rng = makeRng(`shelf/${from}/${near}`);
  for (let level = 0; level < levels; level++) {
    const base = minY + 0.1 + level * gap;
    if (level) put(from, to, base - 0.03, base, near + 0.01, far - 0.01, light);
    for (let i = 0; i < bays; i++) {
      for (const side of [-1, 1] as const) {
        /** Things stand between the board in the middle and this edge. */
        const place = (u0: number, u1: number, high: number, back: number, tint: string, low = 0): void => {
          const edge = side < 0 ? near + back : far - back;
          put(u0, u1, base + low, base + high, Math.min(edge, middle), Math.max(edge, middle), tint, (alongX ? "ew" : "ns") + "u" + (alongX ? (side < 0 ? "s" : "n") : side < 0 ? "w" : "e"));
        };
        stock(kind, rng, from + i * bay + 0.04, from + (i + 1) * bay - 0.04, gap - 0.05, place);
      }
    }
  }
}

/** Fills one shelf from left to right. */
function stock(kind: "goods" | "books" | "files", rng: Rng, from: number, to: number, room: number, place: (u0: number, u1: number, high: number, back: number, tint: string, low?: number) => void): void {
  const colors = { goods: GOODS, books: BOOKS, files: FILES }[kind];
  const some = (least: number, most: number): number => least + rng() * (most - least);
  for (let at = from + 0.02; ; ) {
    const width = kind === "books" ? some(0.07, 0.15) : kind === "files" ? some(0.18, 0.4) : some(0.2, 0.42);
    if (at + width > to) return;
    // A gap here and there, where somebody took something.
    if (rng() > (kind === "books" ? 0.08 : 0.2)) {
      const color = (): string => colors[Math.floor(rng() * colors.length)]!;
      const high = room * some(kind === "goods" ? 0.35 : 0.68, 0.95);
      const back = some(0.02, 0.09);
      const tint = color();
      // Goods are boxes with lids, or folded things in piles.
      const lid = kind === "goods" && rng() < 0.5;
      const under = kind !== "goods" ? high : high * (lid ? 0.72 : 0.5);
      place(at, at + width - 0.008, under, back, tint);
      if (under < high) place(at + (lid ? -0.01 : 0.02), at + width - (lid ? -0.002 : 0.03), high, back + (lid ? -0.012 : 0.02), lid ? shade(tint, 0.35) : color(), under);
    }
    at += width + (kind === "books" ? 0 : 0.03);
  }
}
