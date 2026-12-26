import { describe, expect, it } from "vitest";
import { CONFIG } from "../../src/config";
import { NavGrid } from "../../src/core/nav";
import lostAndFound from "../../src/floors/lost-and-found.floor";
import { tally } from "./drive";
import { makeGame } from "./harness";
import { type Card, type Instance, faceCard, play, start } from "./players/lost-and-found";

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
    expect(tally(30, 0, play).cleared).toBeGreaterThanOrEqual(0.7);
  }, 60_000);
});
