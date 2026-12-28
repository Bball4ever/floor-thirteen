import { describe, expect, it } from "vitest";
import { CONFIG } from "../../src/config";
import { NavGrid } from "../../src/core/nav";
import lostAndFound, { VERSES } from "../../src/floors/lost-and-found.floor";
import { tally } from "./drive";
import { makeGame, turnTo } from "./harness";
import { type Card, type Instance, beside, faceCard, play, start } from "./players/lost-and-found";

describe("Lost and Found", () => {
  it("has 60 different cards, and its three verses fit exactly one, whatever the seed", () => {
    const wanted = new Set<string>();
    const has = (lines: readonly string[], posters: string[]): boolean => lines.some((line) => posters.includes(line));
    for (let i = 0; i < 200; i++) {
      const h = makeGame([lostAndFound], { seed: `lost-${i}` });
      const floor = h.game.instance as Instance;
      expect(floor.cards.length).toBe(60);
      expect(new Set(floor.cards.map((c) => `${c.color}/${c.symbol}/${c.stripes}`)).size).toBe(60);
      const real = floor.cards.filter((card) => !floor.decoys!.includes(card));
      expect(real.length).toBe(1);
      expect(h.game.cardSpot).toEqual(real[0]!.spot);
      // Only from what is written on the posters.
      const fits = floor.cards.filter((card) =>
        has(Object.values(VERSES.color)[card.color]!, floor.wanted) &&
        has(Object.values(VERSES.symbol)[card.symbol]!, floor.wanted) &&
        has(VERSES.stripes[card.stripes - 1]!, floor.wanted));
      expect(fits).toEqual(real);
      wanted.add(floor.wanted.join());
    }
    expect(wanted.size).toBeGreaterThan(150);
  });

  it("has verses that rhyme with their own missing word, never say it, and stay short", () => {
    /** Words that rhyme, by what they end the first line with. */
    const SOUNDS: Record<string, RegExp> = {
      red: /(overhead|head)$/, blue: /(knew|too)$/, green: /(between|seen)$/, yellow: /(fellow|mellow)$/, purple: /(sigh|you)$/,
      circle: /(found|ground)$/, square: /(there|care)$/, triangle: /(stop|nice)$/, star: /(far|car)$/,
      one: /(fun|done)$/, two: /(do|flew)$/, three: /(me|agree)$/,
    };
    const groups: [string, readonly string[]][] = [
      ...Object.entries(VERSES.color), ...Object.entries(VERSES.symbol), ...VERSES.stripes.map((verses, i): [string, readonly string[]] => [["one", "two", "three"][i]!, verses]),
    ];
    const all = groups.flatMap(([name, verses]) => verses.map((verse) => ({ name, verse })));
    expect(all.length).toBe(24);
    expect(new Set(all.map(({ verse }) => verse)).size).toBe(24);
    for (const { name, verse } of all) {
      const lines = verse.split("\n");
      expect(lines.length).toBe(2);
      expect(lines[0]!.replace(/\W+$/, ""), verse).toMatch(SOUNDS[name]!);
      expect(lines[1]).toMatch(/ ____\.$/);
      expect(verse.toLowerCase()).not.toMatch(new RegExp(`\\b${name}s?\\b`));
      for (const line of lines) expect(line.split(" ").length, line).toBeLessThan(15);
    }
  });

  it("scatters the cards: every color is spread over many tables, and no two visits match", () => {
    const layouts = new Set<string>();
    for (let i = 0; i < 30; i++) {
      const { floor } = start(`scatter-${i}`);
      const table = (card: Card): number => floor.tables.findIndex(({ x, z }) => Math.abs(card.spot.x - x) < 1 && Math.abs(card.spot.z - z) < 0.5);
      for (let color = 0; color < 5; color++) {
        expect(new Set(floor.cards.filter((card) => card.color === color).map(table)).size).toBeGreaterThanOrEqual(5);
      }
      layouts.add(floor.cards.map(({ spot }) => `${spot.x.toFixed(1)},${spot.z.toFixed(1)}`).join());
    }
    expect(layouts.size).toBe(30);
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
        // One with another card straight behind it.
        const front = (floor.decoys as Card[]).find((card) => card.side < 0 && floor.cards.some((other) => other.side > 0 && other.spot.x === card.spot.x && other.spot.z - card.spot.z < 1))!;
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

  it("leaves room to stand in front of every card and every poster", () => {
    for (let i = 0; i < 15; i++) {
      const { h, floor } = start(`room-${i}`);
      const grid = new NavGrid(floor.bounds, h.world.solids, 0.32, undefined, undefined, 0.1);
      const field = grid.fieldTo(0, 0.7);
      const open = (x: number, z: number): void => expect(field[grid.cell(x, z)], `${i}: ${x},${z}`).toBeGreaterThanOrEqual(0);
      for (const card of floor.cards) open(beside(card).x, beside(card).z);
      for (const { x, z } of floor.posters) open(Math.max(-7, Math.min(7, x)), z - 1);
    }
  });

  it("can be searched in time by someone who reads all three verses", () => {
    expect(tally(30, 0, play).cleared).toBeGreaterThanOrEqual(0.7);
  }, 60_000);
});
