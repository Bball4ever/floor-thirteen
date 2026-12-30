import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { CONFIG } from "../config";
import type { Box, Vec3 } from "../core/physics";
import { pick, type Rng } from "../core/rng";
import { TextPanel } from "../core/text-panel";
import type { Picture } from "../puzzles/art";
import { shuffled } from "../puzzles/card-choice";
import { GlassCase } from "../puzzles/case";
import { PictureSheet } from "../puzzles/pictures";
import { Motions } from "../core/motions";
import { Order } from "../puzzles/locks";
import { follow, PickOne, Trail } from "../puzzles/trail";
import { beside, carry, cluster, fixed, hiddenNote, loose, onLeft, onNear, shift } from "./fixtures";
import { nameOf } from "../puzzles/things";
import { buildShell, hangPosters } from "./kit";
import { shape } from "./shapes";
import { garland } from "./decor";
import type { FloorDef } from "./types";

const TILE = 1.5;
const COLS = 8;
const ROWS = 16;
const NEAR = 3;
const FAR = NEAR + ROWS * TILE;
const LEFT = (-COLS / 2) * TILE;
/** Rows with only two tiles, so each crossing uses one of them up. */
const CHOKES = [3, 7, 11];

type Spot = readonly [row: number, col: number];

/** What to sink. Everything in `sink` fits the riddle, and nothing in `keep` does. */
export const PILES: readonly { riddle: string; sink: readonly Picture[]; keep: readonly Picture[] }[] = [
  { riddle: "Everyone with a heartbeat gets a swim. Nobody else.", sink: ["crab", "frog", "fish", "giraffe", "ostrich"], keep: ["chair", "teddy", "bone", "balloon", "shoe"] },
  { riddle: "The game is over. Let the pieces fall.", sink: ["king", "queen", "rook", "bishop", "knight", "pawn"], keep: ["coin", "book", "clock", "hat", "key"] },
  { riddle: "Keep whatever goes on a head or a nose. Sink the other clothes.", sink: ["shoe", "scarf", "tie", "slipper"], keep: ["hat", "glasses", "comb", "needle", "umbrella"] },
  { riddle: "The work is done. Drop your tools.", sink: ["hammer", "saw", "scissors", "ladder"], keep: ["teddy", "egg", "coin", "book", "balloon"] },
  { riddle: "This floor likes the dark. Sink every light.", sink: ["candle", "star", "bolt", "moon"], keep: ["eye", "clock", "hat", "glasses", "mug"] },
  { riddle: "The kitchen is closed. Sink the food, and leave the dishes.", sink: ["apple", "egg", "beans", "gingerbread"], keep: ["key", "mug", "bottle", "basket", "candle"] },
  { riddle: "Sink whatever has legs and is alive.", sink: ["crab", "frog", "giraffe", "ostrich"], keep: ["fish", "chair", "teddy", "ladder", "heart"] },
  { riddle: "Sink whatever would shatter if you dropped it.", sink: ["egg", "mug", "bottle", "glasses"], keep: ["scarf", "blanket", "shoe", "basket", "coin"] },
  { riddle: "Sky or sea, let it go. Everything else stays dry.", sink: ["moon", "star", "fish", "crab"], keep: ["chair", "teddy", "shoe", "key", "hammer"] },
  { riddle: "Sink whatever wears feathers, spots, scales or a shell of its own.", sink: ["ostrich", "giraffe", "fish", "crab"], keep: ["scarf", "balloon", "chair", "key", "hammer"] },
  { riddle: "Two boxes, one for wood and one for thread. Sink what's in both.", sink: ["hammer", "saw", "needle", "scissors"], keep: ["egg", "moon", "candle", "mug", "heart"] },
  { riddle: "Sink only what you could open and close again.", sink: ["book", "umbrella", "scissors", "bottle"], keep: ["egg", "apple", "hammer", "brick", "coin"] },
];

export interface Layout {
  tiles: boolean[][];
  /** Two ways across that share no tile. One passes every target, and the other is left for the way home. */
  ways: [Spot[], Spot[]];
  /** Tiles that must be sunk. */
  targets: Spot[];
  /** Tiles with something else on them, never on either way. */
  others: Spot[];
}

