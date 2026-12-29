import { describe, expect, it } from "vitest";
import { CONFIG } from "../../src/config";
import { NavGrid } from "../../src/core/nav";
import lostAndFound, { CLUES, COUNTS } from "../../src/floors/lost-and-found.floor";
import { tally } from "./drive";
import { makeGame, turnTo } from "./harness";
import { type Card, type Instance, beside, faceCard, play, start } from "./players/lost-and-found";

describe("Lost and Found", () => {
  it("has 60 different cards, and its clues fit exactly one, whatever the seed", () => {
    const wanted = new Set<string>();
    const has = (lines: readonly string[], posters: readonly string[]): boolean => lines.some((line) => posters.includes(line));
    for (let i = 0; i < 200; i++) {
      const h = makeGame([lostAndFound], { seed: `lost-${i}` });
      const floor = h.game.instance as Instance;
      expect(floor.cards.length).toBe(60);
      expect(new Set(floor.cards.map((c) => `${c.color}/${c.symbol}/${c.stripes}`)).size).toBe(60);
      const real = floor.cards.filter((card) => !floor.decoys!.includes(card));
      expect(real.length).toBe(1);
      expect(h.game.cardSpot).toEqual(real[0]!.spot);
      // Only from what the clues say, and what hangs on the far wall.
      while (!floor.trail!.done) floor.nextStep!()!.use();
      const notes = floor.notebook!.lines;
      const lost = floor.clue!.match(/one stripe for every (\w+) on the far wall/)![1]!;
      const stripes = floor.wall.filter((picture) => picture === lost).length;
      const fits = floor.cards.filter((card) =>
        has(Object.values(CLUES.color)[card.color]!, notes) &&
        has(Object.values(CLUES.symbol)[card.symbol]!, notes) &&
        card.stripes === stripes);
      expect(fits).toEqual(real);
      wanted.add(notes.join() + floor.clue);
    }
    expect(wanted.size).toBeGreaterThan(150);
  });

  it("has short notes about things everybody knows, each for one answer, and none says it outright", () => {
    /** What each note leans on, written separately from the notes. */
    const KNOWN: Record<string, RegExp> = {
      red: /fire truck|stop sign/, blue: /sky at noon|blueberry/, green: /frog|grass/, yellow: /banana|school bus/, purple: /grape juice|red and blue/,
      circle: /roll|no corners/, square: /side of a box|four corners/, triangle: /slice of pizza|three corners/, star: /at night|sheriff/,
    };
    const groups: [string, readonly string[]][] = [
      ...Object.entries(CLUES.color), ...Object.entries(CLUES.symbol),
    ];
    const all = groups.flatMap(([name, notes]) => notes.map((note) => ({ name, note })));
    expect(all.length).toBe(18);
    expect(new Set(all.map(({ note }) => note)).size).toBe(18);
    for (const { name, note } of all) {
      expect(Object.keys(KNOWN).filter((one) => note.match(KNOWN[one]!)), note).toEqual([name]);
      expect(note.toLowerCase()).not.toMatch(new RegExp(`\\b${name}s?\\b`));
      expect(note.split(" ").length, note).toBeLessThan(15);
    }
  });

  it("asks for a number anybody can count to, and only the counter's own answer works", () => {
    // Written down separately from the floor.
    const KNOWN = [/unicorn/, /bird/, /triangle/, /car/, /hand/, /bee/, /week/, /spider/, /cat/];
    COUNTS.forEach((line, i) => expect(KNOWN.map((one, n) => (one.test(line) ? n + 1 : 0)).filter(Boolean), line).toEqual([i + 1]));
    const numbers = new Set<string>();
    for (let i = 0; i < 40; i++) {
      const { h, floor } = start(`number-${i}`);
      const [first, second] = floor.clue!.match(/First: (.*?)\. Then: (.*?)\./)!.slice(1).map((line) => COUNTS.indexOf(line as never) + 1);
      expect(first).toBeGreaterThan(0);
      expect(second).toBeGreaterThan(0);
      const [one, two, bell] = floor.usables!;
      for (let n = 0; n <= first!; n++) one!.use();
      for (let n = 0; n <= second!; n++) two!.use();
      bell!.use();
      expect(floor.trail!.at).toBe(1);
      expect(h.pops).toEqual([]);
      numbers.add(`${first}${second}`);
    }
    expect(numbers.size).toBeGreaterThan(20);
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

  it("leaves room to stand in front of every card", () => {
    for (let i = 0; i < 15; i++) {
      const { h, floor } = start(`room-${i}`);
      const grid = new NavGrid(floor.bounds, h.world.solids, 0.32, undefined, undefined, 0.1);
      const field = grid.fieldTo(0, 0.7);
      const open = (x: number, z: number): void => expect(field[grid.cell(x, z)], `${i}: ${x},${z}`).toBeGreaterThanOrEqual(0);
      for (const card of floor.cards) open(beside(card).x, beside(card).z);
    }
  });

  it("can be searched in time by someone who follows the clues", () => {
    expect(tally(30, 0, play).cleared).toBeGreaterThanOrEqual(0.7);
  }, 60_000);
});
