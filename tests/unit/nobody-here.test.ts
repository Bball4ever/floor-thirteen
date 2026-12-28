import { describe, expect, it } from "vitest";
import { CONFIG } from "../../src/config";
import nobodyHere from "../../src/floors/nobody-here.floor";
import { readFileSync } from "node:fs";
import { tally } from "./drive";
import { play, start } from "./players/nobody-here";

const C = CONFIG.nobody;

/** What a person would say it needs, from each note alone. */
const READ: [RegExp, string][] = [
  [/wet|hand over its head|raining/, "umbrella"], [/bumps into|bulbs|little light/, "candle"], [/frost|chatter|coat/, "blanket"],
  [/small bed|hug|best friend/, "teddy"], [/digs|mailman|good boy/, "bone"], [/story|sign|library/, "book"],
];

describe("Nobody Here", () => {
  it("gives three notes that all point to the one thing it wants, and all six come up", () => {
    const wishes = new Set<string>();
    for (let i = 0; i < 60; i++) {
      const { h, floor } = start(`wish-${i}`);
      const notes = h.scene.meshes.filter((mesh) => mesh.name.startsWith("note-"));
      expect(notes.length).toBe(3);
      expect(floor.things.all.map(({ picture }) => picture).sort()).toEqual(READ.map(([, name]) => name).sort());
      wishes.add(floor.wish);
    }
    expect(wishes.size).toBe(6);
    const troubles = [...readFileSync("src/floors/nobody-here.floor.ts", "utf8").matchAll(/^ {2}(\w+): \["(.*)", "(.*)", "(.*)"\],$/gm)];
    expect(troubles.length).toBe(6);
    for (const [, wish, ...notes] of troubles) for (const note of notes) {
      expect(READ.filter(([hint]) => hint.test(note)).map(([, name]) => name), note).toEqual([wish]);
      expect(note.split(" ").length).toBeLessThan(15);
    }
  });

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

  it.each([0, 1, 2, 3])("is fair to someone who reads the notes and rough on guessing, keycard spot %i", (spot) => {
    const reader = tally(12, spot, play(true));
    const guesser = tally(12, spot, play(false));
    expect(reader.cleared).toBeGreaterThanOrEqual(0.7);
    expect(guesser.cleared).toBeLessThanOrEqual(reader.cleared - 0.25);
    expect(guesser.hits).toBeGreaterThan(reader.hits + 0.5);
  }, 60_000);
});
