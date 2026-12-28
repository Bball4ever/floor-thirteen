import { CreateCylinder } from "@babylonjs/core/Meshes/Builders/cylinderBuilder";
import { CONFIG } from "../config";
import type { Scope } from "../core/scope";
import { TextPanel } from "../core/text-panel";
import { buildShell, ELEVATOR_FRONT } from "./kit";
import { furnish } from "./furniture";
import { BELL, BOOK, LobbyPuzzles, PLANTS } from "./lobby-puzzles";
import { buildWayBack, Staff } from "./night-shift";
import { Portraits } from "./portraits";
import { shade, shape } from "./shapes";
import type { FloorContext, FloorDef, FloorInstance } from "./types";

const HEIGHT = 4;
const DOOR = 1.4;

const DAY = {
  sky: "#a9d8f0", skyTop: "#bfe6fa", grass: "#cfe0b0", marble: "#f1e6cf", carpet: "#b0413a", ceiling: "#fff6e0", wall: "#f3e3c0",
  wood: "#8a5a3c", glass: "#dff4ff", leaves: "#4f9a4a", path: "#e6d9b8", sun: "#ffe27a",
  /** How much things shine by themselves. */
  glow: 1,
  cloud: "#ffffff",
  /** Across, up, and half as wide as it is. */
  clouds: [[-3.6, 5.4, 1.5], [-0.6, 7, 1], [5.6, 4.6, 0.9]],
  signs: ["Thank you for staying.\nMost guests do.", "Please return\nall 15 keycards."],
};
const NIGHT: typeof DAY = {
  sky: "#0f1830", skyTop: "#0b1224", grass: "#1c2a24", marble: "#4a4658", carpet: "#6b2329", ceiling: "#2c2940", wall: "#45405a",
  wood: "#3f2a1e", glass: "#5a6f9a", leaves: "#1f3d27", path: "#4b4a5c", sun: "#e6ecff",
  glow: 0.2,
  cloud: "#1d2946",
  clouds: [[-3.6, 5.4, 1.5], [5.6, 4.6, 0.9]],
  signs: ["Welcome back.\nEveryone came to see you.", "Staff entrance\nstraight ahead."],
};
/** One on the left wall, one on the front of the desk. */
const SIGNS = [
  { x: -6.88, y: 1.9, z: 6, facing: -Math.PI / 2 },
  { x: 4.5, y: 0.65, z: 6.98, facing: 0 },
];

