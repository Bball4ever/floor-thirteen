import { describe, expect, it } from "vitest";
import { CONFIG } from "../../src/config";
import type { Mannequins } from "../../src/entities/mannequins";
import store from "../../src/floors/department-store.floor";
import type { FloorInstance } from "../../src/floors/types";
import { secondsAt } from "../../src/game/run";
import { playFloor } from "./bots";
import { solveAll } from "./follow";
import { hallWith } from "./halls";
import { makeGame } from "./harness";

const M = CONFIG.mannequins;
const words = (text: string): number => text.split(/\s+/).length;

describe("the Department Store", () => {
  it("opens one department after another, then the case, on every seed", () => {
    for (let i = 0; i < 25; i++) {
      const h = makeGame([store], { seed: `store-${i}` });
      h.open();
      const floor = h.game.instance as FloorInstance & { lock: { open: boolean } };
      const trail = floor.trail!;
      for (let at = 0; at < 4; at++) {
        expect(trail.at).toBe(at);
        expect(floor.lock.open).toBe(false);
        for (const line of [trail.clue, ...trail.hints]) expect(words(line), line).toBeLessThan(15);
        expect(words(trail.where), trail.where).toBeLessThanOrEqual(26);
        expect(trail.hints.join()).not.toMatch(/undefined|NaN/);
        for (let n = 0; trail.at === at; n++) {
          if (n > 200) throw new Error(`stuck at "${trail.clue}"`);
          trail.step!.use();
        }
      }
      expect(trail.done).toBe(true);
      expect(floor.lock.open).toBe(true);
      expect(h.pops).toEqual([]);
    }
  });

  it("gives a last hint that solves the bulbs and the pipes, however much was pressed before", () => {
    const h = makeGame([store], { seed: "hints" });
    h.open();
    const trail = h.game.instance.trail!;
    trail.usables[0]!.use();
    for (const n of trail.hints[2]!.match(/number ([\d, ]+)/)![1]!.split(", ")) trail.usables[Number(n) - 1]!.use();
    expect(trail.at).toBe(1);
    while (trail.at === 1) trail.step!.use();
    trail.usables[4]!.use();
    const turns = trail.hints[2]!.match(/\d{3}/g)!.join("");
    const pipes = [...trail.usables];
    [...turns].forEach((many, i) => {
      for (let n = 0; n < Number(many); n++) pipes[i]!.use();
    });
    expect(trail.at).toBe(3);
  });

  it("lets every press be made from where a person stands", () => {
    const h = makeGame([store], { seed: "reach" });
    h.open();
    h.game.timer.frozen = true;
    (h.game.instance as unknown as { mannequins: Mannequins }).mannequins.vanish();
    expect(playFloor(store, "reach", { knowsSpot: true, looksBack: 1, thinks: 0.2 }, 0, 600).cleared).toBe(true);
    solveAll(h);
  });

  it("can be cleared by somebody who thinks first and looks back when warned, even on Hard", () => {
    const seconds = secondsAt(12, store, [], CONFIG.difficulty.hard);
    const runs = 20;
    const games = Array.from({ length: runs }, (_, i) => playFloor(store, `w${i}`, { knowsSpot: false, looksBack: 0.75, thinks: 2.5 }, i % 5, seconds));
    expect(games.filter(({ cleared }) => cleared).length / runs).toBeGreaterThanOrEqual(0.7);
  }, 120_000);

  it("catches whoever never looks back from the puzzles", () => {
    const games = Array.from({ length: 10 }, (_, i) => playFloor(store, `n${i}`, { knowsSpot: true, looksBack: 0, thinks: 2.5 }, i % 5, 400));
    expect(games.filter(({ hits }) => hits > 1).length).toBeGreaterThanOrEqual(9);
  }, 120_000);
});

describe("polite mannequins", () => {
  const hall = () => {
    let crowd!: Mannequins;
    const h = makeGame([hallWith([{ x: 0, z: 24 }], (made) => (crowd = made))]);
    h.open();
    h.player.place(0, 0, 10, Math.PI);
    h.run(CONFIG.floor.safeStart - 0.05);
    crowd.polite = true;
    return { h, one: crowd.all[0]! };
  };

  it("only creep while somebody works", () => {
    const { h, one } = hall();
    h.run(M.wakeDelay + 2.05);
    expect(24 - one.z).toBeCloseTo(2 * M.polite.creep, 0);
  });

  it("back away after being stared at, and then come again", () => {
    const { h, one } = hall();
    h.run(M.wakeDelay + 10);
    const near = one.z;
    h.player.yaw = 0;
    h.run(0.5);
    expect(one.z).toBe(near);
    h.player.yaw = Math.PI;
    h.run(M.wakeDelay + M.polite.backOff);
    const back = one.z;
    expect(back).toBeGreaterThan(near + 4);
    h.run(3);
    expect(one.z).toBeLessThan(back);
    expect(h.pops).toEqual([]);
  });
});
