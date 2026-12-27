import { CONFIG } from "../config";
import { makeRng, pick } from "../core/rng";
import type { FloorDef } from "../floors/types";
import type { StackedRule } from "../rules/types";
import type { Mode } from "./difficulty";

export interface Stop {
  floor: FloorDef;
  seconds: number;
  /** Added on top of the floor. Always empty in a run: only the debug menu adds any. */
  rules: readonly StackedRule[];
  /** The player used a perk to go past it. It stays skipped for the rest of the run. */
  skipped?: boolean;
}

/** Starting time for a floor at this place in the run, counting from 1. */
export function secondsAt(position: number, floor: FloorDef, rules: readonly StackedRule[] = [], mode: Mode = CONFIG.difficulty.normal): number {
  if (floor.final) return CONFIG.run.finalSeconds + mode.extraSeconds;
  const { tiers } = CONFIG.run;
  const tier = tiers.find((t) => position <= t.upTo) ?? tiers.at(-1)!;
  return tier.seconds + mode.extraSeconds + (floor.timeBonus ?? 0) + (rules.length ? (floor.stackedBonus ?? 0) : 0);
}

/** The floor's riddle with a line for each added rule. Never more than three lines. */
export function riddleFor({ floor, rules }: Pick<Stop, "floor" | "rules">): string {
  const own = rules.length > 1 ? floor.riddle.replaceAll("\n", " ") : floor.riddle;
  return [own, ...rules.map((rule) => rule.line)].join("\n");
}

/**
 * The whole run, decided up front from its seed. No floor repeats, and each has only its own rule.
 * A floor with `earliest` waits until then, unless so few floors exist that nothing else is left.
 */
export function planRun(seed: string, floors: readonly FloorDef[], mode: Mode = CONFIG.difficulty.normal): Stop[] {
  const finished = floors.filter((floor) => !floor.debugOnly && !floor.final);
  const left = finished.length ? [...finished] : floors.filter((floor) => !floor.final);
  const rng = makeRng(`${seed}/order`);
  const stops: Stop[] = [];
  while (left.length && stops.length < CONFIG.run.floors) {
    const position = stops.length + 1;
    const allowed = left.filter((floor) => (floor.earliest ?? 1) <= position);
    const floor = pick(rng, allowed.length ? allowed : left);
    left.splice(left.indexOf(floor), 1);
    stops.push({ floor, seconds: secondsAt(position, floor, [], mode), rules: [] });
  }
  // Floor 13 always waits at the end.
  for (const floor of floors) if (floor.final) stops.push({ floor, seconds: secondsAt(stops.length + 1, floor, [], mode), rules: [] });
  return stops;
}
