import { CONFIG } from "../../../src/config";
import longHallway from "../../../src/floors/long-hallway.floor";
import { secondsAt } from "../../../src/game/run";
import { drive, type Extra, type Plan } from "../drive";

/** Has worked out the trick: backward through the hall, forward everywhere else. */
export const play = (seed: string, spot: number, extra: Extra = {}) =>
  drive(longHallway, { seed, spot, seconds: secondsAt(12, longHallway), ...extra }, ({ h }) => {
    const { from, to } = CONFIG.hallway;
    return (): Plan => {
      const { z } = h.player.pos;
      const inside = z > from - 1 && z < to + 1;
      return { backward: inside, sprint: !inside };
    };
  });
