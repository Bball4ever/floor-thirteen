import { describe, expect, it } from "vitest";
import { playFloor } from "./bots";
import { shop } from "./halls";

// Bounds were chosen before tuning. Each spot is checked, so no seed is secretly unfair.
/** Every spot is played dozens of times. Split over several files, because files run side by side. */
export function checkShop(spots: readonly number[]): void {
  describe.each(spots)("mannequins between shelves are fair, keycard spot %i", (spot) => {
    const runs = 14;
    it("a careful but imperfect player usually makes it", () => {
      let wins = 0;
      for (let i = 0; i < runs; i++) wins += Number(playFloor(shop, `s${i}`, { knowsSpot: false, looksBack: 0.75 }, spot).cleared);
      expect(wins / runs).toBeGreaterThanOrEqual(0.7);
    }, 60_000);

    it("carrying the card home walking backward doesn't keep you safe", () => {
      // More of these than the rest: fourteen are too few to tell seven in ten from eight.
      const runs = 30;
      let caught = 0;
      for (let i = 0; i < runs; i++) {
        caught += Number(playFloor(shop, `s${i}`, { knowsSpot: false, looksBack: 0.75, backsOut: true }, spot).hitsGoingHome > 0);
      }
      expect(caught / runs).toBeGreaterThanOrEqual(0.7);
    }, 60_000);

    it("a sprinter who never looks back gets caught", () => {
      let caught = 0;
      for (let i = 0; i < runs; i++) caught += Number(playFloor(shop, `s${i}`, { knowsSpot: true, looksBack: 0 }, spot).hits > 0);
      expect(caught / runs).toBeGreaterThanOrEqual(0.9);
    }, 60_000);
  });
}
