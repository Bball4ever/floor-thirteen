import { CONFIG } from "../config";
import type { Scope } from "../core/scope";
import { TextPanel } from "../core/text-panel";
import { armchair, plant } from "./furniture";
import { buildShell, ELEVATOR_FRONT } from "./kit";
import { BELL, BOOK, CHAIRS, LobbyPuzzles, PLANTS } from "./lobby-puzzles";
import { Lessons } from "./lobby-lessons";
import { shade, shape } from "./shapes";
import { DAY, hangSky, NIGHT, type Look } from "./sky";
import type { FloorDef, FloorInstance, Usable } from "./types";

const HEIGHT = 4;
const DOOR = 1.4;
/** One on the left wall, one on the front of the desk. */
const SIGNS = [
  { x: -6.88, y: 2.1, z: 6, facing: -Math.PI / 2 },
  { x: 4.5, y: 0.65, z: 6.98, facing: 0 },
];
/** Where a guest might have been left a keycard: right beside the carpet, so nobody has to look for it. */
const STANDS = [{ x: 2.6, z: 1.4 }, { x: -2.6, z: 1.4 }, { x: 2.6, z: 4 }];

/** Glass front, and what is outside it. The doors are shut: this way only goes in. */
function buildLobby(scope: Scope, look: Look, signs: readonly string[]): FloorInstance["bounds"] {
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
    // The front is mostly window. 
    const [near, far] = [DOOR, 7].map((x) => x * side).sort((a, b) => a - b) as [number, number];
    slab("sill", near, far, 0, 0.5, exit - 0.1, exit + 0.1, look.wood);
    const glass = slab("window", near, far, 0.5, 3.2, exit - 0.03, exit + 0.03, look.glass, { glow: 0.5 * glow });
    const pane = scope.material(look.glass, 0.5 * glow);
    pane.alpha = 0.25;
    glass.material = pane;
    const [seam, hinge] = [0.02 * side, DOOR * side].sort((a, b) => a - b) as [number, number];
    slab("front-door", seam, hinge, 0, 3.2, exit - 0.05, exit + 0.05, "#c99a3f");
    slab("door-window", seam + 0.14, hinge - 0.14, 0.4, 2.9, exit - 0.06, exit + 0.06, look.glass, { solid: false, glow: 0.4 * glow });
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
  for (const at of CHAIRS) armchair(scope, at);
  // Low enough to hop over. Anyone who doesn't know how yet can walk around the end.
  const { planter } = CONFIG.lobby;
  slab("planter", -7, -2.2, 0, planter.height, planter.z - 0.2, planter.z + 0.2, look.wood);
  slab("leaves", -6.9, -2.3, planter.height, planter.height + 0.04, planter.z - 0.15, planter.z + 0.15, look.leaves, { solid: false });
  for (const { x, z } of STANDS) shape(scope, "stand", { minX: x - 0.3, maxX: x + 0.3, minY: 0, maxY: 1.1, minZ: z - 0.3, maxZ: z + 0.3 }, look.wood);
  for (const at of PLANTS) plant(scope, at);
  slab("back", -ELEVATOR_FRONT.halfWidth, ELEVATOR_FRONT.halfWidth, ELEVATOR_FRONT.height, HEIGHT, 0, 0.02, look.wall, { solid: false, glow: 0.1 * glow });
  slab("header", -7, 7, 3.2, HEIGHT, exit - 0.1, exit + 0.1, look.wood);
  slab("path", -1.4, 1.4, 0, 0.02, exit, bounds.maxZ, look.path, { solid: false, glow: 0.3 * glow });
  shape(scope, "counter", { minX: 3, maxX: 6, minY: 0, maxY: 1.18, minZ: 7, maxZ: 8 }, look.wood);
  // A bell nobody answers, and the guest book.
  scope.round({ ...BELL, minY: 1.18, maxY: 1.22, low: 0.11, high: 0.11 }, "#3a2a1c");
  scope.round({ ...BELL, minY: 1.22, maxY: 1.31, low: 0.1, high: 0.03 }, "#e8b04a", 0.2);
  scope.detail({ minX: BOOK.x - 0.35, maxX: BOOK.x + 0.35, minY: 1.18, maxY: 1.21, minZ: BOOK.z - 0.22, maxZ: BOOK.z + 0.23 }, look.carpet);
  scope.detail({ minX: BOOK.x - 0.32, maxX: BOOK.x + 0.32, minY: 1.21, maxY: 1.225, minZ: BOOK.z - 0.19, maxZ: BOOK.z + 0.2 }, "#fff6e0");
  hangSky(scope, look, bounds.maxZ);
  signs.forEach((text, i) => {
    const { facing, ...at } = SIGNS[i]!;
    new TextPanel(scope, `lobby-sign-${i}`, { width: 1.9, height: 0.8, size: 0.2, background: "#fff6e0", at, facing }).set(text, "#3a2a1c");
  });
  return bounds;
}

function lobby(id: string, look: Look, signs: readonly string[]): FloorDef {
  return {
    id,
    number: 0,
    name: "the Lobby",
    riddle: "Take the keycard.\nThen take the elevator, or it takes you.",
    accent: "#e8b04a",
    allows: [],
    timeless: true,
    build(ctx) {
      const bounds = buildLobby(ctx.scope, look, signs);
      const puzzles = new LobbyPuzzles(ctx);
      // Anyone who has already left once knows how it goes.
      // Pressing anything at all is what one of the lessons is waiting for.
      let used = false;
      const seen = new Map<Usable, Usable>();
      const noticed = (usable: Usable): Usable => {
        const known = seen.get(usable) ?? {
          spot: usable.spot,
          get label() {
            return usable.label;
          },
          use() {
            used = true;
            usable.use();
          },
        };
        seen.set(usable, known);
        return known;
      };
      const lessons = look === DAY ? new Lessons(ctx, () => used, () => puzzles.gifts.length > 0) : null;
      let had = false;
      return {
        bounds,
        height: HEIGHT,
        cardSpots: STANDS.map(({ x, z }) => ({ x, y: 1.3, z })),
        puzzles,
        lessons,
        update(dt: number) {
          puzzles.update(dt);
          lessons?.update(dt);
          if (ctx.hasCard() && !had) ctx.say("Lovely. The elevator is behind that. It always will be.");
          had = ctx.hasCard();
        },
        get usables() {
          return puzzles.usables.map(noticed);
        },
        get notebook() {
          return puzzles.notebook ?? lessons?.notebook ?? null;
        },
        get gifts() {
          return puzzles.gifts;
        },
      } as FloorInstance;
    },
  };
}

/** Where every run starts. Not a floor: there is no clock, and nothing here can hurt you. */
export const LOBBY = lobby("lobby", DAY, ["This door is an entrance.\nThe exit is on the roof.", "Reception is resting.\nPlease don't wake it."]);
/** The same lobby for anyone who has already left once. */
export const NIGHT_LOBBY = lobby("night-lobby", NIGHT, ["Welcome back.\nWe kept your room.", "Reception is resting.\nIt dreams about you."]);
