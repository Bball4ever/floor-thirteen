import { CONFIG } from "../../../src/config";
import { NavGrid } from "../../../src/core/nav";
import { sightBlocked } from "../../../src/core/physics";
import smallTalk from "../../../src/floors/small-talk.floor";
import type { FloorInstance } from "../../../src/floors/types";
import { secondsAt } from "../../../src/game/run";
import { drive, type Extra, type Plan } from "../drive";
import { makeGame } from "../harness";

export interface Coworker { x: number; z: number; yaw: number; talking: number; done: boolean; route: readonly (readonly [number, number])[]; next: number; pause: number }
export type Instance = FloorInstance & { coworkers: Coworker[] };
export const SECONDS = secondsAt(12, smallTalk);
export const C = CONFIG.smallTalk;

/** `sneaks` keeps out of the views it can see. */
export const play = (sneaks: boolean, sprint: boolean) => (seed: string, spot: number, extra: Extra = {}) =>
  drive<Instance>(smallTalk, { seed, spot, seconds: SECONDS, ...extra }, ({ h, floor }) => {
    let hiding = 0;
    return (): Plan => {
      if (!sneaks) return { sprint };
      const inView = (x: number, z: number, extra: number): boolean =>
        z > C.doorway - 0.3 &&
        floor.coworkers.some((one) => {
          const [dx, dz] = [x - one.x, z - one.z];
          const distance = Math.hypot(dx, dz);
          if (distance > C.sees + extra) return false;
          if (distance > C.tooClose + 0.3 && Math.cos(Math.atan2(dx, dz) - one.yaw) < Math.cos((C.halfAngle * Math.PI) / 180 + extra)) return false;
          return !sightBlocked({ x: one.x, y: C.eyeLine, z: one.z }, { x, y: C.eyeLine, z }, h.world);
        });
      const { x, z } = h.player.pos;
      const avoid = (cx: number, cz: number): boolean => inView(cx, cz, 0.25);
      // Nobody hides forever: after a couple of seconds they just walk for it.
      hiding = Math.max(0, hiding - 0.05);
      if (hiding > 2) return {};
      if (!avoid(x, z)) return { avoid, sprint, patient: true };
      hiding += 0.3;
      // About to be seen: get to the nearest spot that isn't watched.
      let best: { x: number; z: number } | undefined;
      let distance = 4;
      const grid = new NavGrid(floor.bounds, h.world.solids, 0.35);
      for (let cell = 0; cell < grid.size; cell++) {
        const to = grid.center(cell);
        const away = Math.hypot(to.x - x, to.z - z);
        if (grid.free[cell] && away < distance && !avoid(to.x, to.z)) [best, distance] = [to, away];
      }
      return best ? { goal: best } : {};
    };
  });

export function start() {
  const h = makeGame([smallTalk]);
  h.open();
  return { h, floor: h.game.instance as Instance };
}
