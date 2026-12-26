import { describe, expect, it } from "vitest";
import { CONFIG } from "../../src/config";
import { NavGrid } from "../../src/core/nav";
import lostAndFound from "../../src/floors/lost-and-found.floor";
import type { Decoy, FloorInstance } from "../../src/floors/types";
import { secondsAt } from "../../src/game/run";
import { drive, type Plan } from "./drive";
import { makeGame, turnTo } from "./harness";

interface Card extends Decoy { color: number; symbol: number; stripes: number }
type Instance = FloorInstance & { cards: Card[]; wanted: string };
const SECONDS = secondsAt(12, lostAndFound);

function start(seed = "test") {
  const h = makeGame([lostAndFound], { seed });
  h.open();
  return { h, floor: h.game.instance as Instance };
}

/** Stands in front of a card, on the side it faces, and looks at it. */
function faceCard(h: ReturnType<typeof makeGame>, card: Card): void {
  const table = [5, 8.4, 11.8, 15.2, 18.6].sort((a, b) => Math.abs(a - card.spot.z) - Math.abs(b - card.spot.z))[0]!;
  const side = Math.sign(card.spot.z - table);
  h.player.place(card.spot.x, 0, table + side * 0.95, 0);
  h.run(0.1);
  turnTo(h.player, card.spot.x, card.spot.y, card.spot.z);
}

describe("Lost and Found", () => {
  it("has 60 different cards and one match for the poster, whatever the seed", () => {
    const wanted = new Set<string>();
    for (let i = 0; i < 100; i++) {
      const h = makeGame([lostAndFound], { seed: `lost-${i}` });
      const floor = h.game.instance as Instance;
      expect(floor.cards.length).toBe(60);
      expect(new Set(floor.cards.map((c) => `${c.color}/${c.symbol}/${c.stripes}`)).size).toBe(60);
      const real = floor.cards.filter((card) => !floor.decoys!.includes(card));
      expect(real.length).toBe(1);
      expect(h.game.cardSpot).toEqual(real[0]!.spot);
      expect(floor.wanted).toContain(["red", "blue", "green", "yellow", "purple"][real[0]!.color]);
      expect(floor.wanted).toContain(["circle", "square", "triangle", "star"][real[0]!.symbol]);
      expect(floor.wanted).toContain(["one", "two", "three"][real[0]!.stripes - 1]);
      wanted.add(floor.wanted);
    }
    expect(wanted.size).toBeGreaterThan(30);
  });

  it("lets you take exactly the card you look at, real or fake, with the same prompt", () => {
    const { h, floor } = start();
    h.game.timer.frozen = true;
    for (const card of floor.decoys as Card[]) {
      faceCard(h, card);
      h.run(1 / 60);
      expect(h.hud().prompt).toBe("Take keycard");
      const before = floor.decoys!.filter((d) => d.taken).length;
      h.run(1 / 60, {}, true);
      expect(card.taken).toBe(true);
      expect(floor.decoys!.filter((d) => d.taken).length).toBe(before + 1);
      expect(h.game.hasCard).toBe(false);
      h.run(CONFIG.keycard.fakeWait);
    }
    expect(h.pops.every((pop) => pop === "-5")).toBe(true);
    expect(h.pops.length).toBe(59);
    faceCard(h, floor.cards.find((card) => !floor.decoys!.includes(card))!);
    h.run(1 / 60, {}, true);
    expect(h.game.hasCard).toBe(true);
  });

  it("takes the front card when you look at any part of it, never the one behind", () => {
    for (const up of [-0.12, 0, 0.12]) {
      for (const back of [0.7, 1, 1.2]) {
        const { h, floor } = start();
        // The front row faces the elevator, at 0.3 m before the middle of its table.
        const front = (floor.decoys as Card[]).find((card) => Math.abs(card.spot.z - 4.7) < 0.01)!;
        h.player.place(front.spot.x, 0, front.spot.z - back, 0);
        h.run(0.1);
        turnTo(h.player, front.spot.x, front.spot.y + up, front.spot.z);
        h.run(1 / 60, {}, true);
        expect(front.taken, `${up} up from ${back} m`).toBe(true);
      }
    }
  });

  it("forgets the wait between grabs on the next floor", () => {
    const { h, floor } = start();
    faceCard(h, floor.decoys![0] as Card);
    h.run(1 / 60, {}, true);
    h.game.startRun("again");
    expect((h.game as unknown as { grabWait: number }).grabWait).toBe(0);
  });

  it("makes you wait between grabs, so mashing E can't empty the clock", () => {
    const { h, floor } = start();
    faceCard(h, floor.decoys![0] as Card);
    h.run(CONFIG.keycard.fakeWait - 0.1, {}, true);
    expect(h.pops).toEqual(["-5"]);
  });

  it("leaves room to walk all the way around every table", () => {
    const { h, floor } = start();
    const grid = new NavGrid(floor.bounds, h.world.solids, 0.6);
    const field = grid.fieldTo(0, 0.7);
    for (const z of [3.7, 6.7, 10.1, 13.5, 16.9, 20.3]) for (const x of [-3.5, 0, 3.5]) expect(field[grid.cell(x, z)], `${x},${z}`).toBeGreaterThanOrEqual(0);
  });

  it("can be searched in time by someone who reads the poster", () => {
    let wins = 0;
    const runs = 30;
    for (let i = 0; i < runs; i++) {
      wins += Number(
        drive<Instance>(lostAndFound, { seed: `search-${i}`, seconds: SECONDS }, (state) => {
          const { h, floor, rng } = state;
          const real = floor.cards.find((card) => !floor.decoys!.includes(card))!;
          const table = floor.cards.filter((card) => card.color === real.color);
          const looked = new Set<Card>();
          const middle = table.reduce((sum, card) => sum + card.spot.z, 0) / table.length;
          const beside = (card: Card) => ({ x: card.spot.x, z: middle + Math.sign(card.spot.z - middle) * 1 });
          const slow = 2 + rng() * 2;
          let studied = 0;
          return (): Plan => {
            if (h.game.hasCard) return {};
            if (state.time < slow) return { wait: true };
            const { x, z } = h.player.pos;
            const here = table.filter((card) => !looked.has(card) && Math.hypot(beside(card).x - x, beside(card).z - z) < 1);
            if (here.length) {
              // Half a second to make out each card.
              if ((studied += 0.25) >= 0.5) {
                studied = 0;
                looked.add(here[0]!);
              }
              if (!looked.has(real)) return { wait: true };
            }
            if (looked.has(real)) return { goal: Math.hypot(beside(real).x - x, beside(real).z - z) < 0.6 ? undefined : beside(real) };
            const next = table.filter((card) => !looked.has(card)).sort((a, b) => Math.hypot(beside(a).x - x, beside(a).z - z) - Math.hypot(beside(b).x - x, beside(b).z - z))[0]!;
            return { goal: beside(next), sprint: true };
          };
        }).cleared,
      );
    }
    expect(wins / runs).toBeGreaterThanOrEqual(0.7);
  }, 60_000);
});
