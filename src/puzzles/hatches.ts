import { pick, type Rng } from "../core/rng";
import type { Keepsake } from "./keepsakes";

export interface Hatch {
  /** Which keepsakes its code comes from, by their places on the shelf. */
  readonly from: readonly number[];
  readonly code: readonly number[];
  /** What is written on it. */
  readonly rule: readonly string[];
}

export const CODE_LENGTH = 3;

const ORDERS: readonly { line: string; sort(numbers: readonly number[]): number[] }[] = [
  { line: "In the order you found them.", sort: (n) => [...n] },
  { line: "Last one first.", sort: (n) => [...n].reverse() },
  { line: "Smallest first.", sort: (n) => [...n].sort((a, b) => a - b) },
  { line: "Largest first.", sort: (n) => [...n].sort((a, b) => b - a) },
];

/** Three hatches in the elevator, each opened with the backs of the next three keepsakes, and each with a harder rule. */
export function makeHatches(rng: Rng, keepsakes: readonly Keepsake[]): Hatch[] {
  const hatches: Hatch[] = [];
  for (let which = 0; which < 3 && (which + 1) * CODE_LENGTH <= keepsakes.length; which++) {
    const from = Array.from({ length: CODE_LENGTH }, (_, i) => which * CODE_LENGTH + i);
    const numbers = from.map((i) => keepsakes[i]!.number);
    const order = pick(rng, ORDERS);
    const more = rng() < 0.5;
    const about = `The backs of keepsakes ${from[0]! + 1}, ${from[1]! + 1} and ${from[2]! + 1}.`;
    if (which === 0) hatches.push({ from, rule: [about, order.line], code: order.sort(numbers) });
    // From 2 to 8, so there is always room for one more or one less.
    else if (which === 1) hatches.push({ from, rule: [about, order.line, `Every number is ${more ? "one more" : "one less"} than it says.`], code: order.sort(numbers).map((n) => n + (more ? 1 : -1)) });
    else {
      const [a, b, c] = numbers as [number, number, number];
      hatches.push({
        from,
        rule: [about, "Add neighbors: first and second, second and third, third and first.", "Only the last digit of each counts."],
        code: [a + b, b + c, c + a].map((sum) => sum % 10),
      });
    }
  }
  return hatches;
}

/** Everything the hatches have no use for. The machine on the roof does. */
export function spareKeepsakes(keepsakes: readonly Keepsake[], hatches: readonly Hatch[]): readonly Keepsake[] {
  const wanted = new Set(hatches.flatMap(({ from }) => from));
  const spare = keepsakes.filter((_, i) => !wanted.has(i));
  return spare.length ? spare : keepsakes;
}
