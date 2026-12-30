import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import { CONFIG } from "../config";
import { makeRng } from "../core/rng";
import { buildChambers, THICK, wallText, type Chamber } from "../floors/chambers";
import { onFar, onLeft, onNear, onRight, type WallAt } from "../floors/fixtures";
import { buildShell } from "../floors/kit";
import { shape } from "../floors/shapes";
import type { FloorContext, FloorDef, Usable } from "../floors/types";
import type { Picture } from "../puzzles/art";
import type { Board } from "../puzzles/boards";
import { ordersThatFit, type Fact } from "../puzzles/lineup";
import { Things } from "../puzzles/things";
import { WallGrid } from "../puzzles/wall-grid";
import type { WordLock } from "../puzzles/word-lock";

/** From the middle of a room to its side walls, and up. */
export const HALF = 5;
export const HEIGHT = 3;
/** Said every time, on the way in and by the elevator. */
export const NOT_THE_GAME = "This is not the actual game. Only Zane should be on this.";

/** What each room says about itself. */
export interface Words {
  readonly clue: string;
  readonly title: string;
  readonly heading: string;
  readonly lines: readonly string[];
  readonly after: string;
}

type Puzzle = Pick<Chamber, "usables" | "step" | "done"> & Partial<Pick<Chamber, "carrying" | "walk">> & { update?(dt: number): void; onHit?(): void };

/** A puzzle, and what is written about it. */
export function chamber(puzzle: Puzzle, { clue, title, heading, lines, after }: Words): Chamber {
  return {
    clue, after,
    notebook: { title, heading, lines, enough: false },
    get usables() {
      return puzzle.usables;
    },
    get step() {
      return puzzle.step;
    },
    get done() {
      return puzzle.done;
    },
    get carrying() {
      return puzzle.carrying ?? null;
    },
    get walk() {
      return puzzle.walk ?? null;
    },
    update: (dt) => puzzle.update?.(dt),
    onHit: () => puzzle.onHit?.(),
  };
}

/** Hangs a board on a wall, to press or only to look at. */
export function hangBoard(ctx: FloorContext, at: WallAt, board: Board, cell: number, solved = false): Puzzle {
  const values = [...(solved ? board.answer : board.start)];
  const grid = new WallGrid(ctx, {
    at, cell, columns: board.columns, rows: board.rows, faces: board.faces, start: board.look(values), ...(board.quarters ? { quarters: true } : {}),
    press: solved ? undefined : {
      can: (i) => board.can(i),
      label: () => board.label,
      use: (i) => {
        values[i] = board.turn(values[i]!);
        board.look(values).forEach((face, n) => grid.show(n, face));
      },
    },
  });
  const open = values.flatMap((_, i) => (board.can(i) ? [i] : []));
  return {
    usables: grid.usables,
    get done() {
      return board.fits(values);
    },
    get step(): Usable | null {
      return board.fits(values) ? null : (grid.usables[open.findIndex((i) => values[i] !== board.answer[i])] ?? null);
    },
  };
}

/** The rules, and one that is done, across the room from the puzzle. */
export function hangRules(ctx: FloorContext, z: number, rules: readonly string[], example: (at: WallAt) => void): void {
  example(onRight(HALF, z + 1.5, 1.6));
  wallText(ctx, onRight(HALF, z - 1.1, 1.6), `ONE THAT IS DONE\n${rules.join("\n")}`, 2.9, 1.5, 0.092);
}

/** A board on the left wall, and a smaller one across from it that somebody has already done. */
export function boardRoom(ctx: FloorContext, z: number, make: (rng: FloorContext["riddleRng"]) => Board, example: (rng: FloorContext["riddleRng"]) => Board, rules: readonly string[], says: Omit<Words, "lines" | "heading">, cell: number = CONFIG.possible.cell): Chamber {
  const puzzle = hangBoard(ctx, onLeft(-HALF, z, 1.6), make(ctx.riddleRng), cell);
  hangRules(ctx, z, rules, (at) => {
    const done = example(makeRng("one that is done"));
    hangBoard(ctx, at, done, Math.min(0.36, 1.5 / done.columns), true);
  });
  return chamber(puzzle, { ...says, heading: "The other wall has one that is done.", lines: rules });
}

/** Things on a table that belong in a row across the room, with notes about who goes where. */
export function rowRoom(ctx: FloorContext, z: number, order: readonly Picture[], facts: readonly Fact<Picture>[], says: Omit<Words, "lines">, look: { readonly wood: string; /** Builds each place, and says how high up a thing stands there. */ place(z: number, i: number): number; readonly x: number; readonly wrong: string }): Chamber {
  const { scope, sound } = ctx;
  const many = order.length;
  const apart = 1.2;
  shape(scope, "table", { minX: -HALF, maxX: -4.3, minY: 0, maxY: 0.84, minZ: z - 2.5, maxZ: z + 2.5 }, look.wood);
  // Facing the right wall, left is away from the elevator.
  const slots = order.map((_, i) => {
    const at = z + ((many - 1) / 2 - i) * apart;
    return { x: look.x, y: look.place(at, i), z: at };
  });
  const lying = [...order].sort();
  const things = new Things(ctx, lying.map((picture, i) => ({ picture, home: { x: -4.55, y: 1.07, z: z + (i - (many - 1) / 2) * (4.4 / many) } })), slots);
  let complained = false;
  return chamber({
    get usables() {
      return things.usables;
    },
    get step() {
      return things.stepToward(order);
    },
    get done() {
      return things.holds(order);
    },
    get carrying() {
      return things.carrying;
    },
    update() {
      const wrong = things.full && !things.holds(order);
      if (wrong && !complained) {
        ctx.say(look.wrong);
        sound.thud();
      }
      complained = wrong;
    },
  }, { ...says, lines: facts.map(({ text }) => text) });
}

