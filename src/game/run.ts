import { CONFIG } from "../config";
import { makeRng, pick } from "../core/rng";
import type { FloorDef } from "../floors/types";

export interface Stop {
  floor: FloorDef;
  seconds: number;
}

/** Starting time for a floor at this place in the run, counting from 1. */
export function secondsAt(position: number, floor: FloorDef): number {
  const tier = CONFIG.run.tiers.find((t) => position <= t.upTo) ?? CONFIG.run.tiers.at(-1)!;
  return tier.seconds + (floor.timeBonus ?? 0);
}

/**
 * The whole run, decided up front from its seed. No floor repeats.
 * A floor with `earliest` waits until then, unless so few floors exist that nothing else is left.
 */
export function planRun(seed: string, floors: readonly FloorDef[]): Stop[] {
  const finished = floors.filter((floor) => !floor.debugOnly);
  const left = finished.length ? [...finished] : [...floors];
  const rng = makeRng(`${seed}/order`);
  const stops: Stop[] = [];
  while (left.length && stops.length < CONFIG.run.floors) {
    const position = stops.length + 1;
    const allowed = left.filter((floor) => (floor.earliest ?? 1) <= position);
    const floor = pick(rng, allowed.length ? allowed : left);
    left.splice(left.indexOf(floor), 1);
    stops.push({ floor, seconds: secondsAt(position, floor) });
  }
  return stops;
}
