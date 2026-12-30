import { describe, expect, it } from "vitest";
import { CONFIG } from "../../src/config";
import { FLOORS } from "../../src/floors";
import testRoom from "../../src/floors/test-room.floor";
import { parseProgress } from "../../src/game/perks";
import { planRun } from "../../src/game/run";
import { makeGame } from "./harness";

const { easy, normal, hard } = CONFIG.difficulty;
const seeds = Array.from({ length: 100 }, (_, i) => `mode-${i}`);

describe("difficulty", () => {
  it("keeps the same floors in the same order for the same seed", () => {
    for (const seed of seeds) {
      const ids = [easy, normal, hard].map((mode) => planRun(seed, FLOORS, mode).map((stop) => stop.floor.id).join());
      expect(new Set(ids).size).toBe(1);
    }
  });

  it("Easy is a normal run with 30 more seconds everywhere, Floor 13 too", () => {
    for (const seed of seeds) {
      const plain = planRun(seed, FLOORS);
      expect(planRun(seed, FLOORS, easy)).toEqual(plain.map((stop) => ({ ...stop, seconds: stop.seconds + 30 })));
    }
  });

  it("Hard is a normal run with 10 fewer seconds everywhere, Floor 13 too", () => {
    for (const seed of seeds) {
      const plain = planRun(seed, FLOORS);
      expect(planRun(seed, FLOORS, hard)).toEqual(plain.map((stop) => ({ ...stop, seconds: stop.seconds - 10 })));
    }
  });

  it.each(["easy", "normal", "hard"] as const)("%s: a hit costs time and the keycard", (difficulty) => {
    const cost = { easy: 5, normal: 5, hard: 10 }[difficulty];
    const h = makeGame([testRoom], { difficulty });
    h.open();
    // Easy starts with floors that have no clock.
    h.game.cleared = CONFIG.difficulty[difficulty].calmFloors;
    h.game.takeCard();
    h.player.place(0, 0, 3, 0);
    h.run(CONFIG.floor.safeStart + 0.1);
    const before = h.game.timer.left;
    expect(h.game.hit()).toBe(true);
    expect(h.game.timer.left).toBeCloseTo(before - cost);
    expect(h.player.pos.z).toBeLessThan(0);
    expect(h.game.hasCard).toBe(false);
    h.run(1 / 60);
    expect(h.hud().cards.found).toBe(0);
    expect(h.hud().line).toBe(CONFIG.hud.droppedCard);
  });

  it("every floor in every mode takes the time and the newest card", () => {
    for (const difficulty of ["easy", "normal", "hard"] as const) {
      for (const floor of FLOORS) {
        const h = makeGame([floor], { difficulty });
        h.open();
        h.game.cleared = CONFIG.difficulty[difficulty].calmFloors;
        h.run(CONFIG.floor.safeStart + 0.1);
        while (!h.game.hasCard) h.game.takeCard();
        h.player.pos.z = Math.max(h.player.pos.z, 1);
        const before = h.game.timer.left;
        expect(h.game.hit(), floor.id).toBe(true);
        expect(h.game.timer.left, floor.id).toBeCloseTo(before - CONFIG.difficulty[difficulty].hitCost);
        expect(h.game.cards.filter((card) => card.taken).length, `${difficulty} ${floor.id}`).toBe(h.game.cards.length - 1);
      }
    }
  });

  it.each([["easy", 2], ["normal", 1], ["hard", 1]] as const)("%s: losing the third floor picks up at floor index %i", (difficulty, back) => {
    const h = makeGame([1, 2, 3, 4].map((i) => ({ ...testRoom, id: `room-${i}`, number: 90 + i })), { difficulty });
    const order = h.game.run.map((stop) => stop.floor.id);
    for (let i = 0; i < 2; i++) {
      h.open();
      h.game.takeCard();
      h.run(CONFIG.elevator.doorSeconds + 0.1);
    }
    for (let i = 0; i < 2; i++) {
      h.open();
      h.game.timer.reset(0.05);
      h.run(CONFIG.elevator.doorSeconds + 0.5);
      expect(h.game.phase).toBe("lost");
      // Closing the page there is no way around it.
      expect(h.game.saved.cleared).toBe(difficulty === "easy" ? back : back - i);
      h.game.retry();
      expect(h.game.cleared).toBe(difficulty === "easy" ? back : back - i);
      expect(h.game.floor.id).toBe(order[h.game.cleared]);
      expect(h.game.timer.left).toBe(h.game.run[h.game.cleared]!.seconds);
    }
  });

  it("changing it only matters for the next run", () => {
    const options = { difficulty: "normal" as "normal" | "easy" };
    const h = makeGame([testRoom], options);
    options.difficulty = "easy";
    h.game.jumpTo("test-room");
    expect(h.game.timer.left).toBe(90);
    h.game.startRun("next");
    expect(h.game.timer.left).toBe(120);
  });

  it("is saved, and anything odd in the save means Normal", () => {
    expect(parseProgress('{"floors":2,"difficulty":"hard"}').difficulty).toBe("hard");
    for (const bad of ['"brutal"', "3", "null", '"toString"']) expect(parseProgress(`{"difficulty":${bad}}`).difficulty).toBe("normal");
  });
});
