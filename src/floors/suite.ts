import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import { CONFIG } from "../config";
import type { Vec3 } from "../core/physics";
import { makeRng } from "../core/rng";
import type { Picture } from "../puzzles/art";
import type { Board } from "../puzzles/boards";
import type { Fact } from "../puzzles/lineup";
import { nameOf, Things } from "../puzzles/things";
import { Confetti } from "../entities/confetti";
import { follow, Trail } from "../puzzles/trail";
import { WallGrid } from "../puzzles/wall-grid";
import { THICK, wallText, type Chamber } from "./chambers";
import { onFar, onLeft, onRight, type WallAt } from "./fixtures";
import { buildSections, hangPosters, type Section } from "./kit";
import { shape } from "./shapes";
import type { FloorContext, FloorDef, FloorInstance, Usable } from "./types";

/** From the middle of a room to its side walls, and up. */
export const HALF = 5;
export const HEIGHT = 3;

/** What each room says about itself. */
export interface Words {
  readonly clue: string;
  readonly title: string;
  readonly heading: string;
  readonly lines: readonly string[];
  readonly after: string;
  /** In plain words: the place to go, and what to do there. */
  readonly where: string;
  /** From a nudge to the plain answer. */
  readonly hints: readonly [string, string, string];
}

/** A room of a floor in a run. */
export interface Room extends Chamber {
  readonly where: string;
  readonly hints: readonly string[];
  /** Does the rest of it at once, for whatever can't be done by pressing. The Master key uses it. */
  skip?(): void;
}

export type Puzzle = Pick<Room, "usables" | "step" | "done"> & Partial<Pick<Room, "carrying" | "walk" | "skip">> & { update?(dt: number): void; onHit?(): void };

/** A puzzle, and what is written about it. */
export function chamber(puzzle: Puzzle, says: Words): Room {
  const { clue, title, heading, lines, after, where } = says;
  return {
    clue, after, where,
    // Asked for every time: some rooms have more than one round.
    get hints() {
      return says.hints;
    },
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
    ...(puzzle.skip ? { skip: () => puzzle.skip!() } : {}),
    update: (dt) => puzzle.update?.(dt),
    onHit: () => puzzle.onHit?.(),
  };
}

/** Two puzzles in one room, in either order. Whatever is right stays right. */
export function both(ctx: FloorContext, puzzles: readonly Puzzle[], half: string): Puzzle {
  const finished = new Set<Puzzle>();
  const left = (): Puzzle[] => puzzles.filter((one) => {
    if (!one.done || finished.has(one)) return !finished.has(one);
    finished.add(one);
    if (finished.size < puzzles.length) {
      ctx.sound.ding();
      ctx.say(half);
    }
    return false;
  });
  return {
    get usables() {
      return left().flatMap(({ usables }) => usables);
    },
    get step() {
      return left()[0]?.step ?? null;
    },
    get done() {
      return left().length === 0;
    },
  };
}

