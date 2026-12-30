import { describe, expect, it } from "vitest";
import { makeRng } from "../../src/core/rng";
import { DISH_RULES, dishBoard, FROG_RULES, frogBoard, PIPE_RULES, pipeBoard, seen, SHIRT_RULES, shirtBoard, TOWER_RULES, towerBoard, type Board } from "../../src/puzzles/boards";

const KINDS: readonly (readonly [string, (seed: string) => Board, readonly string[]])[] = [
  ["dishes", (seed) => dishBoard(makeRng(seed)), DISH_RULES],
  ["shirts", (seed) => shirtBoard(makeRng(seed), 6), SHIRT_RULES],
  ["towers", (seed) => towerBoard(makeRng(seed), 4), TOWER_RULES],
  ["frogs", (seed) => frogBoard(makeRng(seed), 6, 6), FROG_RULES],
  ["pipes", (seed) => pipeBoard(makeRng(seed), 5), PIPE_RULES],
  ["small shirts", (seed) => shirtBoard(makeRng(seed), 4), []],
  ["small towers", (seed) => towerBoard(makeRng(seed), 3), []],
  ["small frogs", (seed) => frogBoard(makeRng(seed), 4, 3), []],
  ["small pipes", (seed) => pipeBoard(makeRng(seed), 3), []],
];

describe.each(KINDS)("a board of %s", (name, make, rules) => {
  it("can be solved by pressing, and starts out unsolved, every time", () => {
    for (let seed = 0; seed < 40; seed++) {
      const board = make(`${name}-${seed}`);
      const cells = [...board.start];
      expect(board.fits(cells)).toBe(false);
      expect(board.fits(board.answer)).toBe(true);
      cells.forEach((_, i) => {
        for (let n = 0; cells[i] !== board.answer[i]; n++) {
          expect(board.can(i) && n < 6, `${seed}: square ${i}`).toBe(true);
          cells[i] = board.turn(cells[i]!);
        }
      });
      expect(board.fits(cells)).toBe(true);
      // Every square always has something to show.
      for (const values of [board.start, board.answer]) for (const face of board.look(values)) expect(board.faces[face]).toBeDefined();
    }
  });

  it("has no other answer one press away, and explains itself in short lines", () => {
    for (let seed = 0; seed < 10; seed++) {
      const board = make(`${name}-${seed}`);
      board.answer.forEach((value, i) => {
        if (!board.can(i) || board.turn(value) === value) return;
        const cells = [...board.answer];
        cells[i] = board.turn(value);
        // Pressing "no frog" on an empty square only makes a note.
        if (name.includes("frogs") && value === 1) cells[i] = 0;
        if (name.includes("frogs") && value !== 1) cells[i] = 1;
        expect(board.fits(cells), `${seed}: square ${i}`).toBe(false);
      });
    }
    for (const rule of rules) expect(rule.split(" ").length).toBeLessThan(15);
  });
});

it("counts towers from the street", () => {
  expect(seen([1, 2, 3, 4])).toBe(4);
  expect(seen([4, 3, 2, 1])).toBe(1);
  expect(seen([2, 1, 4, 3])).toBe(2);
});