/** Glass front, open doors, and what is outside them. */
function buildLobby(scope: Scope, look: typeof DAY): FloorInstance["bounds"] {
  const { exit } = CONFIG.lobby;
  const { glow } = look;
  const bounds = { minX: -7, maxX: 7, maxZ: exit + 12 };
  // The far wall stands well past the front, so the street outside is real space.
  buildShell(scope, { ...bounds, maxZ: bounds.maxZ }, 9, { floor: look.grass, wall: look.sky, ceiling: look.skyTop, accent: "#e8b04a", ground: "tiles", indoors: false });
  const slab = (name: string, minX: number, maxX: number, minY: number, maxY: number, minZ: number, maxZ: number, color: string, options = {}) =>
    scope.box(name, { minX, maxX, minY, maxY, minZ, maxZ }, color, options);
  const bright = { glow: 0.35 * glow };
  slab("marble", -7, 7, 0, 0.01, 0, exit, look.marble, { solid: false, glow: 0.08 * glow, paint: { pattern: "tiles", accent: "#c99a3f" } });
  slab("runner", -1.1, 1.1, 0.01, 0.02, 0.2, exit, look.carpet, { solid: false, paint: { pattern: "carpet", accent: "#e8b04a" } });
  slab("lobby-ceiling", -7, 7, HEIGHT, HEIGHT + 0.2, 0, exit, look.ceiling, { glow: 0.15 * glow, paint: { pattern: "ceiling", accent: "#e8b04a" } });
  for (const side of [-1, 1]) {
    slab("side", side * 7 - 0.1, side * 7 + 0.1, 0, HEIGHT, 0, exit, look.wall, { glow: 0.1 * glow, paint: { pattern: "wallpaper", accent: look.wood, height: HEIGHT } });
    // The front is mostly window. The doors in the middle stand open.
    const [near, far] = [DOOR, 7].map((x) => x * side).sort((a, b) => a - b) as [number, number];
    slab("sill", near, far, 0, 0.5, exit - 0.1, exit + 0.1, look.wood);
    const glass = slab("window", near, far, 0.5, 3.2, exit - 0.03, exit + 0.03, look.glass, { glow: 0.5 * glow });
    const pane = scope.material(look.glass, 0.5 * glow);
    pane.alpha = 0.25;
    glass.material = pane;
    slab("open-door", side * DOOR - 0.05, side * DOOR + 0.05, 0, 2.6, exit, exit + 1.2, "#c99a3f");
    slab("hedge", side * 4.5 - 2.4, side * 4.5 + 2.4, 0, 0.8, exit + 2, exit + 2.8, look.leaves, bright);
    const [inner, outer] = [ELEVATOR_FRONT.halfWidth, 7].map((x) => x * side).sort((a, b) => a - b) as [number, number];
    slab("back", inner, outer, 0, HEIGHT, 0, 0.02, look.wall, { solid: false, glow: 0.1 * glow, paint: { pattern: "wallpaper", accent: look.wood, height: HEIGHT } });
    // Lamps down both sides of the carpet, and trees along the street.
    for (const z of [3, 6, 9]) {
      const [x, brass] = [side * 2.6, "#c99a3f"];
      scope.detail({ minX: x - 0.015, maxX: x + 0.015, minY: 3.35, maxY: HEIGHT, minZ: z - 0.015, maxZ: z + 0.015 }, brass);
      scope.round({ x, z, minY: 3.05, maxY: 3.35, low: 0.32, high: 0.12 }, brass);
      scope.round({ x, z, minY: 2.97, maxY: 3.05, low: 0.12, high: 0.2 }, "#fff0c0", 1);
    }
    for (const [x, z, size] of [[2.9, exit + 5.6, 1], [5.4, exit + 4.6, 1.25]] as const) {
      scope.round({ x: side * x, z, minY: 0, maxY: 1.3 * size, low: 0.14, high: 0.1 }, shade(look.wood, -0.2));
      scope.round({ x: side * x, z, minY: 1.1 * size, maxY: 2.4 * size, low: 0.95 * size, high: 0.45 * size }, look.leaves, 0.1 * glow);
      scope.round({ x: side * x, z, minY: 2.1 * size, maxY: 3.2 * size, low: 0.7 * size, high: 0.05 }, shade(look.leaves, 0.18), 0.1 * glow);
    }
  }
  for (const plant of PLANTS) furnish(scope, { piece: "plant", ...plant });
  slab("back", -ELEVATOR_FRONT.halfWidth, ELEVATOR_FRONT.halfWidth, ELEVATOR_FRONT.height, HEIGHT, 0, 0.02, look.wall, { solid: false, glow: 0.1 * glow });
  slab("header", -7, 7, 3.2, HEIGHT, exit - 0.1, exit + 0.1, look.wood);
  slab("path", -1.4, 1.4, 0, 0.02, exit, bounds.maxZ, look.path, { solid: false, glow: 0.3 * glow });
  shape(scope, "counter", { minX: 3, maxX: 6, minY: 0, maxY: 1.18, minZ: 7, maxZ: 8 }, look.wood);
  // A bell nobody answers, and the guest book.
  scope.round({ ...BELL, minY: 1.18, maxY: 1.22, low: 0.11, high: 0.11 }, "#3a2a1c");
  scope.round({ ...BELL, minY: 1.22, maxY: 1.31, low: 0.1, high: 0.03 }, "#e8b04a", 0.2);
  scope.detail({ minX: BOOK.x - 0.35, maxX: BOOK.x + 0.35, minY: 1.18, maxY: 1.21, minZ: BOOK.z - 0.22, maxZ: BOOK.z + 0.23 }, look.carpet);
  scope.detail({ minX: BOOK.x - 0.32, maxX: BOOK.x + 0.32, minY: 1.21, maxY: 1.225, minZ: BOOK.z - 0.19, maxZ: BOOK.z + 0.2 }, "#fff6e0");
  const sun = scope.own(CreateCylinder("sun", { diameter: 3, height: 0.05, tessellation: 40 }, scope.scene), look.sun, 1);
  sun.rotation.x = Math.PI / 2;
  sun.position.set(2.5, 6, bounds.maxZ - 0.05);
  for (const [x, y, wide] of look.clouds) {
    for (const [dx, dy, half] of [[0, 0, 1], [-0.45, 0.22, 0.5], [0.35, 0.3, 0.45]] as const) {
      scope.detail({ minX: x + (dx - half) * wide, maxX: x + (dx + half) * wide, minY: y + dy * wide * 0.8, maxY: y + (dy + 0.3) * wide * 0.8, minZ: bounds.maxZ - 0.12 - half * 0.04, maxZ: bounds.maxZ - 0.02 }, look.cloud, 0.5 * glow, "s");
    }
  }
  look.signs.forEach((text, i) => {
    const { facing, ...at } = SIGNS[i]!;
    new TextPanel(scope, `lobby-sign-${i}`, { width: 1.9, height: 0.8, size: 0.2, background: "#fff6e0", at, facing }).set(text, "#3a2a1c");
  });
  return bounds;
}

