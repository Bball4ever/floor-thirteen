import { describe, expect, it } from "vitest";
import { CONFIG } from "../../src/config";
import { secondsAt } from "../../src/game/run";
import quietPlease from "../../src/floors/quiet-please.floor";
import type { Usable } from "../../src/floors/types";
import { nameOfTale, TALES } from "../../src/puzzles/tales";
import { nameOf } from "../../src/puzzles/things";
import { makeGame, turnTo } from "./harness";
import type { Instance } from "./players/quiet-please";

/** Words that give each answer away in its summary, written separately from the stories. */
const CLUES: Record<string, { quote: RegExp; thing: RegExp; number: RegExp; many: number }> = {
  GOLDILOCKS: { quote: /porridge/, thing: /bowl/, number: /three bears/, many: 3 },
  "THE THREE LITTLE PIGS": { quote: /wolf blows/, thing: /brick/, number: /straw one and the stick one/, many: 2 },
  CINDERELLA: { quote: /until twelve/, thing: /slipper/, number: /Two mean stepsisters/, many: 2 },
  "LITTLE RED RIDING HOOD": { quote: /wolf.*nightcap/, thing: /basket/, number: /One wolf/, many: 1 },
  "SNOW WHITE": { quote: /asks her mirror/, thing: /apple/, number: /seven dwarfs/, many: 7 },
  "JACK AND THE BEANSTALK": { quote: /giant smells/, thing: /beans/, number: /only cow/, many: 1 },
  "HANSEL AND GRETEL": { quote: /house.*eating it/, thing: /gingerbread/, number: /Two lost children/, many: 2 },
  "THE TORTOISE AND THE HARE": { quote: /fast runner.*slow one/, thing: /medal/, number: /one nap/, many: 1 },
  RAPUNZEL: { quote: /hair/, thing: /hair/, number: /no stairs/, many: 0 },
};

describe("the stories in the library", () => {
  it("can all be worked out from the back cover alone", () => {
    expect(TALES.map(nameOfTale).sort()).toEqual(Object.keys(CLUES).sort());
    for (const tale of TALES) {
      const { quote, thing, number, many } = CLUES[nameOfTale(tale)]!;
      for (const clue of [quote, number]) expect(tale.summary.replace("no door and no stairs", "no stairs")).toMatch(clue);
      expect(tale.summary).toMatch(thing);
      expect(tale.count.many).toBe(many);
      expect(tale.summary.split(" ").length).toBeLessThanOrEqual(28);
      expect(tale.quote.split(" ").length).toBeLessThan(15);
      // No other story could want the same thing.
      const others = TALES.filter((other) => other !== tale);
      expect(others.filter(({ summary }) => summary.match(new RegExp(`\\b${tale.thing}s?\\b`))).map(nameOfTale)).toEqual([]);
    }
    for (const key of ["quote", "thing"] as const) expect(new Set(TALES.map((tale) => tale[key])).size).toBe(TALES.length);
  });
});

function start(seed = "test") {
  const h = makeGame([quietPlease], { seed });
  h.open();
  h.game.timer.frozen = true;
  const floor = h.game.instance as Instance;
  /** Walks up to something and presses the key, the way a player does. */
  const press = (usable: Usable): void => {
    const { spot, label } = usable;
    for (const [dx, dz] of [[0, -1.1], [0, 1.1], [1.1, 0], [-1.1, 0]] as const) {
      h.player.place(spot.x + dx, 0, spot.z + dz, 0);
      h.run(1 / 60);
      turnTo(h.player, spot.x, spot.y, spot.z);
      h.run(1 / 60);
      if (h.hud().prompt === label) return h.run(1 / 60, {}, true);
    }
    throw new Error(`Can't reach "${label}"`);
  };
  const find = (label: string): Usable => floor.usables!.find((one) => one.label === label)!;
  /** Each part, solved only from what is on the screen and in the room. */
  const parts = [
    () => {
      while (!floor.hunt.done) press(floor.hunt.step!);
      const pages = floor.hunt.notebook.lines.filter((line) => line.startsWith("Page")).sort();
      expect(pages.length).toBe(3);
      for (const page of pages) {
        const from = TALES.filter(({ quote }) => page.includes(quote));
        expect(from.length).toBe(1);
        press(find(`Pull out ${nameOfTale(from[0]!)}`));
        h.run(3);
      }
    },
    () => {
      for (const line of floor.notebook!.lines) {
        const tale = TALES.find((one) => line.includes(nameOfTale(one)))!;
        press(find(`Pick up the ${nameOf(tale.thing)}`));
        const book = floor.books.find((one) => one.tale === tale)!;
        press(floor.usables!.find(({ label, spot }) => label === `Put the ${nameOf(tale.thing)} here` && spot.x === book.x && Math.abs(spot.z - book.z) < 0.5)!);
      }
    },
    () => {
      floor.dials.forEach((dial, i) => {
        while (dial.value !== floor.asked[i]!.count.many) press(dial.usable);
      });
      press(find("Push the bookcase"));
    },
  ];
  return { h, floor, press, find, parts };
}

