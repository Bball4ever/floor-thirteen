import { CONFIG } from "../../../src/config";
import type { Box } from "../../../src/core/physics";
import type { Stalker } from "../../../src/entities/stalker";
import quietPlease from "../../../src/floors/quiet-please.floor";
import type { FloorInstance, Usable } from "../../../src/floors/types";
import type { ClueHunt } from "../../../src/puzzles/clue-hunt";
import type { Tale } from "../../../src/puzzles/tales";
import type { Things } from "../../../src/puzzles/things";
import { secondsAt } from "../../../src/game/run";
import { drive, type Extra, type Plan } from "../drive";
import { makeGame } from "../harness";

export type Instance = FloorInstance & {
  noise: number; chasing: boolean; librarian: Stalker; piles: { box: Box; down: boolean }[];
  hunt: ClueHunt; lock: { open: boolean }; books: { tale: Tale; x: number; z: number; usable: Usable }[]; torn: Tale[]; asked: Tale[]; things: Things;
  dials: { value: number | null; usable: Usable }[]; stage: { pulled: Tale[]; pagesBack: boolean; thingsBack: boolean };
  secret: { mesh: { position: { x: number } }; open: number }[];
};
export const SECONDS = secondsAt(12, quietPlease);
export const C = CONFIG.library;

/** Sprints until the meter reaches `limit`, and avoids piles unless `barges`. */
export const play = (limit: number, barges: boolean) => (seed: string, spot: number, extra: Extra = {}) =>
  drive<Instance>(quietPlease, { seed, spot, seconds: SECONDS, ...extra }, ({ floor, rng }) => {
    // Everyone judges the meter a little differently.
    const mine = limit * (0.8 + rng() * 0.4);
    let resting = false;
    return (): Plan => {
      if (floor.noise > mine) resting = true;
      if (floor.noise < mine / 2) resting = false;
      return {
        sprint: limit > 0 && (!resting || floor.chasing),
        avoid: (x, z) =>
          !barges && floor.piles.some(({ box, down }) => !down && Math.abs(x - (box.minX + box.maxX) / 2) < 0.8 && Math.abs(z - (box.minZ + box.maxZ) / 2) < 0.8),
      };
    };
  });

export function start() {
  const h = makeGame([quietPlease]);
  h.open();
  return { h, floor: h.game.instance as Instance };
}
