import { CONFIG } from "../../../src/config";
import { sightBlocked } from "../../../src/core/physics";
import type { Copycat } from "../../../src/entities/copycat";
import type { Mannequins } from "../../../src/entities/mannequins";
import type { Librarian } from "../../../src/entities/librarian";
import type { MotionSensor } from "../../../src/entities/motion-sensor";
import type { Shrinking } from "../../../src/entities/shrinking";
import type { Padlock } from "../../../src/puzzles/padlock";
import type { Shutter } from "../../../src/entities/shutters";
import type { Stalker } from "../../../src/entities/stalker";
import floor13 from "../../../src/floors/floor-13.floor";
import type { Finale } from "../../../src/floors/finale";
import type { FloorInstance } from "../../../src/floors/types";
import { makeRng } from "../../../src/core/rng";
import { drive, type Plan } from "../drive";
import { mayMisread } from "../reading";

type Pair = { name: string; rules: { line: string }[] };
export type Instance = FloorInstance & {
  crowd: Mannequins; copy: Copycat; sensor: MotionSensor; shapes: Stalker[]; doors: Shutter[];
  padlock: Padlock; finale: Finale; librarian: Librarian; shrinking: Shrinking; pairs: Pair[]; stage: number; now: Pair | undefined; wait: number;
};
const WALLS = [12.6, 26.2];

export interface Style {
  sprint: boolean;
  /** Knows to stand still at a shut door, and to keep clear of whatever is about. */
  minds: boolean;
  /** How far away it notices a keycard. */
  sees: number;
}

/** Has to find the cards first, going from stand to stand like a person would. */
export const play = ({ sprint, minds, sees }: Style) => (seed: string, seconds: number = CONFIG.run.finalSeconds) =>
  drive<Instance>(floor13, { seed, seconds }, (state) => {
    const { h, floor, rng } = state;
    const { game, player } = h;
    const checked = new Set<object>();
    const seen = new Set<object>();
    let goAt = 0;
    let cup: Shrinking["cups"][number] | undefined;
    // The first riddle's mistake is counted before the floor starts. Every later one can be misread too.
    let solved = 0;
    const misreads = makeRng(`misread-later/${seed}`);
    const decide = (): Plan => {
      const { x, z } = player.pos;
      const held = game.cards.filter((card) => card.taken).length;
      if (held > solved) {
        solved = held;
        mayMisread(h, misreads);
      }
      const eye = player.eye();
      const visible = (at: { x: number; y: number; z: number }): boolean =>
        Math.hypot(at.x - x, at.z - z) < sees && !sightBlocked(eye, { x: at.x, y: at.y + 0.15, z: at.z }, h.world);
      const open = (spot: { x: number; y: number; z: number }): boolean => !floor.finale.shut(spot);
      for (const card of game.cards) if (open(card.spot) && visible(card.spot)) seen.add(card);
      for (const spot of floor.cardSpots) if (open(spot) && visible(spot)) checked.add(spot);
      const away = (at: { x: number; z: number }): number => Math.hypot(at.x - x, at.z - z);
      const found = game.cards.filter((card) => !card.taken && seen.has(card)).sort((a, b) => away(a.spot) - away(b.spot))[0];
      // The harness looks at the first card left, so put the one it is going for first.
      if (found) game.cards.sort((a, b) => Number(b === found) - Number(a === found));
      const unseen = [...floor.cardSpots].filter((spot) => open(spot) && !checked.has(spot)).sort((a, b) => away(a) - away(b))[0];
      // The next puzzle comes first, and there is no card out in the open until it is solved.
      const step = floor.nextStep!()?.spot;
      const target = game.hasCard ? { x: 0, z: 0.25 } : (step ?? found?.spot ?? unseen ?? game.cardSpot);

      const shapes = floor.shapes.filter((shape) => shape.mesh.isEnabled());
      const avoid = minds && shapes.length ? (cx: number, cz: number): boolean => shapes.some((shape) => Math.hypot(shape.x - cx, shape.z - cz) < 1.1) : undefined;
      // Small people are slow and can't reach the cards. Coffee fixes both.
      const drinks = minds && floor.now?.name.includes("shrinking") && player.size < (away(target) < 6 && !game.hasCard ? 0.75 : 0.6);
      // Sticks with the cup it chose. Two that are equally close would otherwise keep it walking back and forth.
      if (!drinks || cup?.gone) cup = undefined;
      if (drinks) cup ??= floor.shrinking.cups.filter((one) => one.gone === 0).sort((a, b) => away(a) - away(b))[0];
      // Not worth the walk after all. Another one may be back by now.
      if (cup && away(cup) >= 14) cup = undefined;
      if (cup) return { goal: cup, avoid, sprint };

      const wall = WALLS.filter((at) => (z < at) !== (target.z < at)).sort((a, b) => Math.abs(a - z) - Math.abs(b - z))[0];
      if (wall !== undefined && floor.doors.some((door) => !door.open)) {
        const by = (door: Shutter): number => Math.hypot(door.x - x, wall - z) + Math.hypot(door.x - target.x, wall - target.z);
        const door = floor.doors.filter((one) => one.z === wall).sort((a, b) => by(a) - by(b))[0]!;
        const side = z < wall ? -1 : 1;
        if (!door.open) {
          const waitAt = { x: door.x, z: wall + side };
          goAt = 0;
          // Someone who doesn't get it paces in front of the door.
          if (Math.hypot(waitAt.x - x, waitAt.z - z) < 0.5) return minds ? { wait: true } : { goal: { x: door.x + (rng() - 0.5) * 5, z: wall + side * 2 } };
          return { goal: waitAt, avoid, sprint };
        }
        goAt ||= state.time + 0.3 * rng();
        return state.time < goAt ? { wait: true } : { goal: { x: door.x, z: wall - side * 1.5 }, avoid, sprint };
      }
      return { goal: game.hasCard || found || step ? undefined : target, avoid, sprint };
    };
    return () => ({ ...decide(), oblivious: !minds });
  });