/** The last door: a word on the far wall, over the keycard. */
export const wordRoom = (lock: WordLock, says: Words): Chamber => chamber(lock, says);

/** A picture for every letter, so whatever stands in order spells something. */
export const BY_LETTER: Readonly<Record<string, readonly Picture[]>> = {
  A: ["apple"], B: ["book", "bottle", "bone", "basket"], C: ["candle", "clock", "crab", "comb"], E: ["egg"], F: ["fish", "frog"], G: ["giraffe", "glasses"], H: ["hat", "hammer"],
  K: ["key", "knight"], L: ["ladder"], M: ["mug", "moon", "medal"], N: ["needle"], O: ["ostrich"], R: ["rook"], S: ["shoe", "star", "scissors"], T: ["teddy", "tie"], U: ["umbrella"],
};
/** Never the same picture twice, and never two that could stand for each other. */
export function spell(rng: FloorContext["riddleRng"], word: string): Picture[] {
  const used: Picture[] = [];
  for (const letter of word) {
    const free = BY_LETTER[letter]!.filter((one) => !used.includes(one));
    used.push(free[Math.floor(rng() * free.length)]!);
  }
  return used;
}
export { ordersThatFit };

export interface Plan {
  readonly id: string;
  /** Where it stands in the list. */
  readonly number: number;
  readonly name: string;
  readonly riddle: string;
  readonly accent: string;
  readonly look: { readonly floor: string; readonly wall: string; readonly ceiling: string; readonly trim: string; readonly wood: string; readonly ground: "carpet" | "tiles" | "planks" };
  readonly air?: FloorDef["air"];
  /** How many rooms, and how long each is. */
  readonly many: number;
  readonly deep: number;
  readonly finish: string;
  readonly locked: string;
  /** Builds the rooms, given the middle of each and the far end. */
  rooms(ctx: FloorContext, middle: (room: number) => number, end: number): readonly Chamber[];
}

/** A place that is not in the game yet. It works like the floor between: one room hides the next, no clock, and a way out from anywhere. */
export function possibleRoom(plan: Plan): FloorDef {
  const { id, number, name, riddle, accent, look, many, deep } = plan;
  return {
    id: `possible-${id}`, number, name, riddle, accent, allows: [], timeless: true, sign: "?", ...(plan.air ? { air: plan.air } : {}),
    build(ctx) {
      const { scope } = ctx;
      const bounds = { minX: -HALF, maxX: HALF, maxZ: deep * many };
      buildShell(scope, bounds, HEIGHT, { floor: look.floor, wall: look.wall, ceiling: look.ceiling, accent: look.trim, ground: look.ground });
      wallText(ctx, onNear(3.2, 0, 1.6), "POSSIBLE ROOM ADDS\nThis is not the actual game.\nOnly Zane should be on this.", 2.6, 1, 0.17);
      const end = bounds.maxZ;
      shape(scope, "counter", { minX: -0.55, maxX: 0.55, minY: 0, maxY: 0.95, minZ: end - 0.6, maxZ: end }, look.wood);
      const rooms = plan.rooms(ctx, (room) => (room + 0.5) * deep, end);
      const chambers = buildChambers(ctx, {
        bounds, height: HEIGHT, deep, color: look.wall, paint: { pattern: "wallpaper", accent: look.trim, height: HEIGHT }, rooms,
        cardSpots: [{ x: 0, y: 1.12, z: end - 0.35 }], finish: plan.finish, locked: plan.locked,
      });
      // Nothing behind a wall that is still up has to be drawn.
      let hidden: { mesh: AbstractMesh; room: number }[] | null = null;
      const show = (): void => {
        hidden ??= scope.scene.meshes.flatMap((mesh) => {
          mesh.computeWorldMatrix(true);
          const room = Math.min(many - 1, Math.floor((mesh.getBoundingInfo().boundingBox.minimumWorld.z - THICK) / deep));
          return mesh.isVisible && room > 0 ? [{ mesh, room }] : [];
        });
        for (const { mesh, room } of hidden) mesh.isVisible = room <= chambers.at;
        if (chambers.at >= many - 1) hidden = [];
      };
      let at = -1;
      // Not a copy: most of it changes as the rooms are done.
      const update = chambers.update;
      chambers.update = (dt) => {
        update(dt);
        if (at === chambers.at) return;
        at = chambers.at;
        show();
      };
      return chambers;
    },
  };
}

/** Over the keycard, on the far wall. */
export const overCard = (end: number): WallAt => onFar(0, end, 1.85);
