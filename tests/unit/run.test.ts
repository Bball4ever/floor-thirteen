import { CONFIG } from "../../src/config";
import { describe, expect, it } from "vitest";
import { FLOORS } from "../../src/floors";
import carnival from "../../src/floors/carnival.floor";
import testRoom from "../../src/floors/test-room.floor";
import type { FloorDef } from "../../src/floors/types";
import { planRun, secondsAt } from "../../src/game/run";

/** Eleven stand-ins plus the real Carnival: a full building. */
const twelve: FloorDef[] = [
  carnival,
  ...Array.from({ length: 11 }, (_, i): FloorDef => ({ ...testRoom, debugOnly: false, id: `floor-${i}`, number: i + 2 })),
];
const seeds = Array.from({ length: 100 }, (_, i) => `seed-${i}`);
const order = (seed: string, floors = twelve) => planRun(seed, floors).map((stop) => stop.floor.id);

describe("run order", () => {
  it("never repeats a floor in 100 runs", () => {
    for (const seed of seeds) {
      expect(new Set(order(seed)).size).toBe(12);
    }
  });

  it("is the same for the same seed and different between seeds", () => {
    expect(order("abc")).toEqual(order("abc"));
    expect(new Set(seeds.map((seed) => order(seed).join())).size).toBe(100);
  });

  it("always keeps the Carnival for one of the last two places, and uses both", () => {
    const places = new Set(seeds.map((seed) => order(seed).indexOf(carnival.id) + 1));
    expect([...places].sort((a, b) => a - b)).toEqual([11, 12]);
  });

  it("gives every floor a fair share of first place", () => {
    const firsts = new Set(Array.from({ length: 400 }, (_, i) => order(`first-${i}`)[0]));
    expect(firsts.size).toBe(11);
  });

  it("gives a floor its stacked bonus only when a rule is added", () => {
    const floor = { ...testRoom, timeBonus: 5, stackedBonus: 20 };
    const rule = { id: "copycat", name: "", line: "", attach: () => ({ update() {} }) } as const;
    expect(secondsAt(12, floor)).toBe(65);
    expect(secondsAt(12, floor, [rule])).toBe(85);
  });

  it("gets shorter on time: 90, then 75, then 60 seconds", () => {
    const plain = twelve.map((floor) => ({ ...floor, timeBonus: 0 }));
    expect(planRun("x", plain).map((stop) => stop.seconds)).toEqual([90, 90, 90, 90, 75, 75, 75, 75, 60, 60, 60, 60]);
    // The Carnival needs more: four games, two of them with company.
    expect(planRun("x", twelve).find((stop) => stop.floor === carnival)!.seconds).toBe(60 + CONFIG.suite.timeBonus.carnival);
    const generous = twelve.map((floor) => ({ ...floor, timeBonus: 10 }));
    expect(planRun("x", generous)[11]!.seconds).toBe(70);
  });

  it("gets harder on the way up: every third of a run is made of the floors meant for it", () => {
    for (const seed of seeds) {
      const stages = planRun(seed, FLOORS).filter(({ floor }) => !floor.final).map(({ floor }) => floor.stage);
      expect(stages).toEqual([1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3]);
    }
    const firsts = new Set(seeds.map((seed) => planRun(seed, FLOORS)[0]!.floor.id));
    expect(firsts.size).toBe(4);
  });

  it("leaves one floor out of every run, never always the same one, and Floor 13 stays the 13th", () => {
    const real = FLOORS.filter(({ debugOnly, final }) => !debugOnly && !final).map(({ id }) => id);
    const out = seeds.flatMap((seed) => {
      const run = planRun(seed, FLOORS).map(({ floor }) => floor);
      expect(run.length).toBe(13);
      expect(run[12]!.final).toBe(true);
      const missing = real.filter((id) => !run.some((floor) => floor.id === id));
      expect(missing.length).toBe(1);
      return missing;
    });
    // Any of the five hardest.
    expect(new Set(out).size).toBe(5);
  });

  it("works with only a few floors finished", () => {
    expect(order("x", [carnival, testRoom])).toEqual([carnival.id]);
    expect(order("x", [testRoom])).toEqual([testRoom.id]);
    for (const seed of seeds) expect(order(seed, twelve.slice(0, 4)).at(-1)).toBe(carnival.id);
  });
});
