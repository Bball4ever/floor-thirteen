import { describe, expect, it } from "vitest";
import { CONFIG } from "../../src/config";
import budgetCuts from "../../src/floors/budget-cuts.floor";
import type { FloorInstance } from "../../src/floors/types";
import { secondsAt } from "../../src/game/run";
import { drive, tally, type Plan } from "./drive";
import { makeGame, turnTo } from "./harness";

type Instance = FloorInstance & {
  chairs: { x: number; z: number; hunting: boolean; huntedFor: number }[];
  cups: { x: number; z: number; gone: number }[];
};
const SECONDS = secondsAt(12, budgetCuts);
const C = CONFIG.budget;

/** `drinks` tops up along the way and keeps clear of chairs. Otherwise it only looks for a cup when it has to. */
const play = (drinks: boolean) => (seed: string, spot: number) =>
  drive<Instance>(budgetCuts, { seed, spot, seconds: SECONDS }, ({ h, floor, rng }) => {
    const taste = 0.55 + rng() * 0.25;
    return (): Plan => {
      const { x, z } = h.player.pos;
      const { size } = h.player;
      const small = size < C.stepSize + 0.1;
      const avoid = drinks && small ? (cx: number, cz: number) => floor.chairs.some((chair) => Math.hypot(chair.x - cx, chair.z - cz) < 1.5) : undefined;
      const { cardSpot, hasCard } = h.game;
      const near = (cup: { x: number; z: number }): number => Math.hypot(cup.x - x, cup.z - z);
      const cup = floor.cups.filter((c) => c.gone === 0).sort((a, b) => near(a) - near(b))[0];
      const needsCup = !hasCard && size < C.cardSize + 0.12 && Math.hypot(cardSpot.x - x, cardSpot.z - z) < 7;
      const detour = drinks && size < taste && cup && near(cup) < 3.5;
      if (cup && (needsCup || detour)) return { goal: cup, avoid, sprint: true, patient: true };
      return { avoid, sprint: true, patient: true };
    };
  });

function start() {
  const h = makeGame([budgetCuts]);
  h.open();
  return { h, floor: h.game.instance as Instance };
}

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
