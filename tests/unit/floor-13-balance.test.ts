import { describe, expect, it } from "vitest";
import { play } from "./players/floor-13";

// Its own file, because files run side by side and these play dozens of full visits.
describe("Floor 13's difficulty", () => {
  const RUNS = 20;
  const all = (style: Parameters<typeof play>[0]) => Array.from({ length: RUNS }, (_, i) => play(style)(`f-${i}`));

  it("someone who plays around each rule gets out", () => {
    const careful = all({ sprint: false, minds: true, sees: 9 });
    expect(careful.filter((r) => r.cleared).length / RUNS).toBeGreaterThanOrEqual(0.8);
    expect(careful.reduce((sum, r) => sum + r.took, 0) / RUNS).toBeGreaterThan(30);
  }, 180_000);

  it("someone who ignores the rules gets hurt a lot, and mostly doesn't make it", () => {
    const careless = all({ sprint: true, minds: false, sees: 9 });
    expect(careless.reduce((sum, r) => sum + r.hits, 0) / RUNS).toBeGreaterThan(3);
    expect(careless.filter((r) => r.cleared).length / RUNS).toBeLessThanOrEqual(0.45);
  }, 180_000);
});
