import { describe, expect, it } from "vitest";
import { CONFIG } from "../../src/config";
import { secondsAt } from "../../src/game/run";
import quietPlease from "../../src/floors/quiet-please.floor";
import type { Usable } from "../../src/floors/types";
import { nameOfTale, TALES } from "../../src/puzzles/tales";
import { ordersThatFit } from "../../src/puzzles/lineup";
import { makeGame, turnTo } from "./harness";
import type { Instance } from "./players/quiet-please";

/** Words that give each answer away in its summary, written separately from the stories. */
const CLUES: Record<string, { quote: RegExp; number: RegExp; many: number }> = {
  GOLDILOCKS: { quote: /Too hot, too cold/, number: /three bears/, many: 3 },
  "THE THREE LITTLE PIGS": { quote: /wolf blows/, number: /two houses/, many: 2 },
  CINDERELLA: { quote: /until midnight/, number: /two mean stepsisters/, many: 2 },
  "LITTLE RED RIDING HOOD": { quote: /grandmother.*wolf/, number: /one wolf/, many: 1 },
  "SNOW WHITE": { quote: /talking mirror/, number: /seven dwarfs/, many: 7 },
  "JACK AND THE BEANSTALK": { quote: /giant/, number: /only cow/, many: 1 },
  "HANSEL AND GRETEL": { quote: /eat a house/, number: /Two lost children/, many: 2 },
  "THE TORTOISE AND THE HARE": { quote: /race.*slow one wins/, number: /one nap/, many: 1 },
  RAPUNZEL: { quote: /hair/, number: /no stairs/, many: 0 },
};

describe("the stories in the library", () => {
  it("can all be worked out from the back cover alone", () => {
    expect(TALES.map(nameOfTale).sort()).toEqual(Object.keys(CLUES).sort());
    for (const tale of TALES) {
      const { quote, number, many } = CLUES[nameOfTale(tale)]!;
      for (const clue of [quote, number]) expect(tale.summary).toMatch(clue);
      // No other back cover fits the same quote.
      expect(TALES.filter(({ summary }) => summary.match(quote))).toEqual([tale]);
      expect(tale.count.many).toBe(many);
      expect(tale.summary.split(" ").length).toBeLessThanOrEqual(15);
      expect(tale.ending.split(" ").length).toBeLessThanOrEqual(8);
      expect(tale.quote.split(" ").length).toBeLessThan(15);
    }
    expect(new Set(TALES.map(({ quote }) => quote)).size).toBe(TALES.length);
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
      for (let i = 0; i < 3; i++) {
        const from = TALES.filter(({ quote }) => floor.clue!.includes(quote));
        expect(from.length).toBe(1);
        press(find(`Pull out ${nameOfTale(from[0]!)}`));
        h.run(3);
      }
    },
    () => {
      floor.dials.forEach((dial, i) => {
        while (dial.value !== floor.asked[i]!.count.many) press(dial.usable);
      });
      press(find("Push the bookcase"));
      h.run(3);
    },
    () => {
      const from = TALES.filter(({ ending }) => floor.clue!.includes(ending));
      expect(from.length).toBe(1);
      expect(floor.told).toContain(from[0]);
      // The notes about the lamps leave one way for the stories to stand.
      const fits = ordersThatFit(floor.told, floor.shelving);
      expect(fits).toEqual([floor.told]);
      for (const { text } of floor.shelving) expect(floor.notebook!.lines.join("\n")).toContain(text);
      press(find(`Look under lamp ${fits[0]!.indexOf(from[0]!) + 1}`));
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
      expect(floor.notebook!.enough).toBe(true);
    }
    expect(sets.size).toBeGreaterThan(12);
  }, 30_000);

  it("opens both ways to the back of the library, and nothing before that does", () => {
    const { h, floor, parts } = start();
    const through = (x: number): number => {
      h.player.place(x, 0, 16.8, 0);
      h.run(1.2, { forward: 1 });
      return h.player.pos.z;
    };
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
    const wrong = floor.usables!.find((one) => one !== floor.nextStep!())!;
    press(wrong);
    h.run(1 / 60);
    expect(h.pops).toEqual(["-5"]);
    expect(floor.noise).toBeGreaterThan(CONFIG.library.wrongStory - 0.05);
    // It isn't offered for this page again, and nothing that was right is lost.
    expect(floor.usables).not.toContain(wrong);
    expect(floor.stage.pulled).toEqual([]);
    h.run(8);
    parts[0]!();
    expect(floor.stage.pagesBack).toBe(true);
    h.run(5);
    // Nobody can push it open with the dials as they came, even when an answer is 0.
    press(floor.usables!.find(({ label }) => label === "Push the bookcase")!);
    expect(h.pops).toEqual(["-5", "-5"]);
    h.run(8);
    parts[1]!();
    parts[2]!();
    expect(floor.lock.open).toBe(true);
    expect(h.pops).toEqual(["-5", "-5"]);
  });

  it("opens for anyone who already knows the numbers, without a single page", () => {
    const { h, floor, parts } = start();
    parts[1]!();
    expect(floor.stage.pulled.length).toBe(0);
    expect(floor.opened).toBe(true);
    parts[2]!();
    expect(floor.lock.open).toBe(true);
    expect(h.pops).toEqual([]);
  });

  it("keeps the books that are out after a hit", () => {
    const { h, floor, press } = start();
    press(floor.nextStep!()!);
    h.run(CONFIG.floor.safeStart);
    h.player.place(0, 0, 9, 0);
    h.run(0.1);
    h.game.hit();
    expect(floor.stage.pulled.length).toBe(1);
    expect(floor.clue).toContain(floor.torn[1]!.quote);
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