/** Which tiles exist, by row then column, and what goes where. Solvable by the way it is made. */
export function layTiles(rng: Rng, missing: number): Layout {
  const { targets, others } = CONFIG.wetFloor;
  const tiles = Array.from({ length: ROWS }, () => Array.from({ length: COLS }, () => rng() >= missing));
  const between = (min: number, max: number): number => min + Math.floor(rng() * (max - min + 1));
  const ways: [Spot[], Spot[]] = [[], []];
  // The two middle columns keep the ways apart, so brushing past one never spoils the other.
  const lanes = [between(0, 2), between(5, 7)];
  const straight = [true, true];
  for (let row = 0; row < ROWS; row++) {
    if (CHOKES.includes(row)) tiles[row]!.fill(false);
    lanes.forEach((from, side) => {
      // Between chokes a way wanders sideways, but never twice in a row, or it would run into itself.
      const to = CHOKES.includes(row) || !straight[side] ? from : side ? between(5, 7) : between(0, 2);
      straight[side] = to === from;
      const step = Math.sign(to - from) || 1;
      for (let col = from; col !== to + step; col += step) {
        tiles[row]![col] = true;
        ways[side]!.push([row, col]);
      }
      lanes[side] = to;
    });
  }
  // Either half may be the one to sink.
  if (rng() < 0.5) ways.reverse();
  // One target in each stretch between chokes, so all of the way out matters.
  const sunk = Array.from({ length: targets }, (_, i) => {
    const [from, to] = [i ? CHOKES[i - 1]! : -1, CHOKES[i] ?? ROWS];
    return pick(rng, ways[0].filter(([row]) => row > from && row < to));
  });
  const used = new Set([...ways[0], ...ways[1]].map(String));
  const free: Spot[] = [];
  for (let row = 0; row < ROWS; row++) {
    if (!CHOKES.includes(row)) for (let col = 0; col < COLS; col++) if (!used.has(String([row, col]))) free.push([row, col]);
  }
  const rest = shuffled(rng, free).slice(0, others);
  for (const [row, col] of rest) tiles[row]![col] = true;
  return { tiles, ways, targets: sunk, others: rest };
}

/** All on the near ledge, so nobody has to use up a tile before they know what to sink. */
const VALVES = [-5.2, -4.45, -3.7, -2.95, -2.2].map((x) => onNear(x, 0, 1.25)).reverse();
const LOCKERS = [2.2, 2.95, 3.7, 4.45, 5.2].map((x) => onNear(x, 0, 1.3)).reverse();
const MIRROR = onLeft(LEFT, 1.6);
/** What the pipes ask for, and how that reads. */
const FLOWS = [
  { clue: "Five pipes behind you. Open the driest first and the fullest last.", up: true },
  { clue: "Five pipes behind you. Open the fullest first and the driest last.", up: false },
] as const;

/** Five locker numbers, with no 2, because that looks like a 5 in a mirror. The first is right, the second is how it looks in the mirror, and the rest look a lot like both. */
export function pickLockers(rng: Rng): string[] {
  const [a, b, c] = shuffled(rng, [3, 4, 5, 6, 7, 9]) as [number, number, number];
  return [`${a}${b}`, `${b}${a}`, `${a}${c}`, `${c}${b}`, `${c}${a}`];
}

interface Tile {
  x: number;
  z: number;
  box: Box;
  mesh: Mesh;
  /** Seconds since it was first stepped on, or -1. */
  touched: number;
  fall: number;
  /** What stands on it, and whether it should be sunk. */
  mark: { mesh: Mesh; right: boolean; done: boolean } | null;
}

