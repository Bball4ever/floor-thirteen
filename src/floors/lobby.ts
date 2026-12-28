import { CreateCylinder } from "@babylonjs/core/Meshes/Builders/cylinderBuilder";
import { CONFIG } from "../config";
import type { Scope } from "../core/scope";
import { TextPanel } from "../core/text-panel";
import { buildShell } from "./kit";
import { buildWayBack, Staff } from "./night-shift";
import { Portraits } from "./portraits";
import type { FloorContext, FloorDef, FloorInstance } from "./types";

const HEIGHT = 4;
const DOOR = 1.4;

const DAY = {
  sky: "#a9d8f0", skyTop: "#bfe6fa", grass: "#cfe0b0", marble: "#f1e6cf", carpet: "#b0413a", ceiling: "#fff6e0", wall: "#f3e3c0",
  wood: "#8a5a3c", glass: "#dff4ff", leaves: "#4f9a4a", path: "#e6d9b8", sun: "#ffe27a",
  /** How much things shine by themselves. */
  glow: 1,
  signs: ["Thank you for staying.\nMost guests do.", "Please return\nall 15 keycards."],
};
const NIGHT: typeof DAY = {
  sky: "#0f1830", skyTop: "#0b1224", grass: "#1c2a24", marble: "#4a4658", carpet: "#6b2329", ceiling: "#2c2940", wall: "#45405a",
  wood: "#3f2a1e", glass: "#5a6f9a", leaves: "#1f3d27", path: "#4b4a5c", sun: "#e6ecff",
  glow: 0.2,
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
  slab("marble", -7, 7, 0, 0.01, 0, exit, look.marble, { solid: false, glow: 0.25 * glow });
  slab("runner", -1.1, 1.1, 0.01, 0.02, 0.2, exit, look.carpet, { solid: false });
  slab("lobby-ceiling", -7, 7, HEIGHT, HEIGHT + 0.2, 0, exit, look.ceiling, bright);
  for (const side of [-1, 1]) {
    slab("side", side * 7 - 0.1, side * 7 + 0.1, 0, HEIGHT, 0, exit, look.wall, bright);
    // The front is mostly window. The doors in the middle stand open.
    const [near, far] = [DOOR, 7].map((x) => x * side).sort((a, b) => a - b) as [number, number];
    slab("sill", near, far, 0, 0.5, exit - 0.1, exit + 0.1, look.wood);
    const glass = slab("window", near, far, 0.5, 3.2, exit - 0.03, exit + 0.03, look.glass, { glow: 0.5 * glow });
    const pane = scope.material(look.glass, 0.5 * glow);
    pane.alpha = 0.25;
    glass.material = pane;
    slab("open-door", side * DOOR - 0.05, side * DOOR + 0.05, 0, 2.6, exit, exit + 1.2, "#c99a3f");
    slab("hedge", side * 4.5 - 2.4, side * 4.5 + 2.4, 0, 0.8, exit + 2, exit + 2.8, look.leaves, bright);
    const pot = scope.own(CreateCylinder("pot", { diameterTop: 0.8, diameterBottom: 0.55, height: 0.7 }, scope.scene), "#b8573a");
    pot.position.set(side * 5.8, 0.35, 2);
    const bush = scope.own(CreateCylinder("bush", { diameterTop: 0.1, diameterBottom: 1.1, height: 1.7 }, scope.scene), look.leaves, 0.2 * glow);
    bush.position.set(side * 5.8, 1.5, 2);
    scope.solid({ minX: side * 5.8 - 0.4, maxX: side * 5.8 + 0.4, minY: 0, maxY: 2.3, minZ: 1.6, maxZ: 2.4 });
  }
  slab("header", -7, 7, 3.2, HEIGHT, exit - 0.1, exit + 0.1, look.wood);
  slab("path", -1.4, 1.4, 0, 0.02, exit, bounds.maxZ, look.path, { solid: false, glow: 0.3 * glow });
  slab("desk", 3, 6, 0, 1.1, 7, 8, look.wood);
  slab("desk-top", 2.9, 6.1, 1.1, 1.18, 6.9, 8.1, look.marble, bright);
  const sun = scope.own(CreateCylinder("sun", { diameter: 3, height: 0.05, tessellation: 40 }, scope.scene), look.sun, 1);
  sun.rotation.x = Math.PI / 2;
  sun.position.set(2.5, 6, bounds.maxZ - 0.05);
  look.signs.forEach((text, i) => {
    const { facing, ...at } = SIGNS[i]!;
    new TextPanel(scope, `lobby-sign-${i}`, { width: 1.9, height: 0.8, size: 0.2, background: "#fff6e0", at, facing }).set(text, "#3a2a1c");
  });
  return bounds;
}

/** The last puzzle of a run. It has no clock, and walking past it is fine. */
function hangPortraits(ctx: FloorContext, farewell: NonNullable<FloorDef["farewell"]>, lobby: FloorInstance): FloorInstance {
  const portraits = new Portraits(ctx, ctx.mystery);
  const instance = {
    ...lobby,
    portraits,
    get usables() {
      return portraits.left;
    },
    get notebook() {
      return portraits.notebook;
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
