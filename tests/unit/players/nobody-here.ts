import type { Stalker } from "../../../src/entities/stalker";
import nobodyHere from "../../../src/floors/nobody-here.floor";
import type { FloorInstance } from "../../../src/floors/types";
import { secondsAt } from "../../../src/game/run";
import type { ClueHunt } from "../../../src/puzzles/clue-hunt";
import type { Things } from "../../../src/puzzles/things";
import { drive, type Extra, type Plan } from "../drive";
import { makeGame } from "../harness";

export type Instance = FloorInstance & { hunt: ClueHunt; nobody: Stalker; things: Things; wish: string; poem: { words: string[]; riddles: string[] }; lock: { open: boolean }; prints: { prints: { mesh: { isEnabled(): boolean; position: { x: number; z: number } } }[] } };
export const SECONDS = secondsAt(12, nobodyHere);

/** `reads` works out what it wants. Otherwise it brings one thing after another and hopes. */
export const play = (reads: boolean) => (seed: string, spot: number, extra: Extra = {}) =>
  drive<Instance>(nobodyHere, { seed, spot, seconds: SECONDS, ...extra }, ({ h, floor, rng }) => {
    const untried = [...floor.things.all].sort(() => rng() - 0.5);
    let guess = untried.shift()!;
    let hits = 0;
    return (): Plan => {
      const { nobody, things, lock } = floor;
      const { x, z } = h.player.pos;
      if (lock.open) return {};
      const near = Math.hypot(nobody.x - x, nobody.z - z);
      if (!reads && !floor.hunt.done) return {};
      if (!reads) {
        if (h.pops.length > hits) guess = untried.shift() ?? guess;
        hits = h.pops.length;
        if (things.held === guess) return { goal: { x: nobody.x, z: nobody.z } };
        if (h.game.canUse(guess.usable)) guess.usable.use();
        return { goal: guess.usable.spot };
      }
      // With the right thing in hand, being caught is the whole idea.
      if (things.carrying === floor.wish) return { goal: { x: nobody.x, z: nobody.z } };
      const avoid = (cx: number, cz: number): boolean => Math.hypot(nobody.x - cx, nobody.z - cz) < 1.7;
      if (near > 2.2 || nobody.z === 21) return { avoid };
      // Too close: run a loop around it before going back to reading.
      const away = Math.atan2(x - nobody.x, z - nobody.z);
      const to = [0, 0.8, -0.8, 1.6, -1.6].map((turn) => ({ x: x + Math.sin(away + turn) * 4, z: z + Math.cos(away + turn) * 4 }))
        .find((at) => Math.abs(at.x) < 9 && at.z > 3.5 && at.z < 24);
      return { goal: to, avoid, sprint: true };
    };
  });

export function start(seed = "test") {
  const h = makeGame([nobodyHere], { seed });
  h.open();
  return { h, floor: h.game.instance as Instance };
}
