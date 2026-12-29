import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import { CONFIG } from "../config";
import type { Box } from "../core/physics";
import { TextPanel } from "../core/text-panel";
import { countRuns, makeBeds, makeNameLock, makeReflection, makeWindows, type Windows } from "../puzzles/between";
import { Things } from "../puzzles/things";
import { buildShell } from "./kit";
import { shape } from "./shapes";
import type { FloorContext, FloorDef, FloorInstance, Notebook, Usable } from "./types";

const HALF = 5;
const DEEP = 7;
const HEIGHT = 3;
const T = 0.2;
const LIT = "#ffd978";
const DARK = "#3a4248";

interface Room {
  readonly clue: string;
  readonly notebook: Notebook;
  readonly usables: readonly Usable[];
  readonly step: Usable | null;
  readonly done: boolean;
  /** Said as its wall goes down. */
  readonly after: string;
  update?(dt: number): void;
}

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

function mirrorRoom(ctx: FloorContext, z: number): Room {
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

function windowRoom(ctx: FloorContext, z: number): Room {
  const { scope } = ctx;
  const size = CONFIG.between.windows;
  const cell = 0.32;
  const top = 2.02;
  const wanted = makeWindows(ctx.riddleRng, size);
  const panes = new Panes(ctx, -1, z, top, cell, size);
  const { rows, columns } = countRuns(wanted);
  const sign = (name: string, text: string, y: number, along: number, width: number): void =>
    new TextPanel(scope, name, { width, height: 0.2, size: 0.62, background: "#f7efd8", at: { x: -HALF + 0.03, y, z: along }, facing: -Math.PI / 2 }).set(text, "#3a2a1c");
  const edge = ((size - 1) * cell) / 2;
  rows.forEach((counts, i) => sign(`row-${i}`, counts.join(" "), top - i * cell, z - edge - 0.5, 0.5));
  columns.forEach((counts, i) => sign(`column-${i}`, counts.join(" "), top + 0.36, z - edge + i * cell, 0.29));
  return {
    clue: "From outside, you can tell exactly who is awake.",
    notebook: { title: "The second room", heading: "The night porter's rules:", lines: ["A number is that many lit windows, side by side.", "Two numbers never touch. They aren't speaking."], enough: false },
    usables: panes.usables,
    get step() {
      return panes.wrong(wanted);
    },
    get done() {
      return !panes.wrong(wanted);
    },
    after: "Every light is right. The wall sees no reason to stay.",
  };
}

function bedRoom(ctx: FloorContext, z: number): Room {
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
  } as Room;
}

function nameRoom(ctx: FloorContext, end: number): Room {
  const { scope, sound, guest } = ctx;
  const { lines, wheels } = makeNameLock(ctx.riddleRng, guest);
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
    clue: "Unsigned, it says. Start again, and only at the start of things.",
    notebook: { title: "The last room", heading: "A letter, left on the pillow:", lines, enough: false },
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
    const { scope, sound } = ctx;
    const bounds = { minX: -HALF, maxX: HALF, maxZ: DEEP * 4 };
    const wall = "#c9b79a";
    buildShell(scope, bounds, HEIGHT, { floor: "#6b5a48", wall, ceiling: "#e9dfc6", accent: "#5b7f95", ground: "carpet" });
    const middle = (room: number): number => (room + 0.5) * DEEP;
    const rooms = [mirrorRoom(ctx, middle(0)), windowRoom(ctx, middle(1)), bedRoom(ctx, middle(2)), nameRoom(ctx, bounds.maxZ)];
    const walls = [1, 2, 3].map((n) => {
      const box = { minX: -HALF, maxX: HALF, minY: 0, maxY: HEIGHT, minZ: n * DEEP - T / 2, maxZ: n * DEEP + T / 2 };
      return { box, mesh: scope.box("wall", box, wall, { moves: true, paint: { pattern: "wallpaper", accent: "#5b7f95", height: HEIGHT } }), sunk: 0 };
    });
    // Where the last guest lives: a bed, a lamp, and a great many sheets.
    const back = bounds.maxZ;
    shape(scope, "counter", { minX: -0.55, maxX: 0.55, minY: 0, maxY: 0.95, minZ: back - 0.6, maxZ: back }, "#6e3a2a");
    scope.box("bed", { minX: -HALF, maxX: -3.2, minY: 0, maxY: 0.42, minZ: back - 2.6, maxZ: back - 1.4 }, "#8a5a3c");
    scope.detail({ minX: -4.95, maxX: -3.22, minY: 0.42, maxY: 0.56, minZ: back - 2.57, maxZ: back - 1.43 }, "#c9502f");
    ["#c9402f", "#f4ecdc", "#c9402f", "#f4ecdc", "#c9402f"].forEach((color, i) => scope.box("sheets", { minX: 3.6 - i * 0.05, maxX: 4.8 - i * 0.03, minY: i * 0.14, maxY: (i + 1) * 0.14, minZ: back - 2.8, maxZ: back - 1.5 }, color));
    let at = 0;
    const now = (): Room => rooms[Math.min(at, rooms.length - 1)]!;
    const instance: FloorInstance = {
      bounds,
      height: HEIGHT,
      cardSpots: [{ x: 0, y: 1.12, z: back - 0.35 }],
      gates: walls.map(({ box }) => box),
      outOfReach: () => (at < rooms.length ? "Locked. It wants a name." : ""),
      update(dt) {
        for (const [n, one] of walls.entries()) {
          if (n >= at || one.sunk >= 1) continue;
          one.sunk = Math.min(1, one.sunk + dt / CONFIG.between.sink);
          one.mesh.position.y = HEIGHT / 2 - one.sunk * (HEIGHT + 0.01);
          if (one.sunk === 1) {
            one.mesh.setEnabled(false);
            scope.world.solids.delete(one.box);
          }
        }
        if (at >= rooms.length) return;
        rooms[at]!.update?.(dt);
        if (!rooms[at]!.done) return;
        ctx.say(rooms[at]!.after);
        at++;
        sound.ding();
        if (at < rooms.length) sound.slide();
      },
      get usables() {
        return at < rooms.length ? now().usables : [];
      },
      nextStep: () => (at < rooms.length ? now().step : null),
      get clue() {
        return at < rooms.length ? now().clue : "It's yours. So is the name.";
      },
      get notebook() {
        return now().notebook;
      },
      get carrying() {
        return (now() as { carrying?: FloorInstance["carrying"] }).carrying ?? null;
      },
      get gifts() {
        return at < rooms.length ? [] : (["good-eyes"] as const);
      },
    };
    return instance;
  },
};
