import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import { CONFIG } from "../config";
import type { Box } from "../core/physics";
import { TextPanel } from "../core/text-panel";
import { makeBeds, makeNameLock, makeReflection, PAGES_BEFORE, type NameLock, type Windows } from "../puzzles/between";
import { shuffled } from "../puzzles/card-choice";
import { DISH_RULES, dishBoard, FROG_RULES, frogBoard } from "../puzzles/boards";
import { Things } from "../puzzles/things";
import { buildChambers, wallText, type Chamber } from "./chambers";
import { onLeft, type WallAt } from "./fixtures";
import { buildShell } from "./kit";
import { shape } from "./shapes";
import { boardRoom } from "./suite";
import type { FloorContext, FloorDef, Usable } from "./types";

const HALF = 5;
const DEEP = 7;
const HEIGHT = 3;
const LIT = "#ffd978";
const DARK = "#3a4248";

/** A square of windows on a side wall. Anything `set` can be switched. Left to right is as someone facing it sees it. */
class Panes {
  readonly lit: boolean[][];
  readonly usables: readonly Usable[];
  private readonly glows: readonly (readonly Mesh[])[];

  constructor({ scope, sound }: FloorContext, side: -1 | 1, z: number, top: number, cell: number, size: number, start?: Windows) {
    this.lit = Array.from({ length: size }, (_, row) => Array.from({ length: size }, (_, column) => start?.[row]![column] ?? false));
    const face = side * HALF;
    const at = (row: number, column: number) => ({ x: face - side * 0.05, y: top - row * cell, z: z - side * (column - (size - 1) / 2) * cell });
    const pane = (row: number, column: number, thick: number): Box => {
      const { y, z: middle } = at(row, column);
      const half = cell * 0.43;
      return { minX: Math.min(face, face - side * thick), maxX: Math.max(face, face - side * thick), minY: y - half, maxY: y + half, minZ: middle - half, maxZ: middle + half };
    };
    const edge = (size * cell) / 2 + 0.05;
    const middle = top - ((size - 1) * cell) / 2;
    scope.detail({ minX: Math.min(face, face - side * 0.02), maxX: Math.max(face, face - side * 0.02), minY: middle - edge, maxY: middle + edge, minZ: z - edge, maxZ: z + edge }, "#8a5a3c");
    this.glows = this.lit.map((row, y) => row.map((on, x) => {
      scope.detail(pane(y, x, 0.035), DARK);
      const glow = scope.box("pane", pane(y, x, 0.045), LIT, { solid: false, glow: 0.9 });
      glow.setEnabled(on);
      return glow;
    }));
    const { lit, glows } = this;
    this.usables = start ? [] : lit.flatMap((row, y) => row.map((_, x) => ({
      spot: at(y, x),
      get label() {
        return lit[y]![x] ? "Put this one out" : "Light this one";
      },
      use() {
        lit[y]![x] = !lit[y]![x];
        glows[y]![x]!.setEnabled(lit[y]![x]!);
        sound.tick();
      },
    })));
  }

  /** The first window that is not as it should be. */
  wrong(wanted: Windows): Usable | null {
    const flat = wanted.flat();
    return this.usables.find((_, i) => this.lit.flat()[i] !== flat[i]) ?? null;
  }
}

function mirrorRoom(ctx: FloorContext, z: number): Chamber {
  const size = CONFIG.between.mirror;
  const wanted = makeReflection(ctx.riddleRng, size);
  new Panes(ctx, -1, z, 2.05, 0.4, size, wanted);
  const mirror = new Panes(ctx, 1, z, 2.05, 0.4, size);
  // Across the room, whatever is nearest the elevator stays nearest the elevator.
  const flipped = wanted.map((row) => [...row].reverse());
  return {
    clue: "One of these walls used to be a mirror. It quit.",
    notebook: { title: "The first room", heading: "A note, stuck to the frame:", lines: ["Mirror out of order. Please do its job."], enough: false },
    usables: mirror.usables,
    get step() {
      return mirror.wrong(flipped);
    },
    get done() {
      return !mirror.wrong(flipped);
    },
    after: "The wall is satisfied. It has gone to lie down.",
  };
}

