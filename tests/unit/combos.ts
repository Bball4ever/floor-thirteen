import { expect, it } from "vitest";
import { FLOORS } from "../../src/floors";
import { RULES } from "../../src/rules";
import type { RuleId, StackedRule } from "../../src/rules/types";
import { makeGame } from "./harness";
import { CAREFUL } from "./players";

/** Every set of one or two rules a floor may get. */
function combos(ids: readonly RuleId[]): StackedRule[][] {
  const rules = ids.map((id): StackedRule => RULES.find((one) => one.id === id)!);
  return [...rules.map((one) => [one]), ...rules.flatMap((a, i) => rules.slice(i + 1).map((b) => [a, b]))];
}
export const ALL = FLOORS.filter((floor) => !floor.debugOnly).flatMap((floor) => combos(floor.allows).map((rules) => [`${floor.name} + ${rules.map((r) => r.name).join(" + ")}`, floor, rules] as const));

// Bad Lights changes what you see, not what can happen, so the other rules stand in for it here.
const RISKY = ALL.filter(([, , rules]) => rules.every((one) => one.id !== "bad-lights"));
/** Split over several files, because files run side by side. */
export function checkBalance(part: number, parts: number): void {
  it.each(RISKY.filter((_, i) => i % parts === part))("%s can be cleared by a careful player on the shortest clock", (_name, floor, rules) => {
    const spots = makeGame([floor]).game.instance.cardSpots.length;
    // The hardest pair is cleared about 84% of the time, so it needs more runs to tell bad luck from a real change.
    const runs = floor.id === "upside-down" && rules.length === 2 ? 100 : 25;
    let wins = 0;
    for (let i = 0; i < runs; i++) wins += Number(CAREFUL[floor.id]!(`stacked-${i}`, i % spots, { rules }).cleared);
    expect(wins / runs).toBeGreaterThanOrEqual(0.7);
  }, 60_000);
}