describe("the library escape room", () => {
  it("can be solved from what is in it, quietly, on every seed", () => {
    const sets = new Set<string>();
    for (let i = 0; i < 25; i++) {
      const { h, floor, parts } = start(`library-${i}`);
      sets.add(floor.torn.map(nameOfTale).sort().join());
      const clues = new Set<string>();
      for (const part of parts) {
        expect(floor.lock.open).toBe(false);
        clues.add(floor.clue!);
        expect(floor.clue!.split(" ").length).toBeLessThan(15);
        part();
        // Someone who takes their time never brings her.
        expect(floor.chasing).toBe(false);
      }
      expect(clues.size).toBe(3);
      expect(h.pops).toEqual([]);
      expect(floor.lock.open).toBe(true);
      expect(floor.notebook).toBe(null);
    }
    expect(sets.size).toBeGreaterThan(12);
  }, 30_000);

  it("opens both ways to the back of the library, and nothing before that does", () => {
    const { h, floor, parts, find, press } = start();
    const through = (x: number): number => {
      h.player.place(x, 0, 16.8, 0);
      h.run(1.2, { forward: 1 });
      return h.player.pos.z;
    };
    press(find("It won't move"));
    expect(h.pops).toEqual([]);
    for (const x of [-8.8, 2.25]) expect(through(x)).toBeLessThan(18);
    for (const part of parts) part();
    h.run(3);
    for (const x of [-8.8, 2.25]) expect(through(x)).toBeGreaterThan(18.5);
    for (const { mesh, open } of floor.secret) expect(mesh.position.x).toBeCloseTo(open);
    // Solved stays solved.
    h.run(CONFIG.floor.safeStart);
    h.player.place(0, 0, 9, 0);
    h.run(0.1);
    h.game.hit();
    expect(floor.lock.open).toBe(true);
    expect(through(-8.8)).toBeGreaterThan(18.5);
  });

  it("shows the back cover of the book in front of you, and of no other", () => {
    const { h, floor } = start();
    h.player.place(0, 0, 1, 0);
    h.run(1 / 60);
    expect(h.hud().notebook!.heading).toContain("Walk up to a book");
    for (const { tale, x, z } of floor.books) {
      h.player.place(x, 0, z - 1.1, 0);
      h.run(1 / 60);
      expect(h.hud().notebook!.heading).toBe(`${nameOfTale(tale)}. ${tale.summary}`);
    }
  });

  it("charges once for each wrong try, and it's loud", () => {
    const { h, floor, press, parts } = start();
    while (!floor.hunt.done) floor.hunt.step!.use();
    const pull = (n: number): void => {
      press(floor.books[n]!.usable);
      h.run(3);
    };
    pull(1);
    pull(0);
    expect(h.pops).toEqual([]);
    expect(floor.stage.pulled.length).toBe(2);
    press(floor.books[2]!.usable);
    h.run(1 / 60);
    expect(h.pops).toEqual(["-5"]);
    expect(floor.stage.pulled).toEqual([]);
    expect(floor.noise).toBeGreaterThan(CONFIG.library.wrongStory);
    h.run(8);
    for (const n of [0, 1, 2]) pull(n);
    expect(floor.stage.pagesBack).toBe(true);
    // The right things in the wrong stories.
    const wrong = [1, 2, 0].map((n) => floor.torn[n]!.thing);
    for (const [i, thing] of wrong.entries()) {
      press(floor.things.find(thing).usable);
      const { x, z } = floor.books[i]!;
      press(floor.usables!.find(({ label, spot }) => label.startsWith("Put") && spot.x === x && Math.abs(spot.z - z) < 0.5)!);
      h.run(2);
    }
    expect(h.pops).toEqual(["-5", "-5"]);
    expect(floor.things.slots.every(({ thing }) => thing === null)).toBe(true);
    parts[1]!();
    expect(floor.stage.thingsBack).toBe(true);
    h.run(5);
    // Nobody can push it open with the dials as they came, even when an answer is 0.
    press(floor.usables!.at(-1)!);
    expect(h.pops).toEqual(["-5", "-5", "-5"]);
    h.run(8);
    parts[2]!();
    expect(floor.lock.open).toBe(true);
    expect(h.pops).toEqual(["-5", "-5", "-5"]);
  });

  it("opens for anyone who already knows the answers, without a single page found", () => {
    const { h, floor, press, parts } = start();
    for (const n of [0, 1, 2]) {
      press(floor.books[n]!.usable);
      h.run(3);
    }
    expect(floor.hunt.done).toBe(false);
    expect(floor.stage.pagesBack).toBe(true);
    parts[1]!();
    h.run(5);
    parts[2]!();
    expect(floor.lock.open).toBe(true);
    expect(h.pops).toEqual([]);
  });

  it("puts the books back after a hit if they weren't all out", () => {
    const { h, floor } = start();
    while (!floor.hunt.done) floor.hunt.step!.use();
    floor.nextStep!()!.use();
    h.run(CONFIG.floor.safeStart);
    h.player.place(0, 0, 9, 0);
    h.run(0.1);
    h.game.hit();
    expect(floor.stage.pulled).toEqual([]);
    expect(floor.hunt.done).toBe(true);
  });

  it("puts its lecterns and tables in the Librarian's way, too", () => {
    const { h, floor } = start();
    const stands = h.scene.meshes.filter((mesh) => mesh.name === "lectern").map((mesh) => mesh.position);
    expect(stands.length).toBe(6);
    for (const stand of stands) {
      floor.librarian.place(stand.x, stand.z + 1.5);
      h.player.place(stand.x, 0, stand.z - 1.5, 0);
      for (let i = 0; i < 120; i++) {
        floor.librarian.chase(1 / 60);
        expect(Math.abs(floor.librarian.x - stand.x) < 0.35 && Math.abs(floor.librarian.z - stand.z) < 0.3, `${stand.x}`).toBe(false);
      }
    }
  });

  it("never sends her through a bookcase that is still shut", () => {
    const { h, floor } = start();
    h.run(CONFIG.floor.safeStart);
    for (const [x, z] of [[0, 3], [-8, 9], [8, 9], [0, 15], [-8.8, 16.5], [2.2, 16]] as const) {
      h.player.place(x, 0, z, 0);
      h.run(0.1);
      floor.noise = 0.95;
      h.run(1 / 60, { jump: true });
      expect(floor.chasing).toBe(true);
      for (let i = 0; i < 240 && floor.chasing; i++) {
        h.run(1 / 60);
        expect(floor.librarian.z, `${x},${z}`).toBeLessThan(18);
      }
      floor.noise = 0;
      h.run(CONFIG.floor.hitProtection);
    }
  });

  it("has its fallen books stacked again, but never while you're near", () => {
    const { h, floor } = start();
    const { box } = floor.piles[0]!;
    const x = (box.minX + box.maxX) / 2;
    h.player.place(x, 0, box.minZ - 0.8, 0);
    h.run(0.6, { forward: 1 });
    expect(floor.piles[0]!.down).toBe(true);
    h.run(CONFIG.library.restack.seconds + 2);
    expect(floor.piles[0]!.down).toBe(true);
    h.player.place(-8, 0, 1.5, 0);
    h.run(0.1);
    expect(floor.piles[0]!.down).toBe(false);
  });

  it("gives an escape room's worth of time, even last on Hard", () => {
    expect(secondsAt(12, quietPlease, [], CONFIG.difficulty.hard)).toBeGreaterThanOrEqual(220);
  });
});