/** Either dishes or frogs. Nobody sells hints here, so there are none. The lamps that used to be here moved to the Dinner Theater. */
function boardOf(ctx: FloorContext, z: number): Chamber {
  const { frogs, plants, dishes, cells, pond } = CONFIG.between;
  if (ctx.riddleRng() < 0.5) {
    return boardRoom(ctx, z, (rng) => dishBoard(rng, dishes), (rng) => dishBoard(rng, 0), DISH_RULES, {
      title: "The second room", clue: "Nobody here eats from the same dish twice.", after: "The table is set. The wall leaves without paying.",
      where: "", hints: ["", "", ""],
    }, cells.dishes);
  }
  return boardRoom(ctx, z, (rng) => frogBoard(rng, frogs, plants), (rng) => frogBoard(rng, pond.frogs, pond.plants), FROG_RULES, {
    title: "The second room", clue: "Frogs like a plant of their own, and nobody next door.", after: "Every frog has a home. The wall hops away.",
    where: "", hints: ["", "", ""],
  }, cells.frogs);
}

function bedRoom(ctx: FloorContext, z: number): Chamber {
  const { scope, sound } = ctx;
  const many = CONFIG.between.beds;
  const apart = 1.26;
  const { order, facts } = makeBeds(ctx.riddleRng, many);
  const beds = order.map((_, i) => z + ((many - 1) / 2 - i) * apart);
  for (const at of beds) {
    scope.box("bed", { minX: 3.1, maxX: HALF, minY: 0, maxY: 0.42, minZ: at - 0.45, maxZ: at + 0.45 }, "#8a5a3c");
    scope.detail({ minX: 3.12, maxX: 4.95, minY: 0.42, maxY: 0.54, minZ: at - 0.42, maxZ: at + 0.42 }, "#f4ecdc");
    scope.detail({ minX: 3.12, maxX: 4.2, minY: 0.54, maxY: 0.57, minZ: at - 0.43, maxZ: at + 0.43 }, "#5b7f95");
    scope.detail({ minX: 4.45, maxX: 4.88, minY: 0.54, maxY: 0.66, minZ: at - 0.3, maxZ: at + 0.3 }, "#fffaf0");
    scope.detail({ minX: 4.93, maxX: HALF, minY: 0.42, maxY: 1.15, minZ: at - 0.45, maxZ: at + 0.45 }, "#6e3a2a");
  }
  shape(scope, "table", { minX: -HALF, maxX: -4.3, minY: 0, maxY: 0.84, minZ: z - 2.4, maxZ: z + 2.4 }, "#8a5a3c");
  const lying = [...order].sort();
  const things = new Things(ctx, lying.map((picture, i) => ({ picture, home: { x: -4.55, y: 1.07, z: z + (i - (many - 1) / 2) * 1 } })), beds.map((at) => ({ x: 3.5, y: 0.8, z: at })));
  let complained = false;
  return {
    clue: "Nobody sleeps in the wrong bed. Not again.",
    notebook: { title: "The third room", heading: "Facing the beds, from left to right:", lines: facts.map(({ text }) => text), enough: false },
    get usables() {
      return things.usables;
    },
    get step() {
      return things.stepToward(order);
    },
    get done() {
      return things.holds(order);
    },
    after: "Everyone is asleep. The wall tiptoes away.",
    update() {
      const wrong = things.full && !things.holds(order);
      if (wrong && !complained) {
        ctx.say("Somebody can't sleep. They won't say who.");
        sound.thud();
      }
      complained = wrong;
    },
    get carrying() {
      return things.carrying;
    },
  };
}

/** A page of the letter, stuck up where nobody is told to look. */
function hangPage(ctx: FloorContext, at: WallAt, page: number, line: string): void {
  wallText(ctx, at, `Page ${page}\n${line}`, 1.15, 0.72, 0.17);
}

