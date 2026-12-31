import type { Rng } from "../core/rng";
import { shuffled } from "./card-choice";

/** Something true about where things stand in a row. */
export interface Fact<T> {
  readonly text: string;
  holds(at: (one: T) => number): boolean;
}

/** How each kind of fact is said. Leave one out and it is never used. */
export interface Sayings<T> {
  middle?(a: T): string;
  end?(a: T): string;
  before?(a: T, b: T): string;
  beside?(a: T, b: T): string;
  oneBetween?(a: T, b: T): string;
  apart?(a: T, b: T): string;
}

const permutations = <T>(items: readonly T[]): T[][] =>
  items.length < 2 ? [[...items]] : items.flatMap((item, i) => permutations([...items.slice(0, i), ...items.slice(i + 1)]).map((rest) => [item, ...rest]));

/** Every order that fits what was said. */
export const ordersThatFit = <T>(things: readonly T[], facts: readonly Fact<T>[]): T[][] =>
  permutations(things).filter((order) => facts.every((fact) => fact.holds((one) => order.indexOf(one))));

/** Just enough facts to be sure of this order, and nothing to spare. */
export function describeOrder<T>(rng: Rng, order: readonly T[], say: Sayings<T>): Fact<T>[] {
  const last = order.length - 1;
  const facts: Fact<T>[] = [];
  const add = (text: string | undefined, holds: Fact<T>["holds"]): void => void (text && facts.push({ text, holds }));
  // Not in the order they stand in, or how a fact is worded would give that away.
  const listed = shuffled(rng, order);
  listed.forEach((a, i) => {
    add(say.middle?.(a), (at) => at(a) > 0 && at(a) < last);
    add(say.end?.(a), (at) => at(a) === 0 || at(a) === last);
    for (const [j, b] of listed.entries()) {
      if (i === j) continue;
      add(say.before?.(a, b), (at) => at(a) < at(b));
      // The rest say the same thing both ways around.
      if (i > j) continue;
      add(say.beside?.(a, b), (at) => Math.abs(at(a) - at(b)) === 1);
      add(say.oneBetween?.(a, b), (at) => Math.abs(at(a) - at(b)) === 2);
      add(say.apart?.(a, b), (at) => Math.abs(at(a) - at(b)) !== 1);
    }
  });
  const really = (one: T): number => order.indexOf(one);
  let kept: Fact<T>[] = [];
  let left = permutations(order);
  for (const fact of shuffled(rng, facts.filter((one) => one.holds(really)))) {
    if (left.length === 1) break;
    const fewer = left.filter((one) => fact.holds((thing) => one.indexOf(thing)));
    if (fewer.length === left.length) continue;
    [kept, left] = [[...kept, fact], fewer];
  }
  // Anything the others already say goes.
  for (const fact of [...kept]) {
    const without = kept.filter((one) => one !== fact);
    if (ordersThatFit(order, without).length === 1) kept = without;
  }
  return kept;
}
