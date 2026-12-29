import { describe, expect, it } from "vitest";
import { CONFIG } from "../../src/config";
import nobodyHere from "../../src/floors/nobody-here.floor";
import { BLANKS, fillings, LOST, POEM } from "../../src/puzzles/poem";
import { tally } from "./drive";
import { turnTo } from "./harness";
import { play, start } from "./players/nobody-here";

const C = CONFIG.nobody;

/** The word a person would say, from its riddle alone. */
const READ: [RegExp, string][] = [
  [/fall all day|drum on the roof/, "rain"], [/carrot|gone by spring/, "snow"], [/Owls|before dawn/, "night"],
  [/crown|every shirt/, "wore"], [/birthday|the door/, "opened"], [/make it fly|once it was dry/, "folded"],
  [/A nail|nods/, "head"], [/a yard|toes/, "feet"], [/shrug|Parrots/, "shoulders"], [/stand up|Cats/, "lap"],
];

/** What a person would bring for each filled-in line. */
const ABOUT: Record<string, string[]> = {
  rain: ["hat", "shoe", "umbrella"], snow: ["hat", "shoe", "scarf", "blanket"], night: ["book", "blanket"],
  wore: ["hat", "shoe", "scarf"], opened: ["umbrella", "book"], folded: ["umbrella", "scarf", "blanket"],
  head: ["hat", "umbrella"], feet: ["shoe", "blanket"], shoulders: ["scarf", "blanket"], lap: ["book", "blanket"],
};

describe("the poem in Nobody Here", () => {
  it("settles on the one thing it wants once every word is in, and never with a single word", () => {
    const wishes = new Set<string>();
    const poems = new Set<string>();
    for (let i = 0; i < 80; i++) {
      const { h, floor } = start(`wish-${i}`);
      expect(h.hud().notebook ?? floor.notebook).toEqual({ heading: POEM, lines: [], enough: false });
      while (!floor.notebook!.enough) floor.nextStep!()!.use();
      // The poem has three blanks, so riddles for any other don't matter.
      const mine = floor.notebook!.lines.filter((line) => POEM.includes(line.slice(0, 3))).sort();
      expect(mine.length).toBe(3);
      const words = mine.map((riddle) => {
        const said = READ.filter(([hint]) => hint.test(riddle)).map(([, word]) => word);
        expect(said.length, riddle).toBe(1);
        return said[0]!;
      });
      expect(words).toEqual(floor.poem.words);
      const lying = floor.things.all.map(({ picture }) => picture as string);
      expect(new Set(lying).size).toBe(6);
      expect(lying.filter((thing) => words.every((word) => ABOUT[word]!.includes(thing)))).toEqual([floor.wish]);
      for (const word of words) expect(lying.filter((thing) => ABOUT[word]!.includes(thing)).length, word).toBeGreaterThan(1);
      wishes.add(floor.wish);
      poems.add(words.join());
    }
    expect(wishes.size).toBe(6);
    expect(poems.size).toBeGreaterThan(8);
  });

  it("has short lines, and riddles that never say their own word", () => {
    const riddles = BLANKS.flatMap((blank) => Object.entries(blank).flatMap(([word, { riddles }]) => riddles.map((riddle) => [word, riddle] as const)));
    expect(new Set(riddles.map(([, riddle]) => riddle)).size).toBe(20);
    for (const [word, riddle] of riddles) expect(riddle.toLowerCase()).not.toContain(word);
    for (const line of [...riddles.map(([, riddle]) => riddle), ...POEM.split("\n")]) expect(line.split(" ").length, line).toBeLessThan(15);
    for (const thing of LOST) {
      expect(POEM).not.toMatch(new RegExp(`\\b${thing}\\b`));
      expect(fillings(thing).length, thing).toBeGreaterThan(0);
    }
  });
});

