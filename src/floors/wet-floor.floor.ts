import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { CONFIG } from "../config";
import type { Box, Vec3 } from "../core/physics";
import { pick, type Rng } from "../core/rng";
import { TextPanel } from "../core/text-panel";
import type { Picture } from "../puzzles/art";
import { shuffled } from "../puzzles/card-choice";
import { GlassCase } from "../puzzles/case";
import { PictureSheet } from "../puzzles/pictures";
import { ClueHunt } from "../puzzles/clue-hunt";
import { nameOf } from "../puzzles/things";
import type { Place } from "./furniture";
import { buildShell } from "./kit";
import { shape } from "./shapes";
import type { FloorDef } from "./types";

const TILE = 1.5;
const COLS = 8;
const ROWS = 12;
const NEAR = 3;
const FAR = NEAR + ROWS * TILE;
const LEFT = (-COLS / 2) * TILE;
/** Rows with only two tiles, so each crossing uses one of them up. */
const CHOKES = [3, 7, 10];

type Spot = readonly [row: number, col: number];

/** What to sink. Everything in `sink` fits the riddle, and nothing in `keep` does. */
export const PILES: readonly { riddle: string; sink: readonly Picture[]; keep: readonly Picture[] }[] = [
  { riddle: "Everyone with a heartbeat gets a swim. Nobody else.", sink: ["crab", "frog", "fish", "giraffe", "ostrich"], keep: ["heart", "teddy", "bone", "balloon", "shoe"] },
  { riddle: "The sky fell down. Drop it a little further.", sink: ["moon", "star", "bolt"], keep: ["eye", "coin", "candle", "hat", "fish"] },
  { riddle: "The game is over. Let the pieces fall.", sink: ["king", "queen", "rook", "bishop", "knight", "pawn"], keep: ["coin", "book", "clock", "hat", "key"] },
  { riddle: "Keep whatever goes on a head or a nose. Sink the other clothes.", sink: ["shoe", "scarf", "tie", "slipper"], keep: ["hat", "glasses", "comb", "needle", "umbrella"] },
  { riddle: "The work is done. Drop your tools.", sink: ["hammer", "saw", "scissors", "ladder"], keep: ["teddy", "egg", "coin", "book", "balloon"] },
  { riddle: "Careful, sharp. Let go of anything that cuts or pokes.", sink: ["needle", "scissors", "saw"], keep: ["shoe", "egg", "hammer", "ladder", "balloon"] },
  { riddle: "This floor likes the dark. Sink every light.", sink: ["candle", "star", "bolt", "moon"], keep: ["eye", "clock", "hat", "glasses", "mug"] },
  { riddle: "The kitchen is closed. Sink the food, and leave the dishes.", sink: ["apple", "egg", "beans"], keep: ["bowl", "mug", "bottle", "basket", "candle"] },
  { riddle: "It has to have legs, and it has to be alive.", sink: ["crab", "frog", "giraffe", "ostrich"], keep: ["fish", "chair", "teddy", "ladder", "heart"] },
  { riddle: "Only what you could open and close again.", sink: ["book", "umbrella", "scissors"], keep: ["egg", "apple", "hammer", "brick", "coin"] },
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
const HIDING: readonly Place[] = [
  { piece: "bin", x: -5.5, z: 0.5 }, { piece: "plant", x: -3, z: 0.5 }, { piece: "crate", x: 3, z: 0.5, turn: 2 }, { piece: "cabinet", x: 5.5, z: 0.5, turn: 2 },
];
const JOKES = ["Pool closed. There was never a pool.", "Wet paint on the ceiling. Probably paint.", "Dry in here. How embarrassing."];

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
  keepsake: { picture: "bottle", memories: ["From where I could never go back the way I came.", "From where the ground had had enough of me.", "From where every step was the last one there."] },
  allows: ["bad-lights"],
  timeBonus: CONFIG.wetFloor.timeBonus,
  build(ctx) {
    const { scope, player, sound, riddleRng } = ctx;
    const { world } = scope;
    const c = CONFIG.wetFloor;
    const bounds = { minX: LEFT, maxX: -LEFT, maxZ: FAR + 4 };
    buildShell(scope, bounds, 3.6, { floor: "#cfc4a8", wall: "#7fb3b5", ceiling: "#e8e2d0", accent: "#3a8fb7", ground: "tiles" }, { from: NEAR, to: FAR, depth: c.depth });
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
    const hunt = new ClueHunt(ctx, HIDING, [`Today:\n${pile.riddle}`], JOKES, { spares: [`Yesterday:\n${pick(riddleRng, PILES.filter((one) => one !== pile)).riddle}`] });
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

    const instance = {
      bounds,
      height: 3.6,
      cardSpots,
      layout,
      tiles,
      pile,
      lock,
      hunt,
      get notebook() {
        return lock.open ? null : hunt.notebook;
      },
      get usables() {
        return lock.open ? [] : hunt.usables;
      },
      nextStep: () => hunt.step,
      get clue() {
        return lock.open ? "All gone. Mind the way home." : hunt.done ? "Step on the right ones, and let them go." : "Some of these want to sink. A note by the door says which.";
      },
      get hints() {
        if (lock.open) return ["There's always a second way home. Look for tiles nobody has touched."];
        if (!hunt.done) return hunt.hints;
        const [a, b, c] = shownPictures.map(nameOf);
        return ["Read every word of the note. Three of these fit all of it.", `One of them is the ${a}.`, `Sink the ${a}, the ${b} and the ${c}.`];
      },
      cardPlaced: (spot: Vec3) => lock.place(spot),
      outOfReach: () => lock.outOfReach(),
      ground: (x: number, z: number) =>
        z < NEAR || z > FAR || tiles.some(({ box }) => world.solids.has(box) && x > box.minX && x < box.maxX && z > box.minZ && z < box.maxZ),
      update(dt: number) {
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
                lock.unlock();
                for (const other of tiles) if (other !== tile) other.mark?.mesh.setEnabled(false);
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
    };
    return instance;
  },
};

export default wetFloor;