function nameRoom(ctx: FloorContext, end: number, { lines, wheels }: NameLock, hung: readonly number[]): Chamber {
  const { scope, sound, guest } = ctx;
  const turned = wheels.map(() => 0);
  const apart = 0.46;
  const signs = wheels.map((wheel, i) => {
    const sign = new TextPanel(scope, `letter-${i}`, { width: 0.38, height: 0.46, size: 0.75, background: "#f7efd8", frame: "#8a5a3c", at: { x: (i - (wheels.length - 1) / 2) * apart, y: 1.85, z: end - 0.02 }, facing: 0 });
    sign.set(wheel[0]!, "#3a2a1c");
    return sign;
  });
  const usables = wheels.map((wheel, i): Usable => ({
    spot: { ...signs[i]!.at, z: end - 0.05 },
    get label() {
      return `Turn the ${wheel[turned[i]!]}`;
    },
    use() {
      turned[i] = (turned[i]! + 1) % wheel.length;
      signs[i]!.set(wheel[turned[i]!]!, "#3a2a1c");
      sound.tick();
    },
  }));
  const right = (i: number): boolean => wheels[i]![turned[i]!] === guest[i];
  return {
    clue: "Nobody signed the letter. Start again, and only at the start of things.",
    notebook: {
      title: "The last room", heading: "A letter in five pages, not signed. Two were on the pillow:",
      lines: [...lines.flatMap((line, i) => (hung.includes(i) ? [] : [`Page ${i + 1}: ${line}`])), "The others never made it this far. You walked past them."],
      enough: false,
    },
    usables,
    get step() {
      return usables.find((_, i) => !right(i)) ?? null;
    },
    get done() {
      return wheels.every((_, i) => right(i));
    },
    after: `${guest[0]}${guest.slice(1).toLowerCase()}. So that's whose handwriting it is.`,
  };
}

/** The floor nobody lists. Four rooms, each hiding the next, no clock, and a way out whenever you like. */
export const BETWEEN: FloorDef = {
  id: "between",
  number: 9.5,
  name: "The Floor Between",
  sign: "9½",
  riddle: "Nobody pressed this button.\nNobody ever does.",
  accent: "#e8b04a",
  allows: [],
  timeless: true,
  build(ctx) {
    const { scope } = ctx;
    const bounds = { minX: -HALF, maxX: HALF, maxZ: DEEP * 4 };
    const wall = "#c9b79a";
    buildShell(scope, bounds, HEIGHT, { floor: "#6b5a48", wall, ceiling: "#e9dfc6", accent: "#5b7f95", ground: "carpet" });
    const middle = (room: number): number => (room + 0.5) * DEEP;
    const lock = makeNameLock(ctx.riddleRng, ctx.guest);
    // Three pages, in any order, one in each room before the last.
    const hung = shuffled(ctx.riddleRng, lock.lines.map((_, i) => i)).slice(0, PAGES_BEFORE);
    [onLeft(-HALF, middle(0) + 2.4), onLeft(-HALF, middle(1) - 2.5), onLeft(-HALF, middle(2) + 2.85)].forEach((at, room) => hangPage(ctx, at, hung[room]! + 1, lock.lines[hung[room]!]!));
    const rooms = [mirrorRoom(ctx, middle(0)), boardOf(ctx, middle(1)), bedRoom(ctx, middle(2)), nameRoom(ctx, bounds.maxZ, lock, hung)];
    // Where the last guest lives: a bed, a lamp, and a great many sheets.
    const back = bounds.maxZ;
    shape(scope, "counter", { minX: -0.55, maxX: 0.55, minY: 0, maxY: 0.95, minZ: back - 0.6, maxZ: back }, "#6e3a2a");
    scope.box("bed", { minX: -HALF, maxX: -3.2, minY: 0, maxY: 0.42, minZ: back - 2.6, maxZ: back - 1.4 }, "#8a5a3c");
    scope.detail({ minX: -4.95, maxX: -3.22, minY: 0.42, maxY: 0.56, minZ: back - 2.57, maxZ: back - 1.43 }, "#c9502f");
    ["#c9402f", "#f4ecdc", "#c9402f", "#f4ecdc", "#c9402f"].forEach((color, i) => scope.box("sheets", { minX: 3.6 - i * 0.05, maxX: 4.8 - i * 0.03, minY: i * 0.14, maxY: (i + 1) * 0.14, minZ: back - 2.8, maxZ: back - 1.5 }, color));
    const chambers = buildChambers(ctx, {
      bounds, height: HEIGHT, deep: DEEP, color: wall, paint: { pattern: "wallpaper", accent: "#5b7f95", height: HEIGHT }, rooms,
      cardSpots: [{ x: 0, y: 1.12, z: back - 0.35 }], finish: "It's yours. So is the name.", locked: "Locked. It wants a name.",
    });
    return Object.defineProperties(chambers, {
      gifts: { get: () => (chambers.at < rooms.length ? [] : (["good-eyes"] as const)) },
      masterKey: { get: () => chambers.at >= rooms.length },
      pages: { value: { lines: lock.lines, hung } },
    });
  },
};