const wetFloor: FloorDef = {
  id: "wet-floor",
  number: 7,
  name: "Wet Floor",
  riddle: "You'll never take the same step twice.",
  accent: "#3a8fb7",
  keepsake: { picture: "bottle" },
  /** Drips, each a little further away. */
  air: { beat: 0.5, beats: 20, voice: "drop", notes: [[0, 24, 1], [2.5, 19, 1], [6, 26, 1], [7, 21, 1], [11.5, 24, 1], [13, 28, 1], [17, 19, 1]] },
  allows: ["bad-lights"],
  stage: 1,
  timeBonus: CONFIG.wetFloor.timeBonus,
  build(ctx) {
    const { scope, player, sound, riddleRng } = ctx;
    const { world } = scope;
    const c = CONFIG.wetFloor;
    const bounds = { minX: LEFT, maxX: -LEFT, maxZ: FAR + 4 };
    buildShell(scope, bounds, 3.6, { floor: "#cfc4a8", wall: "#7fb3b5", ceiling: "#e8e2d0", accent: "#3a8fb7", ground: "tiles" }, { from: NEAR, to: FAR, depth: c.depth });
    // Flags like the ones over a swimming pool, so you know when to turn around.
    for (const z of [5, 11, 17, 23]) garland(scope, [bounds.minX, z], [bounds.maxX, z], 3.4, ["#3a8fb7", "#fff8e6", "#d4553f", "#fff8e6"], 24);
    scope.box("deep", { minX: LEFT, maxX: -LEFT, minY: -c.depth - 0.2, maxY: -c.depth, minZ: NEAR, maxZ: FAR }, "#10151a");

    const tiles: Tile[] = [];
    const layout = layTiles(riddleRng, c.missing);
    const pile = pick(riddleRng, PILES);
    const shownPictures = [...shuffled(riddleRng, pile.sink).slice(0, c.targets), ...shuffled(riddleRng, pile.keep).slice(0, c.others)];
    const sheet = new PictureSheet(scope, shownPictures.map((picture) => ({ picture })), "", null);
    const marked = [...layout.targets, ...layout.others].map(String);
    layout.tiles.forEach((line, row) =>
      line.forEach((exists, col) => {
        if (!exists) return;
        const x = LEFT + (col + 0.5) * TILE;
        const z = NEAR + (row + 0.5) * TILE;
        const half = TILE / 2;
        const box: Box = { minX: x - half, maxX: x + half, minY: -0.2, maxY: 0, minZ: z - half, maxZ: z + half };
        const shown = { ...box, minX: box.minX + 0.03, maxX: box.maxX - 0.03, minZ: box.minZ + 0.03, maxZ: box.maxZ - 0.03 };
        const mesh = scope.box("tile", shown, (row + col) % 2 ? "#9fd0cf" : "#e9e2cd", { solid: false, moves: true });
        world.solids.add(box);
        scope.onDispose(() => world.solids.delete(box));
        const n = marked.indexOf(String([row, col]));
        const sign = n < 0 ? null : sheet.flat(n, { x, y: 0, z }, 0, c.markSize);
        if (sign) sign.billboardMode = Mesh.BILLBOARDMODE_Y;
        tiles.push({ x, z, box, mesh, touched: -1, fall: 0, mark: sign && { mesh: sign, right: n < c.targets, done: false } });
      }),
    );

    // Caution signs, for all the good they do.
    for (const x of [-3.6, 3.6]) {
      scope.box("sign", { minX: x - 0.3, maxX: x + 0.3, minY: 0, maxY: 0.8, minZ: 1.7, maxZ: 1.75 }, "#e8c63a");
      new TextPanel(scope, "caution", { width: 0.56, height: 0.4, at: { x, y: 0.55, z: 1.69 }, facing: 0, size: 0.24, background: "#e8c63a" })
        .set("CAUTION\nFLOOR", "#231f1c");
    }

    const cardSpots = [-5, -2.5, 0, 2.5, 5].map((x) => {
      shape(scope, "stand", { minX: x - 0.3, maxX: x + 0.3, minY: 0, maxY: 1.05, minZ: FAR + 2.7, maxZ: FAR + 3.3 }, "#a8895c");
      return { x, y: 1.3, z: FAR + 3 };
    });

    const lock = new GlassCase(ctx);
    hangPosters(scope, bounds, "#3a8fb7", [
      { wall: "right", along: 1.5, text: "Pool closed.\nThere was never\na pool." },
      { wall: "left", along: 29, text: "Dry in here.\nHow embarrassing." },
    ]);
    const motions = new Motions();

    // Five pipes, each with a wheel and a glass that shows how much water is in it.
    const levels = shuffled(riddleRng, VALVES.map((_, i) => i));
    const flow = pick(riddleRng, FLOWS);
    const wheels = VALVES.map((at, i) => {
      fixed(scope, at, [-0.09, 0.09, -1.25, 1.5, 0, 0.09], "#6f8f92");
      fixed(scope, at, [-0.17, 0.17, 0.28, 1.16, 0.09, 0.12], "#33474a");
      fixed(scope, at, [-0.13, 0.13, 0.32, 1.12, 0.12, 0.13], "#dfeeee", 0.35);
      const full = c.gauge.least + levels[i]! * c.gauge.step;
      fixed(scope, at, [-0.13, 0.13, 0.32, 0.32 + full, 0.13, 0.14], "#2f86c4", 0.45);
      return cluster(scope, at, [
        [[-0.2, 0.2, -0.03, 0.03, 0.12, 0.17], "#b0413a", 0.2], [[-0.03, 0.03, -0.2, 0.2, 0.12, 0.17], "#b0413a", 0.2], [[-0.06, 0.06, -0.06, 0.06, 0.1, 0.19], "#8a2f2a", 0.2],
      ], "valve");
    });
    const inOrder = levels.map((_, i) => i).sort((a, b) => (levels[a]! - levels[b]!) * (flow.up ? 1 : -1));
    const valves = new Order(ctx, inOrder, {
      places: VALVES, label: () => "Open the valve", lamp: [-0.36, 0.09],
      // An eighth of a turn, so an open one is a cross on its side.
      onPress: (i) => motions.move(wheels[i]!, [0, 0, 0], [0, 0, Math.PI / 4]),
      onWrong: () => wheels.forEach((wheel) => motions.move(wheel, [0, 0, 0], [0, 0, -Math.PI / 4])),
      wrong: "The pipes cough. Everything closes again.",
      onSolved: () => {
        fog.setEnabled(true);
        writing.setEnabled(true);
        trail.solve(0);
      },
    });

    // The mirror steams up, and somebody wrote on it from the other side.
    const numbers = pickLockers(riddleRng);
    fixed(scope, MIRROR, [-0.62, 0.62, -0.47, 0.47, 0, 0.03], "#d9b05a");
    fixed(scope, MIRROR, [-0.56, 0.56, -0.41, 0.41, 0.03, 0.035], "#9cc3c8", 0.3);
    const fog = loose(scope, MIRROR, [-0.56, 0.56, -0.41, 0.41, 0.035, 0.04], "#dbe9ea", 0.5, "fog");
    const writing = new PictureSheet(scope, [{ text: numbers[0]! }], "", null).flat(0, beside(MIRROR, 0, 0, 0.05), MIRROR.facing, 0.8, true);
    fog.setEnabled(false);
    writing.setEnabled(false);

    // Five lockers on the other side of the elevator.
    const doors = shuffled(riddleRng, numbers);
    const right = doors.indexOf(numbers[0]!);
    const plates = new PictureSheet(scope, doors.map((text) => ({ text })), "#3a8fb7");
    const lockers = LOCKERS.map((at, i) => {
      fixed(scope, at, [-0.35, 0.35, -1.3, 0.75, 0, 0.02], "#2b4a55");
      const slits = [0.62, 0.55, 0.48].map((y) => [[-0.2, 0.2, y - 0.015, y + 0.015, 0.08, 0.085], "#2b4a55"] as const);
      const door = cluster(scope, at, [[[-0.33, 0.33, -1.25, 0.72, 0.02, 0.08], i % 2 ? "#5b98a8" : "#4f8797", 0.08], ...slits], "locker");
      const plate = plates.flat(i, beside(at, 0, 0.16, 0.09), at.facing, 0.42);
      return carry(door, plate);
    });
    const inside = hiddenNote(scope, beside(LOCKERS[right]!, 0, 0.1, 0.02), 0.6, 0.8);
    const search = new PickOne(ctx, LOCKERS.map((at, i) => ({ spot: beside(at, 0, 0.16, 0.12), label: `Open locker ${doors[i]}` })), right, () => {
      shift(motions, LOCKERS[right]!, lockers[right]!, 0, -c.lockerDrops);
      inside.write(pile.riddle);
      sound.ding();
      trail.solve(1);
    }, "Locked. It belongs to somebody drier.");

    const left = (): number => tiles.filter(({ mark }) => mark?.right && !mark.done).length;

    const reset = (): void => {
      for (const tile of tiles) {
        tile.touched = -1;
        tile.fall = 0;
        tile.mesh.position.set(tile.x, -0.1, tile.z);
        tile.mesh.setEnabled(true);
        world.solids.add(tile.box);
        if (!tile.mark) continue;
        // Every picture comes back too, unless the case is already open.
        tile.mark.done = lock.open;
        tile.mark.mesh.setEnabled(!lock.open);
      }
    };

    const trail: Trail = new Trail([
      {
        where: "The wall left of the elevator. Open the valves in the clue's order. Each glass shows how full its pipe is.",
        clue: flow.clue,
        get usables() { return valves.usables; },
        get step() { return valves.step; },
        hints: ["The pipes are on the wall beside the elevator. Each has a water glass.", `Order them by water, ${flow.up ? "lowest" : "highest"} first.`, `Count from the left: ${inOrder.map((i) => i + 1).join(", ")}.`],
      },
      {
        where: "The steamy mirror on the left wall. Read it backward. Then open the locker with that number, right of the elevator.",
        clue: "The mirror remembers a locker. It has everything backward.", placed: true,
        note: "The pipes are open, and the mirror is all steam.",
        get usables() { return search.usables; },
        get step() { return search.step; },
        hints: ["The mirror hangs on the left wall. Read what's written in the steam.", "Mirrors turn numbers around. Which one comes first?", `Open locker ${numbers[0]}.`],
      },
      {
        where: "Four pictures on the tiles fit the riddle. Plan a way past all four that leaves another way home. Tiles drop.",
        clue: pile.riddle, note: `In the locker: ${pile.riddle}\nFour pictures. Step on them, and let them go down.`,
        // Three tiles do it, not one press.
        look: { spot: { x: 0, y: 0, z: NEAR }, see: () => open() },
        get hints() {
          const [a, b, c, d] = shownPictures.map(nameOf);
          return ["Step on whatever fits all of it, and let it go down.", `Two of them are the ${a} and the ${b}.`, `Sink the ${a}, the ${b}, the ${c} and the ${d}.`];
        },
      },
      {
        where: "The glass case is open. Go home over tiles you haven't used.",
        clue: "All gone. Take the card, and mind the way home.",
        hints: ["The case is open. Don't step on the tiles you used.", "There's always a second way home.", "Look for tiles nobody has touched."],
      },
    ]);
    const open = (): void => {
      lock.unlock();
      for (const { mark } of tiles) {
        if (!mark) continue;
        mark.done = true;
        mark.mesh.setEnabled(false);
      }
      trail.solve(2);
    };

    return follow(trail, {
      bounds,
      height: 3.6,
      cardSpots,
      layout,
      tiles,
      pile,
      lock,
      levels,
      flow,
      numbers,
      cardPlaced: (spot: Vec3) => lock.place(spot),
      outOfReach: () => lock.outOfReach(),
      ground: (x: number, z: number) =>
        z < NEAR || z > FAR || tiles.some(({ box }) => world.solids.has(box) && x > box.minX && x < box.maxX && z > box.minZ && z < box.maxZ),
      update(dt: number) {
        motions.update(dt);
        const body = player.box();
        for (const tile of tiles) {
          const { box, mesh } = tile;
          const on =
            tile.touched < 0 && player.grounded && Math.abs(body.minY) < 0.02 &&
            body.minX < box.maxX && body.maxX > box.minX && body.minZ < box.maxZ && body.maxZ > box.minZ;
          if (on) {
            tile.touched = 0;
            sound.crack();
          }
          // Brushing past a wrong one is free. Standing on it isn't.
          const { mark } = tile;
          if (mark && !mark.done && tile.touched >= 0) {
            const under = player.grounded && player.pos.x > box.minX && player.pos.x < box.maxX && player.pos.z > box.minZ && player.pos.z < box.maxZ;
            if (mark.right || under) {
              mark.done = true;
              if (!mark.right && !lock.open) {
                ctx.mistake();
                ctx.say("That one wanted to stay.");
              } else if (left() > 0) sound.flip();
              else if (!lock.open) {
                // This one still goes down with its tile.
                open();
                mark.mesh.setEnabled(true);
              }
            }
          }
          if (mark) mark.mesh.position.set(tile.x, mesh.position.y + 0.1 + c.markSize / 2, tile.z);
          if (tile.touched < 0) continue;
          tile.touched += dt;
          if (tile.touched < c.wobble) {
            mesh.position.y = -0.1 - c.wobbleSize * (1 + Math.sin(tile.touched * c.wobbleSpeed));
          } else {
            world.solids.delete(box);
            tile.fall += c.fallSpeed * dt;
            mesh.position.y -= tile.fall * dt;
            if (mesh.position.y < -c.depth) {
              mesh.setEnabled(false);
              mark?.mesh.setEnabled(false);
            }
          }
        }
        // Falling while protected costs nothing, but it still starts the crossing over.
        if (player.pos.y < c.fallen && !ctx.hit()) {
          player.place(0, 0, -0.1, 0);
          reset();
        }
      },
      onHit: reset,
    });
  },
};

export default wetFloor;
