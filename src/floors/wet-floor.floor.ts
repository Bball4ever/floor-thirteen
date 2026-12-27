import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import { CONFIG } from "../config";
import type { Box, Vec3 } from "../core/physics";
import type { Rng } from "../core/rng";
import { TextPanel } from "../core/text-panel";
import { CardChoice, shuffled } from "../puzzles/card-choice";
import { PictureSheet } from "../puzzles/pictures";
import { buildShell, hangPosters } from "./kit";
import type { Decoy, FloorDef } from "./types";

const TILE = 1.5;
const COLS = 8;
const ROWS = 12;
const NEAR = 3;
const FAR = NEAR + ROWS * TILE;
const LEFT = (-COLS / 2) * TILE;
/** Rows with only two tiles, so each crossing uses one of them up. */
const CHOKES = [3, 7, 10];

/**
 * Which tiles exist, by row then column. Two routes that share no tile always do:
 * one in the left half and one in the right.
 */
export function layTiles(rng: Rng, missing: number): boolean[][] {
  const tiles = Array.from({ length: ROWS }, () => Array.from({ length: COLS }, () => rng() >= missing));
  const between = (min: number, max: number): number => min + Math.floor(rng() * (max - min + 1));
  const lanes = [between(0, 2), between(5, 7)];
  for (let row = 0; row < ROWS; row++) {
    const choke = CHOKES.includes(row);
    if (choke) tiles[row]!.fill(false);
    lanes.forEach((from, side) => {
      // The row before a choke is where a route shifts across to its next tile.
      const to = CHOKES.includes(row + 1) ? (side ? between(5, 7) : between(0, 2)) : from;
      for (let col = Math.min(from, to); col <= Math.max(from, to); col++) tiles[row]![col] = true;
      lanes[side] = to;
    });
  }
  return tiles;
}

interface Tile {
  x: number;
  z: number;
  box: Box;
  mesh: Mesh;
  /** Seconds since it was first stepped on, or -1. */
  touched: number;
  fall: number;
}

const wetFloor: FloorDef = {
  id: "wet-floor",
  number: 7,
  name: "Wet Floor",
  riddle: "You'll never take the same step twice.",
  accent: "#3a8fb7",
  allows: ["bad-lights"],
  timeBonus: CONFIG.puzzle.think,
  build(ctx) {
    const { scope, player, rng, sound, riddleRng } = ctx;
    const { world } = scope;
    const c = CONFIG.wetFloor;
    const bounds = { minX: LEFT, maxX: -LEFT, maxZ: FAR + 4 };
    buildShell(scope, bounds, 3.6, { floor: "#cfc4a8", wall: "#7fb3b5", ceiling: "#e8e2d0", accent: "#3a8fb7", ground: "tiles" }, { from: NEAR, to: FAR, depth: c.depth });
    hangPosters(scope, bounds, "#3a8fb7", [
      { wall: "door", along: -2.7, text: "Pool closed.\nThere was never a pool." },
      { wall: "door", along: 2.7, text: "Wet paint on the ceiling.\nProbably paint." },
    ]);
    scope.box("deep", { minX: LEFT, maxX: -LEFT, minY: -c.depth - 0.2, maxY: -c.depth, minZ: NEAR, maxZ: FAR }, "#10151a");

    const tiles: Tile[] = [];
    layTiles(rng, c.missing).forEach((line, row) =>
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
        tiles.push({ x, z, box, mesh, touched: -1, fall: 0 });
      }),
    );

    // Caution signs, for all the good they do.
    for (const x of [-3.6, 3.6]) {
      scope.box("sign", { minX: x - 0.3, maxX: x + 0.3, minY: 0, maxY: 0.8, minZ: 1.7, maxZ: 1.75 }, "#e8c63a");
      new TextPanel(scope, "caution", { width: 0.56, height: 0.4, at: { x, y: 0.55, z: 1.69 }, facing: 0, size: 0.24, background: "#e8c63a" })
        .set("CAUTION\nFLOOR", "#231f1c");
    }

    const cardSpots = [-5, -2.5, 0, 2.5, 5].map((x) => {
      scope.box("stand", { minX: x - 0.3, maxX: x + 0.3, minY: 0, maxY: 1.05, minZ: FAR + 2.7, maxZ: FAR + 3.3 }, "#a8895c");
      return { x, y: 1.3, z: FAR + 3 };
    });

    const choice = new CardChoice(scope, "#3a8fb7", cardSpots, shuffled(riddleRng, c.fish.counts), (count) => ({ text: String(count) }));
    // Painted along both walls. Which way each one swims is settled once the card has its place.
    const sheet = new PictureSheet(scope, [{ picture: "fish" }], "#3a8fb7");
    const fish = Array.from({ length: c.fish.total }, (_, i) => {
      const side = i % 2 ? 1 : -1;
      const z = NEAR + 1 + ((i >> 1) + riddleRng() * 0.4) * ((FAR - NEAR - 2) / (c.fish.total / 2));
      const at = { x: side * (-LEFT - 0.02), y: 1.3 + riddleRng() * 0.9, z };
      return { mesh: sheet.flat(0, at, (side * Math.PI) / 2, c.fish.size), side, home: false };
    });
    const swim = (): void => {
      shuffled(riddleRng, fish).forEach((one, i) => {
        one.home = i < choice.item;
        // The picture faces left, which is toward the elevator only on the left wall.
        one.mesh.scaling.x = one.home === one.side < 0 ? 1 : -1;
      });
    };

    const reset = (): void => {
      for (const tile of tiles) {
        tile.touched = -1;
        tile.fall = 0;
        tile.mesh.position.set(tile.x, -0.1, tile.z);
        tile.mesh.setEnabled(true);
        world.solids.add(tile.box);
      }
    };

    const instance = {
      bounds,
      height: 3.6,
      cardSpots,
      choice,
      fish,
      clue: "Only some of the fish are taking the elevator. Count them.",
      cardPlaced: (spot: Vec3): void => {
        choice.place(spot);
        swim();
      },
      get decoys() {
        return choice.decoys;
      },
      onDecoy: (decoy: Decoy) => choice.take(decoy),
      alsoGlow: choice.cards,

      ground: (x: number, z: number) =>
        z < NEAR || z > FAR || tiles.some(({ box }) => world.solids.has(box) && x > box.minX && x < box.maxX && z > box.minZ && z < box.maxZ),
      update(dt: number) {
        choice.update(dt);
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
          if (tile.touched < 0) continue;
          tile.touched += dt;
          if (tile.touched < c.wobble) {
            mesh.position.y = -0.1 - c.wobbleSize * (1 + Math.sin(tile.touched * c.wobbleSpeed));
          } else {
            world.solids.delete(box);
            tile.fall += c.fallSpeed * dt;
            mesh.position.y -= tile.fall * dt;
            if (mesh.position.y < -c.depth) mesh.setEnabled(false);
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