/** Hangs a board on a wall, to press or only to look at. */
export function hangBoard(ctx: FloorContext, at: WallAt, board: Board, cell: number, solved = false): Puzzle & { /** What each square is now. */ readonly values: readonly number[] } {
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
    usables: grid.usables, values,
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
export function boardRoom(ctx: FloorContext, z: number, make: (rng: FloorContext["riddleRng"]) => Board, example: (rng: FloorContext["riddleRng"]) => Board, rules: readonly string[], says: Omit<Words, "lines" | "heading">, cell: number): Room {
  const puzzle = hangBoard(ctx, onLeft(-HALF, z, 1.6), make(ctx.riddleRng), cell);
  hangRules(ctx, z, rules, (at) => {
    const done = example(makeRng("one that is done"));
    hangBoard(ctx, at, done, Math.min(0.36, 1.5 / done.columns), true);
  });
  return chamber(puzzle, { ...says, heading: "The other wall has one that is done.", lines: rules });
}

/** Things on a table that belong in a row across the room, with notes about who goes where. */
export function rowRoom(ctx: FloorContext, z: number, order: readonly Picture[], facts: readonly Fact<Picture>[], says: Omit<Words, "lines">, look: { readonly wood: string; /** Builds each place, and says how high up a thing stands there. */ place(z: number, i: number): number; readonly x: number; readonly wrong: string; /** Told what is in each place, whenever that changes. */ named?(i: number, name: string): void }): Room {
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
  things.changed = () => things.slots.forEach(({ thing }, i) => look.named?.(i, thing ? nameOf(thing.picture) : ""));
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

export interface Suite extends Omit<FloorDef, "allows" | "build" | "accent"> {
  /** What every room looks like. There are as many rooms as there are of these. */
  readonly looks: readonly Section[];
  /** The floor's own color, and what the last counter is made of. */
  readonly trim: string;
  readonly wood: string;
  /** How long each room is. */
  readonly deep: number;
  /** Framed notices that have nothing to do with any of it. */
  readonly posters: Parameters<typeof hangPosters>[3];
  /** Once every room is done, and what the keycard says before. */
  readonly finish: Pick<Words, "clue" | "hints">;
  readonly locked: string;
  /** Builds the rooms, given the middle of each and the far end. */
  rooms(ctx: FloorContext, middle: (room: number) => number, end: number): readonly Room[];
}

/** A floor of several rooms in a row. Solving one takes down the wall to the next, and the keycard waits behind the last. */
export function suite({ looks, trim, wood, deep, posters, finish, locked, rooms: make, ...floor }: Suite): FloorDef {
  const many = looks.length;
  return {
    ...floor, accent: trim, allows: [],
    build(ctx) {
      const { scope, sound } = ctx;
      const end = deep * many;
      const bounds = { minX: -HALF, maxX: HALF, maxZ: end };
      buildSections(scope, bounds, HEIGHT, looks);
      hangPosters(scope, bounds, trim, posters);
      shape(scope, "counter", { minX: -0.55, maxX: 0.55, minY: 0, maxY: 0.95, minZ: end - 0.6, maxZ: end }, wood);
      const party = new Confetti(ctx, { x: 0, y: HEIGHT - 0.1, z: end - 1.6 });
      const rooms = make(ctx, (room) => (room + 0.5) * deep, end);
      const walls = rooms.slice(1).map((_, n) => {
        const box = { minX: -HALF, maxX: HALF, minY: 0, maxY: HEIGHT, minZ: (n + 1) * deep - THICK / 2, maxZ: (n + 1) * deep + THICK / 2 };
        return { box, mesh: scope.box("wall", box, looks[n]!.wall, { moves: true, paint: { pattern: looks[n]!.paper ?? "wallpaper", accent: looks[n]!.accent, height: HEIGHT } }), sunk: 0 };
      });
      /** Opens the next room once this one is done. */
      const check = (): void => {
        if (trail.done || !rooms[trail.at]!.done) return;
        ctx.say(rooms[trail.at]!.after);
        trail.solve(trail.at);
        sound.ding();
        if (trail.at < many) {
          sound.slide();
          ctx.reward(CONFIG.suite.reward);
        } else party.start();
      };
      const pressed = new WeakMap<Usable, Usable>();
      /** The same thing to press, that also looks whether that was the last of it. */
      const wrap = (one: Usable): Usable => {
        let made = pressed.get(one);
        if (!made) {
          made = {
            // Things get carried around, so this can change.
            get spot() {
              return one.spot;
            },
            get label() {
              return one.label;
            },
            use() {
              one.use();
              check();
            },
          };
          pressed.set(one, made);
        }
        return made;
      };
      const trail: Trail = new Trail([
        ...rooms.map((room, i) => ({
          clue: room.clue, where: room.where, placed: i > 0,
          get hints() {
            return room.hints;
          },
          get usables() {
            return room.usables.map(wrap);
          },
          get step() {
            return room.step && wrap(room.step);
          },
          ...(room.skip ? { look: { spot: { x: 0, y: 1.6, z: (i + 0.5) * deep }, see: () => {
            room.skip!();
            check();
          } } } : {}),
        })),
        { clue: finish.clue, where: "The keycard, on the counter at the far end. Then back to the elevator.", hints: finish.hints },
      ]);
      // Nothing behind a wall that is still up has to be drawn.
      let hidden: { mesh: AbstractMesh; room: number }[] | null = null;
      let shown = -1;
      const show = (): void => {
        if (shown === trail.at) return;
        shown = trail.at;
        hidden ??= scope.scene.meshes.flatMap((mesh) => {
          mesh.computeWorldMatrix(true);
          const room = Math.min(many - 1, Math.floor((mesh.getBoundingInfo().boundingBox.minimumWorld.z - THICK) / deep));
          // Good Eyes see the keycard through anything.
          return mesh.isVisible && room > 0 && mesh.name !== "keycard" ? [{ mesh, room }] : [];
        });
        for (const { mesh, room } of hidden) mesh.isVisible = room <= shown;
      };
      const instance = {
        bounds, height: HEIGHT, rooms, gates: walls.map(({ box }) => box),
        cardSpots: [{ x: 0, y: 1.12, z: end - 0.35 }] as readonly Vec3[],
        outOfReach: () => (trail.done ? "" : locked),
        get carrying(): FloorInstance["carrying"] {
          return trail.done ? null : (rooms[trail.at]!.carrying ?? null);
        },
        /** Rooms finished so far. */
        get at() {
          return trail.at;
        },
        update(dt: number) {
          show();
          party.update(dt);
          for (const [n, one] of walls.entries()) {
            if (n >= trail.at || one.sunk >= 1) continue;
            one.sunk = Math.min(1, one.sunk + dt / CONFIG.between.sink);
            one.mesh.position.y = HEIGHT / 2 - one.sunk * (HEIGHT + 0.01);
            if (one.sunk < 1) continue;
            one.mesh.setEnabled(false);
            scope.world.solids.delete(one.box);
          }
          if (trail.done) return;
          rooms[trail.at]!.update?.(dt);
          check();
        },
        onHit: () => rooms[Math.min(trail.at, many - 1)]!.onHit?.(),
      };
      // Every room has its own page in the notebook, so it never gets too long to read.
      return Object.defineProperty(follow(trail, instance), "notebook", {
        get: () => {
          const at = Math.min(trail.at, many - 1);
          const page = rooms[at]!.notebook;
          return { ...page, title: `Room ${at + 1} of ${many}: ${page.title}`, enough: trail.done };
        },
        enumerable: true,
      });
    },
  };
}

/** Over the keycard, on the far wall. */
export const overCard = (end: number, x = 0, y = 1.85): WallAt => onFar(x, end, y);
/** The front desk's last word on a row of things. */
export const fromTheLeft = (order: readonly Picture[]): string => `From the left: ${order.map(nameOf).join(", ")}.`;
