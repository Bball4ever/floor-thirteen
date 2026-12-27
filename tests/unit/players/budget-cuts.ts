import { CONFIG } from "../../../src/config";
import budgetCuts, { PRINT } from "../../../src/floors/budget-cuts.floor";
import type { FloorInstance } from "../../../src/floors/types";
import { secondsAt } from "../../../src/game/run";
import { drive, type Extra, type Plan } from "../drive";
import { makeGame } from "../harness";

export type Instance = FloorInstance & {
  chairs: { x: number; z: number; hunting: boolean; huntedFor: number }[];
  cups: { x: number; z: number; gone: number }[];
};
export const SECONDS = secondsAt(12, budgetCuts);
export const C = CONFIG.budget;

/** `drinks` tops up along the way and keeps clear of chairs. Otherwise it only looks for a cup when it has to. */
export const play = (drinks: boolean) => (seed: string, spot: number, extra: Extra = {}) =>
  drive<Instance>(budgetCuts, { seed, spot, seconds: SECONDS, ...extra }, ({ h, floor, rng }) => {
    const taste = 0.55 + rng() * 0.25;
    // The sum has to be read before the number means anything.
    let reading = 1.5 + rng() * 2;
    return (): Plan => {
      const { x, z } = h.player.pos;
      const { size } = h.player;
      const small = size < C.stepSize + 0.1;
      const avoid = drinks && small ? (cx: number, cz: number) => floor.chairs.some((chair) => Math.hypot(chair.x - cx, chair.z - cz) < 1.5) : undefined;
      const { cardSpot, hasCard } = h.game;
      const print = [...PRINT].sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z)).find((at) => z < at.z);
      if (reading > 0 && print) {
        const at = { x: print.x, z: print.z - 1 };
        if (Math.hypot(at.x - x, at.z - z) > 0.7) return { goal: at, sprint: true, patient: true };
        if (size < C.print.clear) reading -= 0.25;
        return { wait: true };
      }
      const near = (cup: { x: number; z: number }): number => Math.hypot(cup.x - x, cup.z - z);
      const cup = floor.cups.filter((c) => c.gone === 0).sort((a, b) => near(a) - near(b))[0];
      const needsCup = !hasCard && size < C.cardSize + 0.12 && Math.hypot(cardSpot.x - x, cardSpot.z - z) < 7;
      const detour = drinks && size < taste && cup && near(cup) < 3.5;
      if (cup && (needsCup || detour)) return { goal: cup, avoid, sprint: true, patient: true };
      return { avoid, sprint: true, patient: true };
    };
  });

export function start() {
  const h = makeGame([budgetCuts]);
  h.open();
  return { h, floor: h.game.instance as Instance };
}
