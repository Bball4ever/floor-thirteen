import { expect, it } from "vitest";
import { makeRng } from "../../src/core/rng";
import { loops, makeTeaser, TEASER_KINDS } from "../../src/puzzles/teasers";

const numbers = (text: string): number[] => (text.match(/\d+/g) ?? []).map(Number);
const gaps = (row: readonly number[]): number[] => row.slice(1).map((n, i) => n - row[i]!);
const letter = (one: string): number => one.charCodeAt(0) - 64;

/** Works each one out again, from the question alone. */
const SOLVE: Record<string, (question: string) => number> = {
  steps: (q) => {
    const row = numbers(q);
    const by = gaps(row);
    expect(gaps(by).every((one) => one === 1)).toBe(true);
    return row.at(-1)! + by.at(-1)! + 1;
  },
  braid: (q) => {
    const [a, , b, , c] = numbers(q) as [number, number, number, number, number];
    expect(c - b).toBe(b - a);
    return c + (b - a);
  },
  family: (q) => {
    const row = numbers(q);
    for (let i = 2; i < row.length; i++) expect(row[i]).toBe(row[i - 1]! + row[i - 2]!);
    return row.at(-1)! + row.at(-2)!;
  },
  almost: (q) => {
    const by = gaps(numbers(q));
    for (let i = 1; i < by.length; i++) expect(by[i]).toBe(by[i - 1]! * 2);
    return numbers(q).at(-1)! + by.at(-1)! * 2;
  },
  spelling: (q) => q.match(/so (\w+)/)![1]!.length,
  alphabet: (q) => {
    const [a, b, c, d] = q.match(/\b[A-Z]\b/g)!.map(letter) as [number, number, number, number];
    expect(numbers(q)[0]).toBe(a + b);
    return c + d;
  },
  midnight: (q) => {
    const [a, b, sum, c, d] = numbers(q) as [number, number, number, number, number];
    expect(((a + b) % 12 || 12)).toBe(sum);
    return (c + d) % 12 || 12;
  },
  loops: (q) => loops(q.match(/so (\d+)/)![1]!),
  hats: (q) => {
    const [many, cost, both] = numbers(q) as [number, number, number];
    return both - cost / many;
  },
  handshakes: (q) => Array.from({ length: numbers(q)[0]! }, (_, i) => i).reduce((a, b) => a + b),
  floors: (q) => {
    const [each, from, to] = numbers(q) as [number, number, number];
    return each * (to - from);
  },
  drawer: (q) => numbers(q)[0]! + 1,
};

it("counts the loops in a number", () => {
  expect(["8", "0", "17", "689"].map(loops)).toEqual([2, 1, 0, 4]);
});

it.each(TEASER_KINDS)("the %s question has one right answer among four, and is short", (kind) => {
  const asked = new Set<string>();
  for (let i = 0; i < 200; i++) {
    const { question, answer, choices } = makeTeaser(makeRng(`${kind}-${i}`), kind);
    expect(SOLVE[kind]!(question), question).toBe(answer);
    expect(new Set(choices).size, question).toBe(4);
    expect(choices).toContain(answer);
    expect(choices.every((one) => one >= 0 && Number.isInteger(one))).toBe(true);
    expect(question.split(" ").length, question).toBeLessThan(16);
    asked.add(question);
  }
  expect(asked.size).toBeGreaterThan(3);
});

it("every kind turns up", () => {
  const rng = makeRng("kinds");
  expect(new Set(Array.from({ length: 300 }, () => makeTeaser(rng).kind)).size).toBe(TEASER_KINDS.length);
});
