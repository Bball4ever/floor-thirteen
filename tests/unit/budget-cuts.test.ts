import { describe, expect, it } from "vitest";
import { CONFIG } from "../../src/config";
import { tally } from "./drive";
import { turnTo } from "./harness";
import { C, play, start } from "./players/budget-cuts";

describe("Budget Cuts", () => {
  it("shrinks you to a quarter, and coffee makes you bigger again", () => {
    const { h, floor } = start();
    h.run(C.shrinkSeconds + 1);
    expect(h.player.size).toBeCloseTo(C.smallest, 2);
    expect(h.player.eye().y).toBeCloseTo(CONFIG.player.eyeHeight * C.smallest, 2);
    const cup = floor.cups[0]!;
    h.player.pos.x = cup.x;
    h.player.pos.z = cup.z;
    h.run(0.4);
    expect(h.player.size).toBeGreaterThan(0.7);
    expect(cup.gone).toBeGreaterThan(0);
  });

  it("only gives the card to someone big enough, standing or jumping", () => {
    const { h, floor } = start();
    const { x, y, z } = floor.cardSpots[1]!;
    h.game.cardSpot = floor.cardSpots[1]!;
    floor.update = () => {};
    for (const size of [0.25, 0.45, 0.5, 1]) {
      for (const [dx, dz] of [[0, -0.75], [0.75, 0], [-0.75, 0]] as const) {
        h.player.place(x + dx, 0, z + dz, 0);
        h.player.size = size;
        h.run(0.1);
        let could = false;
        for (let i = 0; i < 40; i++) {
          turnTo(h.player, x, y, z);
          h.run(1 / 60, { jump: size < 0.5 });
          could ||= h.game.canTakeCard();
        }
        expect(could, `size ${size}`).toBe(size >= C.cardSize);
      }
    }
  });

  it("only lets small people under the walls, and never grows them into one", () => {
    const { h, floor } = start();
    const crawl = -1.25;
    floor.chairs.length = 0;
    h.player.place(crawl, 0, 6.8, 0);
    h.run(1, { forward: 1 });
    expect(h.player.pos.z).toBeLessThan(8);
    h.run(C.shrinkSeconds);
    h.player.pos.z = 7.4;
    h.run(0.3, { forward: 1 });
    // Coffee in the middle of the gap: growing waits until they are out.
    Object.assign(floor.cups[0]!, { x: h.player.pos.x, z: h.player.pos.z, gone: 0 });
    h.run(0.5);
    expect(h.player.pos.z).toBeGreaterThan(7.6);
    expect(h.player.height).toBeLessThan(0.65);
    h.run(1.2, { forward: 1 });
    expect(h.player.pos.z).toBeGreaterThan(8.4);
    expect(h.player.size).toBeGreaterThan(0.4);
  });

  it("goes back to normal size on a hit, on the next floor and in a new run", () => {
    const { h, floor } = start();
    floor.chairs.length = 0;
    h.run(C.shrinkSeconds);
    h.player.pos.z = 3;
    expect(h.game.hit()).toBe(true);
    expect(h.player.size).toBe(1);
    h.run(3);
    expect(h.player.size).toBeLessThan(1);
    h.game.startRun("new");
    expect(h.player.size).toBe(1);
  });

  it("has chairs that only hurt small people, and never without warning", () => {
    const { h, floor } = start();
    h.run(CONFIG.floor.safeStart);
    const [chair] = floor.chairs;
    h.player.place(0, 0, 10.5, 0);
    Object.assign(chair!, { x: 0, z: 10.6 });
    h.run(0.5);
    expect(h.pops).toEqual([]);
    h.game.timer.reset(60);
    let warned = 0;
    for (let i = 0; i < 60 * 25 && !h.pops.length; i++) {
      h.run(1 / 60);
      warned += Number(h.hud().shadowLeft + h.hud().shadowRight > 0);
    }
    expect(h.pops).toEqual(["-10"]);
    expect(warned).toBeGreaterThan(30);
  });

  it.each([0, 1, 2, 3, 4])("is fair to a coffee drinker and rough on the careless, keycard spot %i", (spot) => {
    const careful = tally(10, spot, play(true));
    const careless = tally(10, spot, play(false));
    expect(careful.cleared).toBeGreaterThanOrEqual(0.7);
    expect(careless.unhurt).toBeLessThanOrEqual(0.3);
  }, 60_000);
});
