import longHallway, { type WalkName } from "../../../src/floors/long-hallway.floor";
import type { FloorInstance } from "../../../src/floors/types";
import { secondsAt } from "../../../src/game/run";
import { drive, type Extra, type Plan } from "../drive";

export type Instance = FloorInstance & { rooms: string[]; counted: number; lock: { open: boolean }; stretches: { from: number; to: number; name: WalkName; shown: readonly WalkName[]; sliding: { mesh: { position: { z: number } } }[] }[] };

/** What someone who has understood each picture does. */
export const MOVES: Record<WalkName, Plan> = {
  rower: { turn: Math.PI },
  crab: { turn: Math.PI / 2 },
  frog: { turn: 0, jump: true },
  giraffe: { turn: 0, pitch: -1.2 },
  ostrich: { turn: 0, pitch: 1.2 },
};

/** Stops to read each gate, tries the wrong thing now and then, and remembers it all on the way home. */
export const play = (seed: string, spot: number, extra: Extra = {}) =>
  drive<Instance>(longHallway, { seed, spot, seconds: secondsAt(12, longHallway), ...extra }, ({ h, floor, rng }) => {
    const known = new Set<WalkName>();
    let think = 2 + rng() * 2;
    return (): Plan => {
      const { z } = h.player.pos;
      const next = floor.stretches.find(({ from, to }) => z > from - 0.8 && z < to + 0.8);
      // Whatever comes next is always past the gate in front of them.
      if (!next) return { sprint: true };
      if (known.has(next.name)) return MOVES[next.name];
      think -= 0.25;
      if (think > 0) return { wait: true };
      known.add(next.name);
      think = 2 + rng() * 2 + (rng() < 0.3 ? 4 : 0);
      return MOVES[next.name];
    };
  });
