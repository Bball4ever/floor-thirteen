import { describe, expect, it } from "vitest";
import { CONFIG } from "../../src/config";
import { NavGrid } from "../../src/core/nav";
import { EMPTY } from "../../src/floors/hiding";
import lostAndFound, { CLUES, COUNTS, FILES, PAIRS } from "../../src/floors/lost-and-found.floor";
import { tally } from "./drive";
import { makeGame, turnTo } from "./harness";
import { type Card, type Instance, beside, faceCard, play, start } from "./players/lost-and-found";

const orderings = (all: readonly string[]): string[][] => (all.length < 2 ? [[...all]] : all.flatMap((one) => orderings(all.filter((other) => other !== one)).map((rest) => [one, ...rest])));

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
  }, 30_000);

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
    const KNOWN = [/unicorn/, /bird/, /triangle/, /car/, /toes/, /bee/, /week/, /spider/, /cat/];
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

  it("takes seven steps before the search, and every one can be worked out from what is in the room", () => {
    // Written down separately from the floor.
    const FITS: Record<string, RegExp> = { shoe: /foot/, glasses: /eyes/, umbrella: /rain/, scissors: /paper/, hammer: /nail/, comb: /hair/, key: /door/ };
    expect(Object.keys(PAIRS).sort()).toEqual(Object.keys(FITS).sort());
    for (const [thing, line] of Object.entries(PAIRS)) expect(Object.keys(FITS).filter((one) => FITS[one]!.test(line)), line).toEqual([thing]);
    for (let i = 0; i < 60; i++) {
      const { h, floor } = start(`steps-${i}`);
      expect(floor.trail!.links.length).toBe(8);
      const { seen, hidden } = floor;
      const until = (at: number): void => {
        while (floor.trail!.at < at) floor.nextStep!()!.use();
      };
      // One thing for every drawer.
      expect(FILES.map(({ things }) => seen.waiting.filter((thing) => things.includes(thing as never)).length)).toEqual(FILES.map(() => 1));
      const letter = seen.filed[0]!.toUpperCase();
      const fits = FILES.filter(({ name }) => letter >= name[0]! && letter <= name[2]!);
      expect(fits.map(({ name }) => name)).toEqual([seen.file]);
      // The logbook allows exactly one order, and it is the one that works.
      until(4);
      expect(floor.notebook!.lines).toContain(seen.log);
      const orders = orderings(seen.hung).filter((order) => seen.log.split(". ").every((fact) => {
        const [one, two] = [...fact.matchAll(/[Tt]he (\w+)/g)].map(([, name]) => order.indexOf(name!));
        if (/first/.test(fact)) return one === 0;
        if (/last/.test(fact)) return one === 3;
        if (/right after/.test(fact)) return one === two! + 1;
        return /after/.test(fact) ? one! > two! : one! < two!;
      }));
      expect(orders.length, seen.log).toBe(1);
      for (const thing of orders[0]!) hidden.order.usables.find(({ label }) => label.endsWith(thing))!.use();
      expect(floor.trail!.at).toBe(5);
      until(6);
      expect(floor.clue).toContain(PAIRS[seen.answer]!);
      expect(seen.framed.filter((thing) => FITS[thing]!.test(floor.clue!))).toEqual([seen.answer]);
      expect(h.pops).toEqual([]);
    }
  });

  it("hides things in only a few of many places, and only the first empty one is free", () => {
    const { h, floor } = start();
    const { chairs, cabinet, shades, pots, frames } = floor.hidden;
    const all = [chairs, cabinet, shades, pots, frames];
    expect(all.flatMap((one) => one.all).length).toBeGreaterThanOrEqual(5 * all.length);
    // Nothing can be searched before a clue leads there.
    expect(floor.usables!.length).toBe(3);
    for (const [i, place] of [chairs, cabinet, shades, null, pots, frames].entries()) {
      while (floor.trail!.at <= i) floor.nextStep!()!.use();
      if (!place) continue;
      const right = place.step!;
      const wrong = place.usables.filter((other) => other !== right);
      const before = h.pops.length;
      for (const one of wrong) one.use();
      expect(h.pops.length - before).toBe(wrong.length - CONFIG.puzzle.freeLooks);
      expect(place.usables).toEqual([right]);
      expect(place.found).toBe(false);
    }
    for (const line of Object.values(EMPTY).flat()) expect(line.split(" ").length, line).toBeLessThan(15);
  });

  it("has one lamp out of step with the rest, all the time", () => {
    const { h, floor } = start();
    while (floor.trail!.at < 3) floor.nextStep!()!.use();
    const odd = floor.hidden.shades.all.indexOf(floor.nextStep!()!);
    const states = new Set<boolean>();
    for (let i = 0; i < 40; i++) {
      h.run(0.1);
      const rest = floor.lamps.filter((_, n) => n !== odd).map(({ lit }) => lit);
      expect(new Set(rest).size).toBe(1);
      expect(floor.lamps[odd]!.lit).toBe(!rest[0]);
      states.add(rest[0]!);
    }
    expect(states.size).toBe(2);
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
    h.game.timer.give(5000);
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
    // Every wrong one costs more, up to a point.
    expect(h.pops.slice(0, 4)).toEqual(["-10", "-20", "-30", "-30"]);
    expect(h.pops.slice(3).every((pop) => pop === "-30")).toBe(true);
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
    expect(h.pops).toEqual(["-10"]);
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
