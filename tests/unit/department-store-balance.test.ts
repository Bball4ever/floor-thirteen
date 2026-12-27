import { describe, expect, it, vi } from "vitest";
import store from "../../src/floors/department-store.floor";
import { secondsAt } from "../../src/game/run";
import { playFloor } from "./bots";

// Each check plays dozens of full floors.
vi.setConfig({ testTimeout: 60_000 });

// Bounds were chosen before tuning. Each spot is checked, so no seed is secretly unfair.
describe.each([0, 1, 2, 3, 4])("Department Store balance, keycard spot %i", (spot) => {
  const runs = 14;
  it("a careful but imperfect player usually makes it", () => {
    let wins = 0;
    for (let i = 0; i < runs; i++) wins += Number(playFloor(store, `s${i}`, { knowsSpot: false, looksBack: 0.75 }, spot).cleared);
    expect(wins / runs).toBeGreaterThanOrEqual(0.7);
  });

  it("still usually makes it when the store comes late and the clock starts at 45", () => {
    const seconds = secondsAt(12, store);
    let wins = 0;
    for (let i = 0; i < runs; i++) {
      wins += Number(playFloor(store, `s${i}`, { knowsSpot: false, looksBack: 0.75 }, spot, seconds).cleared);
    }
    expect(wins / runs).toBeGreaterThanOrEqual(0.7);
  });

  it("carrying the card home walking backward doesn't keep you safe", () => {
    let caught = 0;
    for (let i = 0; i < runs; i++) {
      caught += Number(playFloor(store, `s${i}`, { knowsSpot: false, looksBack: 0.75, backsOut: true, solved: true }, spot).hitsGoingHome > 0);
    }
    expect(caught / runs).toBeGreaterThanOrEqual(0.7);
  });

  it("a sprinter who never looks back gets caught", () => {
    let caught = 0;
    for (let i = 0; i < runs; i++) caught += Number(playFloor(store, `s${i}`, { knowsSpot: true, looksBack: 0 }, spot).hits > 0);
    expect(caught / runs).toBeGreaterThanOrEqual(0.9);
  });
});
