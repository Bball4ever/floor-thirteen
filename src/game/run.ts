import { CONFIG } from "../config";
import { makeRng, pick, type Rng } from "../core/rng";
import type { FloorDef } from "../floors/types";
import type { StackedRule } from "../rules/types";
import type { Mode } from "./difficulty";

export interface Stop {
  floor: FloorDef;
  seconds: number;
  /** Added on top of the floor. */
  rules: readonly StackedRule[];
  /** The player used a perk to go past it. It stays skipped for the rest of the run. */
  skipped?: boolean;
}

/** Starting time for a floor at this place in the run, counting from 1. */
export function secondsAt(position: number, floor: FloorDef, rules: readonly StackedRule[] = [], mode: Mode = CONFIG.difficulty.normal): number {
  if (floor.final) return CONFIG.run.finalSeconds + mode.extraSeconds;
  return CONFIG.run.tiers[tierAt(position)]!.seconds + mode.extraSeconds + (floor.timeBonus ?? 0) + (rules.length ? (floor.stackedBonus ?? 0) : 0);
}

/** Which stretch of the run this is, counting from 0. */
function tierAt(position: number): number {
  const { tiers } = CONFIG.run;
  const at = tiers.findIndex((t) => position <= t.upTo);
  return at < 0 ? tiers.length - 1 : at;
}

/** Extra rules for a floor at this place in the run. Only ones the floor allows, so some get fewer or none. */
function pickRules(rng: Rng, position: number, floor: FloorDef, rules: readonly StackedRule[], mode: Mode): StackedRule[] {
  const { least, most } = mode.rules[tierAt(position)]!;
  const left = rules.filter((rule) => floor.allows.includes(rule.id));
  const picked: StackedRule[] = [];
  for (let wanted = least + Math.floor(rng() * (most - least + 1)); wanted > 0 && left.length; wanted--) {
    picked.push(...left.splice(Math.floor(rng() * left.length), 1));
  }
  return picked;
}

/** The floor's riddle with a line for each added rule. Never more than three lines. */
export function riddleFor({ floor, rules }: Pick<Stop, "floor" | "rules">): string {
  const own = rules.length > 1 ? floor.riddle.replaceAll("\n", " ") : floor.riddle;
  return [own, ...rules.map((rule) => rule.line)].join("\n");
}

/**
 * The whole run, decided up front from its seed. No floor repeats.
 * A floor with `earliest` waits until then, unless so few floors exist that nothing else is left.
 */
export function planRun(seed: string, floors: readonly FloorDef[], rules: readonly StackedRule[] = [], mode: Mode = CONFIG.difficulty.normal): Stop[] {
  const finished = floors.filter((floor) => !floor.debugOnly && !floor.final);
  const left = finished.length ? [...finished] : floors.filter((floor) => !floor.final);
  const rng = makeRng(`${seed}/order`);
  // Its own dice, so new rules never change the order of floors.
  const ruleRng = makeRng(`${seed}/rules`);
  const stops: Stop[] = [];
  while (left.length && stops.length < CONFIG.run.floors) {
    const position = stops.length + 1;
    const allowed = left.filter((floor) => (floor.earliest ?? 1) <= position);
    const floor = pick(rng, allowed.length ? allowed : left);
    left.splice(left.indexOf(floor), 1);
    const added = pickRules(ruleRng, position, floor, rules, mode);
    stops.push({ floor, seconds: secondsAt(position, floor, added, mode), rules: added });
  }
  // Floor 13 always waits at the end.
  for (const floor of floors) if (floor.final) stops.push({ floor, seconds: secondsAt(stops.length + 1, floor, [], mode), rules: [] });
  return stops;
}
