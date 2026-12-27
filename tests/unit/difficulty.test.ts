import { describe, expect, it } from "vitest";
import { CONFIG } from "../../src/config";
import { FLOORS } from "../../src/floors";
import testRoom from "../../src/floors/test-room.floor";
import { parseProgress } from "../../src/game/perks";
import { planRun } from "../../src/game/run";
import { RULES } from "../../src/rules";
import { makeGame } from "./harness";

const { easy, normal, hard } = CONFIG.difficulty;
const seeds = Array.from({ length: 100 }, (_, i) => `mode-${i}`);

describe("difficulty", () => {
  it("keeps the same floors in the same order for the same seed", () => {
    for (const seed of seeds) {
      const ids = [easy, normal, hard].map((mode) => planRun(seed, FLOORS, RULES, mode).map((stop) => stop.floor.id).join());
      expect(new Set(ids).size).toBe(1);
    }
  });

  it("Easy is a normal run with 30 more seconds everywhere, Floor 13 too", () => {
    for (const seed of seeds) {
      const plain = planRun(seed, FLOORS, RULES);
      expect(planRun(seed, FLOORS, RULES, easy)).toEqual(plain.map((stop) => ({ ...stop, seconds: stop.seconds + 30 })));
    }
  });

  it("Hard adds rules sooner: one on floors 1 to 4 and two after that, wherever the floor allows", () => {
    for (const seed of seeds) {
      planRun(seed, FLOORS, RULES, hard).forEach(({ floor, rules }, i) => {
        const wanted = floor.final ? 0 : i < 4 ? 1 : 2;
        expect(rules.length).toBe(Math.min(wanted, floor.allows.length));
        expect(new Set(rules).size).toBe(rules.length);
        for (const rule of rules) expect(floor.allows).toContain(rule.id);
      });
    }
  });

  // The balance tests play every allowed pair on the shortest clock, so nothing here is new to them.
  it("Hard never gives a floor less time than the shortest normal clock", () => {
    for (const seed of seeds) {
      const plain = planRun(seed, FLOORS, RULES);
      planRun(seed, FLOORS, RULES, hard).forEach((stop, i) => expect(stop.seconds).toBeGreaterThanOrEqual(plain[i]!.seconds));
    }
  });

  it.each(["easy", "normal", "hard"] as const)("%s: a hit costs 10 seconds and the keycard", (difficulty) => {
    const h = makeGame([testRoom], { difficulty });
    h.open();
    h.game.takeCard();
    h.player.place(0, 0, 3, 0);
    h.run(CONFIG.floor.safeStart + 0.1);
    const before = h.game.timer.left;
    expect(h.game.hit()).toBe(true);
    expect(h.game.timer.left).toBeCloseTo(before - 10);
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
        h.run(CONFIG.floor.safeStart + 0.1);
        while (!h.game.hasCard) h.game.takeCard();
        h.player.pos.z = Math.max(h.player.pos.z, 1);
        const before = h.game.timer.left;
        expect(h.game.hit(), floor.id).toBe(true);
        expect(h.game.timer.left, floor.id).toBeCloseTo(before - CONFIG.floor.hitCost);
        expect(h.game.cards.filter((card) => card.taken).length, `${difficulty} ${floor.id}`).toBe(h.game.cards.length - 1);
      }
    }
  });

  it("changing it only matters for the next run", () => {
    const options = { difficulty: "normal" as "normal" | "easy" };
    const h = makeGame([testRoom], options);
    options.difficulty = "easy";
    h.game.jumpTo("test-room");
    expect(h.game.timer.left).toBe(75);
    h.game.startRun("next");
    expect(h.game.timer.left).toBe(105);
  });

  it("is saved, and anything odd in the save means Normal", () => {
    expect(parseProgress('{"floors":2,"difficulty":"hard"}').difficulty).toBe("hard");
    for (const bad of ['"brutal"', "3", "null", '"toString"']) expect(parseProgress(`{"difficulty":${bad}}`).difficulty).toBe("normal");
  });
});
