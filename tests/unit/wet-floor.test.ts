import { describe, expect, it } from "vitest";
import { CONFIG } from "../../src/config";
import { makeRng } from "../../src/core/rng";
import wetFloor, { layTiles } from "../../src/floors/wet-floor.floor";
import { tally } from "./drive";
import { makeGame } from "./harness";
import { play, separateRoutes } from "./players/wet-floor";

describe("Wet Floor", () => {
  it("always has two separate ways across, and rows where you must choose", () => {
    for (let i = 0; i < 300; i++) {
      const tiles = layTiles(makeRng(`tiles-${i}`), CONFIG.wetFloor.missing);
      expect(separateRoutes(tiles), `seed ${i}`).toBeGreaterThanOrEqual(2);
      for (const row of [3, 7, 10]) expect(tiles[row]!.filter(Boolean).length).toBe(2);
    }
  });

  it("drops a tile soon after it is stepped on, but not under someone who keeps walking", () => {
    const h = makeGame([wetFloor]);
    h.open();
    const solids = h.world.solids.size;
    const { ground } = h.game.instance;
    const x = [-5.25, -3.75, -2.25, -0.75, 0.75, 2.25, 3.75, 5.25].find((at) => ground!(at, 3.75) && ground!(at, 5.25))!;
    h.player.place(x, 0, 2.6, 0);
    h.run(0.5, { forward: 1 });
    expect(h.world.solids.size).toBe(solids);
    h.run(0.5, { forward: 1 });
    expect(h.player.grounded).toBe(true);
    expect(h.world.solids.size).toBeLessThan(solids);
    expect(ground!(x, 3.75)).toBe(false);
  });

  it("costs 10 seconds to fall, then puts every tile back", () => {
    const h = makeGame([wetFloor]);
    h.open();
    h.run(CONFIG.floor.safeStart);
    const solids = h.world.solids.size;
    const { ground } = h.game.instance;
    const x = [-5.25, -3.75, -2.25, -0.75, 0.75, 2.25, 3.75, 5.25].find((at) => ground!(at, 3.75))!;
    h.player.place(x, 0, 3.75, 0);
    h.run(2.5);
    expect(h.pops).toEqual(["-10"]);
    expect(h.player.pos.z).toBeLessThan(0.1);
    expect(h.world.solids.size).toBe(solids);
  });

  it("starts the crossing over for free if you fall while nothing can hurt you", () => {
    const h = makeGame([wetFloor]);
    h.open();
    const solids = h.world.solids.size;
    const { ground } = h.game.instance;
    const x = [-5.25, -3.75, -2.25, -0.75, 0.75, 2.25, 3.75, 5.25].find((at) => ground!(at, 3.75))!;
    h.player.place(x, 0, 3.75, 0);
    h.run(2.5);
    expect(h.pops).toEqual([]);
    expect(h.player.pos.z).toBeLessThan(0.1);
    expect(h.world.solids.size).toBe(solids);
  });

  it.each([0, 1, 2, 3, 4])("is fair to someone who plans and rough on someone who retraces, keycard spot %i", (spot) => {
    const careful = tally(12, spot, play(true));
    const retraces = tally(12, spot, play(false));
    expect(careful.cleared).toBeGreaterThanOrEqual(0.7);
    expect(retraces.unhurt).toBeLessThanOrEqual(0.2);
  }, 60_000);
});
