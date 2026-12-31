import { describe, expect, it } from "vitest";
import { makeRng } from "../../src/core/rng";
import { follows, makeSwaps } from "../../src/puzzles/cups";
import { makeRopes, nextTo, windingPath } from "../../src/puzzles/paths";
import { HIDDEN, hides, makeLevers, makeTime, makeTruths, timesThatFit } from "../../src/puzzles/truths";
import { makeWheels } from "../../src/puzzles/word-lock";

const words = (text: string): number => text.split(" ").length;

describe("the logic puzzles", () => {
  it("walks over every square once, side by side", () => {
    for (let seed = 0; seed < 40; seed++) {
      const path = windingPath(makeRng(`p${seed}`), 6, 5);
      expect(new Set(path).size).toBe(30);
      path.slice(1).forEach((at, i) => expect(nextTo(6, 5, at)).toContain(path[i]!));
    }
  });

  it("moves the ball with its cup, and never swaps the same two twice in a row", () => {
    expect(follows(0, [[0, 1], [1, 2], [0, 3]])).toBe(2);
    for (let seed = 0; seed < 40; seed++) {
      const swaps = makeSwaps(makeRng(`s${seed}`), 4, 7);
      expect(swaps.length).toBe(7);
      swaps.forEach(([a, b], i) => {
        expect(a).toBeLessThan(b);
        expect(b).toBeLessThan(4);
        if (i) expect(swaps[i - 1]).not.toEqual([a, b]);
      });
    }
  });

  it("cuts ropes that fill the board, with ends apart", () => {
    for (let seed = 0; seed < 40; seed++) {
      const ropes = makeRopes(makeRng(`r${seed}`), 5, 4);
      expect(ropes.flat().sort((a, b) => a - b)).toEqual(Array.from({ length: 25 }, (_, i) => i));
    }
  });

  it.each([[3, 1], [4, 1], [5, 1], [3, 2], [4, 3], [5, 4]])("hides something behind one of %i signs when %i are true, in one place only", (many, honest) => {
    const places = new Set<number>();
    for (let seed = 0; seed < 60; seed++) {
      const { at, signs, fits } = makeTruths(makeRng(`t${seed}`), many, honest, (i) => `slot ${i + 1}`, "The letter");
      expect(fits).toEqual([at]);
      for (const sign of signs) expect(words(sign)).toBeLessThan(10);
      places.add(at);
    }
    expect(places.size).toBe(many);
  });

  it("hides exactly one color in every sentence", () => {
    for (const [color, lines] of Object.entries(HIDDEN)) for (const line of lines) {
      expect(hides(line), line).toEqual([color]);
      // No other color anyone might see, and never in the open.
      expect(line.toLowerCase().replace(/[^a-z]/g, "")).not.toMatch(/red(?!$)|blue|teal|yellow|purple|grey|gray|violet|tan/);
      expect(line.toLowerCase()).not.toContain(color);
      expect(words(line)).toBeLessThan(12);
    }
  });

  it("knows one time from what is said about it, and needs every line", () => {
    for (let seed = 0; seed < 40; seed++) {
      const { time, lines } = makeTime(makeRng(`c${seed}`), 4);
      expect(timesThatFit(lines)).toEqual([time]);
      for (const line of lines) {
        expect(words(line)).toBeLessThan(15);
        expect(timesThatFit(lines.filter((one) => one !== line)).length).toBeGreaterThan(1);
      }
    }
  });

  it("can set every clock to twelve", () => {
    for (let seed = 0; seed < 40; seed++) {
      const { moves, start, pulls } = makeLevers(makeRng(`l${seed}`), 4);
      const clocks = start.map((turn, clock) => (turn + moves.reduce((sum, some, i) => sum + (some.includes(clock) ? pulls[i]! : 0), 0)) % 4);
      expect(clocks).toEqual([0, 0, 0, 0]);
      expect(start).not.toEqual(clocks);
    }
  });

  it("never shows the word first on its wheels", () => {
    const wheels = makeWheels(makeRng("w"), "STAMP", "ABCDEFGHIJKLMNOPRSTUW", 8);
    wheels.forEach((wheel, i) => {
      expect(wheel[0]).not.toBe("STAMP"[i]);
      expect(wheel).toContain("STAMP"[i]);
      expect(new Set(wheel).size).toBe(8);
    });
  });
});