describe("Nobody Here", () => {
  it("can't be seen, only its footprints, and always comes for you", () => {
    const { h, floor } = start();
    h.player.place(8, 0, 10, 0);
    h.run(CONFIG.floor.safeStart - 0.1);
    const { nobody } = floor;
    expect([nobody.x, nobody.z]).toEqual([0, 21]);
    h.run(1.5);
    expect(nobody.mesh.isEnabled()).toBe(false);
    expect(floor.prints.prints.filter(({ mesh }) => mesh.isEnabled()).length).toBeGreaterThan(5);
    let warned = 0;
    for (let i = 0; i < 60 * 15 && !h.pops.length; i++) {
      h.run(1 / 60);
      if (h.hud().shadowLeft + h.hud().shadowRight > 0) warned += 1 / 60;
    }
    expect(h.pops).toEqual(["-10"]);
    // Long enough to walk away: it is slower than a walk.
    expect(warned).toBeGreaterThan(1.5);
    expect(C.speed).toBeLessThan(CONFIG.player.walkSpeed);
    // It starts over from its corner, and its old footprints are gone.
    expect([nobody.x, nobody.z]).toEqual([0, 21]);
    expect(floor.prints.prints.some(({ mesh }) => mesh.isEnabled())).toBe(false);
  });

  it("lets anyone who already knows bring the right thing, without a single word found", () => {
    const { h, floor } = start();
    h.run(CONFIG.floor.safeStart);
    const thing = floor.things.all.find(({ picture }) => picture === floor.wish)!;
    h.game.timer.frozen = true;
    h.player.place(thing.home.x, 0, thing.home.z - 0.9, 0);
    turnTo(h.player, thing.home.x, thing.home.y, thing.home.z);
    h.run(1 / 60, {}, true);
    expect(floor.things.held).toBe(thing);
    // It comes and gets it.
    h.player.place(0, 0, 18, 0);
    h.run(5);
    expect(floor.hunt.done).toBe(false);
    expect(floor.lock.open).toBe(true);
    expect(h.pops).toEqual([]);
  });

  it("hits anyone with the wrong thing, and takes it back", () => {
    const { h, floor } = start();
    h.run(CONFIG.floor.safeStart);
    const wrong = floor.things.all.find(({ picture }) => picture !== floor.wish)!;
    wrong.usable.use();
    h.player.place(0, 0, 18, 0);
    h.run(5);
    expect(h.pops).toEqual(["-10"]);
    expect(floor.things.held).toBe(null);
    expect(wrong.at).toEqual(wrong.home);
    expect(floor.lock.open).toBe(false);
    expect(h.game.instance.outOfReach!()).toBe("Locked");
  });

  it("calms down for the right thing, for good, and unlocks the card", () => {
    const { h, floor } = start();
    h.run(CONFIG.floor.safeStart);
    const right = floor.things.all.find(({ picture }) => picture === floor.wish)!;
    right.usable.use();
    h.player.place(0, 0, 18, 0);
    h.run(5);
    expect(h.pops).toEqual([]);
    expect(floor.lock.open).toBe(true);
    expect(h.game.instance.outOfReach!()).toBe("");
    expect(floor.nobody.mesh.isEnabled()).toBe(true);
    expect(right.mesh.isEnabled()).toBe(true);
    expect(h.hud().carrying).toBe(null);
    // It never bothers anyone again, even up close.
    h.player.place(floor.nobody.x, 0, floor.nobody.z - 0.2, 0);
    h.run(10);
    expect(h.pops).toEqual([]);
    // The next visit starts all over.
    h.game.jumpTo(nobodyHere.id);
    h.open();
    expect(h.game.instance.outOfReach!()).toBe("Locked");
  });

  it.each([0, 1, 2, 3])("is fair to someone who solves the poem and rough on guessing, keycard spot %i", (spot) => {
    const reader = tally(12, spot, play(true));
    const guesser = tally(12, spot, play(false));
    expect(reader.cleared).toBeGreaterThanOrEqual(0.7);
    expect(guesser.cleared).toBeLessThanOrEqual(reader.cleared - 0.25);
    expect(guesser.hits).toBeGreaterThan(reader.hits + 0.5);
  }, 60_000);
});