/** The last puzzles of a run. They have no clock, and walking past them is fine. */
function hangPortraits(ctx: FloorContext, farewell: NonNullable<FloorDef["farewell"]>, lobby: FloorInstance): FloorInstance {
  const portraits = new Portraits(ctx, ctx.mystery);
  const puzzles = new LobbyPuzzles(ctx);
  const instance = {
    ...lobby,
    portraits,
    puzzles,
    update(dt: number) {
      lobby.update(dt);
      puzzles.update(dt);
    },
    get gifts() {
      return [...(portraits.firstTry ? (["door-stop"] as const) : []), ...puzzles.gifts];
    },
    get usables() {
      return [...portraits.left, ...puzzles.usables];
    },
    get notebook() {
      return puzzles.notebook ?? portraits.notebook;
    },
    get farewell() {
      return portraits.found ? { ...farewell, text: `${farewell.text} The manager waves.` } : farewell;
    },
  };
  return instance;
}

/** The way out. Not a floor: nothing here is broken, and it is never part of the shuffle. */
export const LOBBY: FloorDef = {
  id: "lobby",
  number: 0,
  name: "Lobby",
  riddle: "",
  accent: "#e8b04a",
  allows: [],
  peaceful: true,
  farewell: { title: "You checked out", text: "Behind you, the elevator dings. It would like you back." },
  build(ctx) {
    return hangPortraits(ctx, LOBBY.farewell!, { bounds: buildLobby(ctx.scope, DAY), height: HEIGHT, cardSpots: [], update() {} });
  },
};

/** The same way out for anyone who has already left once. It isn't one anymore. */
export const NIGHT_LOBBY: FloorDef = {
  ...LOBBY,
  id: "night-lobby",
  farewell: { title: "You got the job", text: "Nobody checks out twice. Your shift starts now." },
  build(ctx) {
    const { exit } = CONFIG.lobby;
    const bounds = buildLobby(ctx.scope, NIGHT);
    const lift = exit + CONFIG.nightShift.walk;
    buildWayBack(ctx.scope, lift, { halfWidth: bounds.maxX, hedge: NIGHT.leaves });
    const staff = new Staff(ctx);
    return hangPortraits(ctx, NIGHT_LOBBY.farewell!, { bounds, height: HEIGHT, cardSpots: [], exit: lift + CONFIG.nightShift.stepIn, update: () => staff.update(), staff } as FloorInstance);
  },
};
