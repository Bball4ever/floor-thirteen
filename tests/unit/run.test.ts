import { describe, expect, it } from "vitest";
import store from "../../src/floors/department-store.floor";
import testRoom from "../../src/floors/test-room.floor";
import type { FloorDef } from "../../src/floors/types";
import { planRun } from "../../src/game/run";

/** Eleven stand-ins plus the real store: a full building. */
const twelve: FloorDef[] = [
  store,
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

  it("never puts the Department Store in the first four, and uses every place after", () => {
    const places = new Set(seeds.map((seed) => order(seed).indexOf(store.id) + 1));
    expect(Math.min(...places)).toBe(5);
    expect(Math.max(...places)).toBe(12);
  });

  it("gives every floor a fair share of first place", () => {
    const firsts = new Set(Array.from({ length: 400 }, (_, i) => order(`first-${i}`)[0]));
    expect(firsts.size).toBe(11);
  });

  it("gets shorter on time: 75, then 60, then 45 seconds", () => {
    expect(planRun("x", twelve).map((stop) => stop.seconds)).toEqual([75, 75, 75, 75, 60, 60, 60, 60, 45, 45, 45, 45]);
    const generous = twelve.map((floor) => ({ ...floor, timeBonus: 10 }));
    expect(planRun("x", generous)[11]!.seconds).toBe(55);
  });

  it("works with only a few floors finished", () => {
    expect(order("x", [store, testRoom])).toEqual([store.id]);
    expect(order("x", [testRoom])).toEqual([testRoom.id]);
    for (const seed of seeds) expect(order(seed, twelve.slice(0, 4)).at(-1)).toBe(store.id);
  });
});
