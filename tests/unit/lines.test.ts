import { describe, expect, it } from "vitest";
import { FLOORS } from "../../src/floors";
import { makeGame } from "./harness";

/** Fourteen words, the longest a line may be. */
const LONG = "one two three four five six seven eight nine ten eleven twelve thirteen fourteen";

describe("lines at the bottom of the screen", () => {
  it("stay long enough to read, however long they are", () => {
    const h = makeGame(FLOORS);
    const lasts = (text: string): number => {
      h.game.announce(text);
      let frames = 0;
      do h.run(1 / 60);
      while (h.hud().line === text && frames++ < 1200);
      return frames / 60;
    };
    // Nobody should have to read faster than four words a second.
    expect(lasts(LONG)).toBeGreaterThan(14 / 4);
    expect(lasts(LONG)).toBeLessThan(7);
    expect(lasts("Short.")).toBeGreaterThan(2);
    expect(lasts("Short.")).toBeLessThan(3);
  });

  it("wait for each other, and are gone with the floor", () => {
    const h = makeGame(FLOORS);
    h.game.announceNext("First.");
    h.game.announceNext("Second.");
    h.run(1);
    expect(h.hud().line).toBe("First.");
    h.run(2);
    expect(h.hud().line).toBe("Second.");
    h.run(3);
    expect(h.hud().line).toBe("");
    h.game.announce("First.");
    h.game.announceNext("Second.");
    h.game.startRun("next");
    h.run(3);
    expect(h.hud().line).toBe("");
  });
});
