import { describe, expect, it } from "vitest";
import { CONFIG } from "../../src/config";
import { FLOORS } from "../../src/floors";
import { PRACTICE } from "../../src/floors/practice";
import { FRESH, needsPractice, parseProgress } from "../../src/game/perks";
import { makeGame, walkForCard, type Harness } from "./harness";

const seeds = ["a", "b", "c", "d", "e", "f"];
const begin = (seed = "test", perks: Parameters<typeof makeGame>[1] = {}): Harness => {
  const h = makeGame(FLOORS, { ...perks, practice: PRACTICE, seed });
  h.game.startRun(seed, true);
  h.open();
  return h;
};

describe("the practice floor", () => {
  it("comes first, can be cleared from every card spot, and counts for nothing", () => {
    const spots = new Set<string>();
    for (const seed of seeds) {
      const h = begin(seed);
      const planned = h.game.run.map((stop) => stop.floor.id);
      expect(h.game.floor.id).toBe("practice");
      expect(planned).not.toContain("practice");
      spots.add(JSON.stringify(h.game.cardSpot));
      const started = h.game.timer.left;
      walkForCard(h);
      expect(h.game.practicing, seed).toBe(false);
      expect(started - h.game.timer.left).toBeLessThan(CONFIG.practice.seconds);
      expect([h.game.cleared, h.game.done, h.counted(), h.practiced()]).toEqual([0, 0, 0, 1]);
      expect(h.game.floor.id).toBe(planned[0]);
      expect(h.hud().place).toBe("Floor 1");
    }
    expect(spots.size).toBe(3);
  });

  it("can't hurt anyone, however long they wander", () => {
    const h = begin();
    for (let i = 0; i < 60 && h.game.phase === "floor"; i++) {
      h.player.yaw = i * 2.4;
      h.run(1.5, { forward: 1, sprint: true, jump: i % 3 === 0 });
    }
    expect(h.pops).toEqual([]);
  });

  it("only asks for another try when the clock runs out, and spends no perk", () => {
    const h = begin("test", { perks: ["door-stop"] });
    h.game.timer.reset(0);
    h.run(CONFIG.elevator.doorSeconds + 0.1);
    expect([h.game.phase, h.lost]).toEqual(["lost", ["practice"]]);
    expect(h.game.retryAt).toBe(h.game.cleared);
    h.game.retry();
    h.open();
    expect(h.game.floor.id).toBe("practice");
    expect(h.game.timer.left).toBeGreaterThan(CONFIG.practice.seconds - 1);
  });

  it("can't be skipped with a perk", () => {
    const h = begin("test", { perks: ["wrong-floor"] });
    expect(h.game.canSkip()).toBe(false);
  });

  it("never changes the run that follows, even after losing it", () => {
    const plain = makeGame(FLOORS, { seed: "same" });
    plain.open();
    const h = begin("same");
    h.game.timer.reset(0);
    h.run(2);
    h.game.retry();
    h.open();
    walkForCard(h);
    h.open();
    expect(h.game.run).toEqual(plain.game.run);
    expect(h.game.cardSpot).toEqual(plain.game.cardSpot);
    expect(h.census()).toEqual(plain.census());
  });

  it("has a planter you can hop over and also walk around", () => {
    const { z, height } = CONFIG.practice.planter;
    const h = begin();
    h.player.place(0, 0, z - 1.2, 0);
    h.run(1, { forward: 1 });
    expect(h.player.pos.z).toBeLessThan(z);
    h.run(1 / 60, { forward: 1, jump: true });
    let top = 0;
    for (let i = 0; i < 60; i++) {
      h.run(1 / 60, { forward: 1 });
      top = Math.max(top, h.player.pos.y);
    }
    expect(top).toBeGreaterThan(height);
    h.run(1, { forward: 1 });
    expect(h.player.pos.z).toBeGreaterThan(z + 0.5);
  });

  it("keeps every line under 15 words", async () => {
    const { readFileSync } = await import("node:fs");
    const lines = [...readFileSync("src/floors/practice.ts", "utf8").matchAll(/(?:text|riddle): "(.*?)"|say\("(.*?)"/g)].map((m) => (m[1] ?? m[2])!.replaceAll("\\n", " "));
    expect(lines.length).toBeGreaterThan(5);
    for (const line of lines) expect(line.split(/\s+/).length, line).toBeLessThan(15);
  });
});

describe("who sees it", () => {
  it("is for new guests only, and old saves count as experienced", () => {
    expect(needsPractice(FRESH)).toBe(true);
    expect(needsPractice(parseProgress('{"floors":4,"wins":0,"equipped":[]}'))).toBe(false);
    expect(needsPractice(parseProgress('{"floors":0,"practiced":true}'))).toBe(false);
    expect(needsPractice(parseProgress('{"floors":0,"practiced":"yes"}'))).toBe(true);
  });
});
