import { CONFIG } from "../config";
import type { Scope } from "../core/scope";
import { TextPanel } from "../core/text-panel";
import { beside, type WallAt } from "./fixtures";
import type { FloorContext, FloorInstance, Notebook, Usable } from "./types";

/** One room of a row of them. When it is done, the wall behind it goes down. */
export interface Chamber {
  readonly clue: string;
  readonly notebook: Notebook;
  readonly usables: readonly Usable[];
  /** The next right thing to press, or null if it takes something else. */
  readonly step: Usable | null;
  readonly done: boolean;
  /** Where to stand next, when it is solved by walking. */
  readonly walk?: { readonly x: number; readonly z: number } | null;
  /** Said as its wall goes down. */
  readonly after: string;
  readonly carrying?: FloorInstance["carrying"];
  update?(dt: number): void;
  onHit?(): void;
}

export interface Chambers {
  readonly bounds: FloorInstance["bounds"];
  readonly height: number;
  /** From one wall to the next. */
  readonly deep: number;
  readonly color: string;
  readonly paint?: NonNullable<Parameters<Scope["box"]>[3]>["paint"];
  readonly rooms: readonly Chamber[];
  readonly cardSpots: FloorInstance["cardSpots"];
  /** The clue once every room is done, and what the case says before. */
  readonly finish: string;
  readonly locked: string;
}

/** How thick the walls between them are. */
export const THICK = 0.2;

/** Several rooms in a row, each hiding the next, and the keycard behind the last puzzle. */
export function buildChambers(ctx: FloorContext, { bounds, height, deep, color, paint, rooms, cardSpots, finish, locked }: Chambers) {
  const { scope, sound } = ctx;
  const walls = rooms.slice(1).map((_, n) => {
    const box = { minX: bounds.minX, maxX: bounds.maxX, minY: 0, maxY: height, minZ: (n + 1) * deep - THICK / 2, maxZ: (n + 1) * deep + THICK / 2 };
    return { box, mesh: scope.box("wall", box, color, { moves: true, ...(paint ? { paint } : {}) }), sunk: 0 };
  });
  let at = 0;
  const now = (): Chamber => rooms[Math.min(at, rooms.length - 1)]!;
  return {
    bounds,
    height,
    cardSpots,
    rooms,
    gates: walls.map(({ box }) => box),
    outOfReach: () => (at < rooms.length ? locked : ""),
    update(dt: number) {
      for (const [n, one] of walls.entries()) {
        if (n >= at || one.sunk >= 1) continue;
        one.sunk = Math.min(1, one.sunk + dt / CONFIG.between.sink);
        one.mesh.position.y = height / 2 - one.sunk * (height + 0.01);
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
    onHit: () => now().onHit?.(),
    /** Rooms finished so far. */
    get at() {
      return at;
    },
    get usables() {
      return at < rooms.length ? now().usables : [];
    },
    nextStep: (): Usable | null => (at < rooms.length ? now().step : null),
    get clue() {
      return at < rooms.length ? now().clue : finish;
    },
    get notebook() {
      return now().notebook;
    },
    get carrying() {
      return at < rooms.length ? (now().carrying ?? null) : null;
    },
  };
}

/** Writing on a wall, big enough to read from the middle of a room. */
export function wallText(ctx: FloorContext, at: WallAt, text: string, width: number, height: number, size = 0.13): TextPanel {
  const panel = new TextPanel(ctx.scope, "wall-text", { width, height, size, background: "#fbf3dc", frame: "#8a5a3c", at: beside(at, 0, 0, 0.02), facing: at.facing });
  panel.set(text, "#3a2a1c");
  return panel;
}
