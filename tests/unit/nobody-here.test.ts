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
  [/puddles|drum on the roof/, "rain"], [/carrot|gone by spring/, "snow"], [/Owls|before dawn/, "night"],
  [/crown|pajamas/, "wore"], [/birthday|the door/, "opened"], [/make it fly|a map/, "folded"],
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
      expect(floor.notebook).toEqual({ title: "The poem, line 1 of 3", heading: "", lines: [POEM[0]], enough: false });
      const words: string[] = [];
      for (let blank = 0; blank < 3; blank++) {
        const said = READ.filter(([hint]) => hint.test(floor.clue!)).map(([, word]) => word);
        expect(said.length, floor.clue).toBe(1);
        // It's on the board for that blank, and it goes into the poem.
        expect(floor.usables!.map(({ label }) => label)).toContain(`Choose \u201c${said[0]}\u201d`);
        floor.nextStep!()!.use();
        expect(floor.notebook!.lines[blank]).toContain(said[0]!.toUpperCase());
        words.push(said[0]!);
      }
      expect(floor.notebook!.enough).toBe(true);
      expect(h.pops).toEqual([]);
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
    for (const line of [...riddles.map(([, riddle]) => riddle), ...POEM]) expect(line.split(" ").length, line).toBeLessThan(15);
    for (const thing of LOST) {
      expect(POEM.join()).not.toMatch(new RegExp(`\\b${thing}\\b`));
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
      expect(h.hud().shadowLeft + h.hud().shadowRight).toBe(0);
      const near = floor.prints.prints.some(({ mesh }) => mesh.isEnabled() && Math.hypot(mesh.position.x - h.player.pos.x, mesh.position.z - h.player.pos.z) < 5);
      if (near) warned += 1 / 60;
    }
    expect(h.pops).toEqual(["-5"]);
    // Nothing but footprints gives it away, but they are there long enough to walk off: it is slower than a walk.
    expect(warned).toBeGreaterThan(1.5);
    expect(C.speed).toBeLessThan(CONFIG.player.walkSpeed);
    // It starts over from its corner, and its old footprints are gone.
    expect([nobody.x, nobody.z]).toEqual([0, 21]);
    expect(floor.prints.prints.some(({ mesh }) => mesh.isEnabled())).toBe(false);
  });

  it("sneaks up from behind on anyone who looks away, and charges from the front once seen", () => {
    /** From behind, and all of them, for people who never saw it and people who did. */
    const unseen = [0, 0];
    const met = [0, 0];
    const { h: room } = start();
    // Anywhere with open floor all around. Beside a wall there may be no way behind you.
    const open = [-6, -3, 0, 3, 6].flatMap((x) => [6, 9, 12, 15].map((z) => [x, z] as const))
      .filter(([x, z]) => [...room.world.solids].every((box) => box.minY > 1.7 || box.maxY < 0.1 || Math.max(box.minX - x, x - box.maxX, box.minZ - z, z - box.maxZ) > 1));
    expect(open.length).toBeGreaterThan(4);
    for (const [x, z] of open) {
      for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
        const { h, floor } = start();
        h.game.timer.frozen = true;
        h.player.place(x, 0, z, yaw);
        let last = { x: 0, z: 0 };
        let charged = false;
        for (let i = 0; i < 60 * 30 && !h.pops.length; i++) {
          last = { x: floor.nobody.x, z: floor.nobody.z };
          charged = floor.nobody.charge > 0;
          h.run(1 / 60);
        }
        expect(h.pops).toEqual(["-5"]);
        const count = charged ? met : unseen;
        count[1]!++;
        count[0]! += Number((last.x - x) * Math.sin(yaw) + (last.z - z) * Math.cos(yaw) < 0);
      }
    }
    expect(unseen[1]).toBeGreaterThan(5);
    expect(unseen[0]! / unseen[1]!).toBeGreaterThanOrEqual(0.8);
    expect(met[0]).toBe(0);
  }, 30_000);

  it("charges at anyone who looks its way, faster than it sneaks, and stops soon after they look away", () => {
    for (const [x, z] of [[0, 16], [2, 16], [-2, 16], [0, 17.5]] as const) {
      const { h, floor } = start();
      h.game.timer.frozen = true;
      h.run(CONFIG.floor.safeStart);
      h.player.place(x, 0, z, 0);
      h.run(0.5);
      expect(floor.nobody.charge).toBe(C.seen.speed);
      let last = { ...floor.nobody };
      for (let i = 0; i < 60 * 5 && !h.pops.length; i++) {
        last = { ...floor.nobody };
        h.run(1 / 60);
      }
      expect(h.pops).toEqual(["-5"]);
      expect(last.z).toBeGreaterThan(z);
    }
    const { h, floor } = start();
    h.run(CONFIG.floor.safeStart);
    h.player.place(0, 0, 12.5, 0);
    h.run(0.2);
    expect(floor.nobody.charge).toBeGreaterThan(0);
    h.player.place(0, 0, 9, Math.PI);
    h.run(C.seen.lingers + 0.1);
    expect(floor.nobody.charge).toBe(0);
    expect(C.seen.speed).toBeLessThan(CONFIG.player.walkSpeed);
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
    expect(floor.trail!.done).toBe(true);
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
    expect(h.pops).toEqual(["-5"]);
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
