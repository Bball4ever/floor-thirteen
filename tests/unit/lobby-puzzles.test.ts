import { describe, expect, it } from "vitest";
import { CONFIG } from "../../src/config";
import { NavGrid } from "../../src/core/nav";
import { makeRng } from "../../src/core/rng";
import { FLOORS } from "../../src/floors";
import { LOBBY, NIGHT_LOBBY } from "../../src/floors/lobby";
import { BELL, BOOK, CHAIRS, PLANTS, type LobbyPuzzles } from "../../src/floors/lobby-puzzles";
import { NIGHT_ROOF, ROOF } from "../../src/floors/roof";
import type { Portraits } from "../../src/floors/portraits";
import testRoom from "../../src/floors/test-room.floor";
import type { FloorInstance, Usable } from "../../src/floors/types";
import { FRESH, parseProgress, ProgressStore } from "../../src/game/perks";
import { COUNTED, EVERY_ORDER, flip, makeKeyOrder, makeBellVerse, makeBulbs, makeClockNotes, solveBulbs } from "../../src/puzzles/lobby";
import { makeGame, turnTo, walkForCard } from "./harness";

const words = (text: string): number => text.split(/\s+/).length;
const { lobby: L } = CONFIG;

describe("the puzzles", () => {
  it("the verse always adds up to the rings, by counting what it names", () => {
    const seen = new Set<number>();
    for (let i = 0; i < 300; i++) {
      const { lines, rings } = makeBellVerse(makeRng(`bell-${i}`), L.mostRings);
      const value = (line: string) => Object.values(COUNTED).find(({ text }) => line.includes(text))!.count;
      const extra = !lines[2] ? 0 : lines[2].startsWith("And one") ? 1 : 2;
      expect(value(lines[0]!) + (lines[1]!.startsWith("but skip") ? -1 : 1) * value(lines[1]!) + extra).toBe(rings);
      expect(rings).toBeGreaterThan(1);
      expect(rings).toBeLessThanOrEqual(L.mostRings);
      for (const line of lines) expect(words(line)).toBeLessThan(15);
      seen.add(rings);
    }
    expect(seen.size).toBeGreaterThan(4);
  });

  it("the porter's notes leave one order, and every note is needed", () => {
    const seen = new Set<string>();
    for (let i = 0; i < 300; i++) {
      const { order, notes } = makeKeyOrder(makeRng(`keys-${i}`));
      const left = (some: typeof notes) => EVERY_ORDER.filter((one) => some.every((note) => note.fits(one)));
      expect(left(notes)).toEqual([order]);
      expect(notes.length).toBeGreaterThan(1);
      for (const note of notes) {
        expect(left(notes.filter((one) => one !== note)).length).toBeGreaterThan(1);
        expect(words(note.text)).toBeLessThan(15);
      }
      seen.add(order.join());
    }
    expect(seen.size).toBe(24);
  });

  it("yesterday's paper leads to one hour, however it's read", () => {
    const names = ["one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
    const seen = new Set<number>();
    for (let i = 0; i < 300; i++) {
      const { lines, hour } = makeClockNotes(makeRng(`clock-${i}`));
      const known = new Map<string, number>();
      // Keep reading until nothing new turns up, the way anyone would.
      for (let round = 0; round < 4; round++) {
        for (const line of lines) {
          const fixed = line.match(/^(.*) at (\w+)\.$/);
          if (fixed) known.set(fixed[1]!.toLowerCase(), names.indexOf(fixed[2]!) + 1);
          const hung = line.match(/^(.*) (\w+) hours? (after|before) (.*)\.$/);
          const from = hung && known.get(hung[4]!.toLowerCase());
          if (hung && from !== null && from !== undefined) known.set(hung[1]!.toLowerCase(), from + (hung[3] === "after" ? 1 : -1) * (names.indexOf(hung[2]!) + 1));
        }
      }
      // Three things, and every one of them is needed.
      expect(known.size).toBe(3);
      expect(lines.length).toBe(4);
      const asked = known.get(lines.at(-1)!.match(/^This clock stopped when (.*)\.$/)![1]!.toLowerCase())!;
      expect((((asked - 1) % 12) + 12) % 12, lines.join(" ")).toBe(hour - 1);
      expect(hour).toBeGreaterThan(0);
      for (const line of lines) expect(words(line)).toBeLessThan(15);
      seen.add(hour);
    }
    expect(seen.size).toBe(12);
  });

  it("the bulbs can always be lit, but never in one or two flips", () => {
    for (let i = 0; i < 200; i++) {
      const bulbs = makeBulbs(makeRng(`bulbs-${i}`), L.bulbs);
      const presses = solveBulbs(bulbs)!;
      expect(presses.length).toBeGreaterThan(2);
      expect(presses.reduce<readonly boolean[]>((now, at) => flip(now, at), bulbs).every(Boolean)).toBe(true);
    }
  });
});

describe.each([["day", LOBBY], ["night", NIGHT_LOBBY]] as const)("the lobby by %s", (_name, start) => {
  const arrive = (seed = "lobby") => {
    const h = makeGame(FLOORS, { seed, lobby: start });
    h.game.startRun(seed, true);
    const lobby = h.game.instance as FloorInstance & { puzzles: LobbyPuzzles };
    const grid = new NavGrid(lobby.bounds, h.world.solids, CONFIG.player.halfWidth + 0.02);
    const field = grid.fieldTo(0, 0.7);
    /** Stands somewhere the player can really walk to, looks at it, and presses the key. */
    const press = (label: string, presses = 1): void => {
      const usable = lobby.usables!.find((one: Usable) => one.label === label)!;
      expect(usable, label).toBeDefined();
      const { spot } = usable;
      for (let turn = 0; turn < 24; turn++) {
        const [x, z] = [spot.x + 1.1 * Math.sin((turn * Math.PI) / 12), spot.z + 1.1 * Math.cos((turn * Math.PI) / 12)];
        if (Math.abs(x) > 6.5 || z < 0.5 || (field[grid.cell(x, z)] ?? -1) < 0) continue;
        h.player.place(x, 0, z, 0);
        turnTo(h.player, spot.x, spot.y, spot.z);
        h.run(1 / 60);
        if (h.hud().prompt !== label) continue;
        for (let i = 0; i < presses; i++) h.run(1 / 60, {}, true);
        return;
      }
      throw new Error(`Nobody can reach "${label}"`);
    };
    return { h, lobby, press };
  };

  it("really has as many of everything as the verse counts on", () => {
    const { h } = arrive();
    expect(PLANTS.length).toBe(COUNTED.plants.count);
    expect(h.scene.meshes.filter((mesh) => mesh.name === "room-key" && !mesh.parent).length).toBe(COUNTED.keys.count);
    expect(CHAIRS.length).toBe(COUNTED.chairs.count);
    expect(3 * 2).toBe(COUNTED.lamps.count);
  });

  it("the bell is answered after the right number of rings, and only then", () => {
    const { h, lobby, press } = arrive();
    const { bell } = lobby.puzzles;
    press("Ring the bell");
    h.run(L.bellWait + 0.1);
    expect(bell.solved).toBe(false);
    expect(h.hud().line).toContain("guest book");
    press("Read the guest book");
    h.run(1 / 60);
    expect(h.hud().notebook!.lines).toEqual(bell.verse.lines);
    press("Ring the bell");
    for (let i = 1; i < bell.verse.rings; i++) h.run(1 / 60, {}, true);
    expect(bell.solved).toBe(false);
    h.run(L.bellWait + 0.1);
    expect(bell.solved).toBe(true);
    expect(lobby.gifts).toEqual(["thick-skin"]);
  });

  it("the keys turn in the porter's order, from a note behind a plant", () => {
    for (const seed of ["one", "two", "three", "four", "five"]) {
      const { h, lobby, press } = arrive(seed);
      const { keys } = lobby.puzzles;
      const turn = (order: readonly string[]) => order.forEach((name) => press(`Turn the ${name} key`));
      turn([...keys.answer.order].reverse());
      expect(keys.solved).toBe(false);
      expect(h.hud().line).toContain("plant");
      for (let i = 0; !keys.read; i++) {
        expect(i).toBeLessThan(PLANTS.length);
        press("Look behind the plant");
      }
      turn(keys.answer.order);
      h.run(1 / 60);
      expect(h.hud().notebook!.lines).toEqual(keys.answer.notes.map(({ text }) => text));
      expect(keys.solved).toBe(true);
      expect(lobby.gifts).toEqual(["good-shoes"]);
    }
  });

  it("the clock starts at the hour the paper leads to, and slides back from any other", () => {
    const { h, lobby, press } = arrive();
    const { clock } = lobby.puzzles;
    const wind = () => lobby.usables!.find(({ label }) => label.startsWith("Wind the clock"))!;
    const from = wind().label;
    press(from);
    h.run(L.bellWait + 0.1);
    expect(wind().label).toBe(from);
    expect(h.hud().line).toContain("paper");
    press("Read yesterday's paper");
    h.run(1 / 60);
    expect(h.hud().notebook!.lines).toEqual(clock.notes.lines);
    press(from);
    while (!wind().label.includes(`(${clock.notes.hour} `)) h.run(1 / 60, {}, true);
    h.run(L.bellWait + 0.1);
    expect(lobby.gifts).toEqual(["door-stop"]);
  });

  it("the coffee machine works once every bulb is lit", () => {
    const { lobby, press } = arrive();
    const { coffee } = lobby.puzzles;
    for (const at of solveBulbs(coffee.bulbs)!) {
      expect(coffee.solved).toBe(false);
      press(`Flip switch ${L.bulbs - at}`);
    }
    expect(lobby.gifts).toEqual(["coffee"]);
  });

  it("can be solved after finding the keycard, and what was earned goes up with you", () => {
    const { h, lobby, press } = arrive();
    h.game.takeCard();
    for (const at of solveBulbs(lobby.puzzles.coffee.bulbs)!) press(`Flip switch ${L.bulbs - at}`);
    h.player.place(0, 0, 0.6, Math.PI);
    h.run(1.5, { forward: 1 });
    h.run(CONFIG.elevator.doorSeconds);
    expect([h.game.inLobby, h.game.cleared, h.practiced(), h.counted()]).toEqual([false, 0, 1, 0]);
    expect(h.game.gifts).toEqual(["coffee"]);
    expect(h.hud().place).toBe("Floor 1");
  });

  it("lets anyone find the keycard on foot, with no clock, and never changes the run", () => {
    const spots = new Set<string>();
    for (const seed of ["a", "b", "c", "d", "e", "f", "g", "h"]) {
      const { h } = arrive(seed);
      spots.add(JSON.stringify(h.game.cardSpot));
      expect(h.hud().time).toBe("");
      h.run(200, {}, false, 5);
      expect(h.game.phase).toBe("floor");
      walkForCard(h);
      expect([h.game.inLobby, h.lost, h.pops]).toEqual([false, [], []]);
      h.open();
      const plain = makeGame(FLOORS, { seed });
      plain.open();
      expect(h.game.run).toEqual(plain.game.run);
      expect(h.game.cardSpot).toEqual(plain.game.cardSpot);
      expect(h.census()).toEqual(plain.census());
    }
    expect(spots.size).toBe(3);
  });

  it("doesn't let anyone back out through the front doors", () => {
    const { h } = arrive();
    for (const x of [-6, -2, 0, 2, 6]) {
      h.player.place(x, 0, 9.6, 0);
      h.run(4, { forward: 1, sprint: true, jump: true });
      expect(h.player.pos.z).toBeLessThan(L.exit);
    }
  });

  it("has a planter you can hop over and also walk around", () => {
    const { h } = arrive();
    const { z } = L.planter;
    h.player.place(-4, 0, z + 1.2, Math.PI);
    h.run(1, { forward: 1 });
    expect(h.player.pos.z).toBeGreaterThan(z);
    h.run(1 / 60, { forward: 1, jump: true });
    h.run(1, { forward: 1 });
    expect(h.player.pos.z).toBeLessThan(z);
  });

  it("the desk opens the page it goes with, and only from close by", () => {
    const { h, lobby } = arrive();
    lobby.puzzles.bell.usables.find(({ label }) => label === "Read the guest book")!.use();
    h.player.place(BOOK.x, 0, BELL.z - 1.2, 0);
    h.run(1 / 60);
    expect(h.hud().notebook!.title).toBe("The guest book");
    h.player.place(0, 0, 2, 0);
    h.run(1 / 60);
    // Back to the lesson, for anyone who still gets them.
    if (start === LOBBY) expect(h.hud().notebook!.title).toMatch(/^\d of \d\./);
    else expect(h.hud().notebook).toBe(null);
  });
});

it.each([["day", ROOF], ["night", NIGHT_ROOF]] as const)("on the roof by %s, only a first answer about the manager earns something", (_name, ending) => {
  const arrive = () => {
    const h = makeGame(FLOORS, { seed: "roof", ending });
    h.game.cleared = h.game.run.length;
    (h.game as unknown as { board(): void }).board();
    h.open();
    const roof = h.game.instance as FloorInstance & { portraits: Portraits };
    const name = (right: boolean) => roof.portraits.usables.find(({ person }) => (person === h.game.mystery.manager) === right)!.use();
    return { roof, name };
  };
  const right = arrive();
  right.name(true);
  expect(right.roof.gifts).toEqual(["door-stop"]);
  const wrong = arrive();
  wrong.name(false);
  wrong.name(true);
  expect(wrong.roof.gifts).toEqual([]);
});

describe("what the lobby gives", () => {
  it("works for one run, without a slot, and even if it's still locked", () => {
    const h = makeGame([testRoom], { gifts: ["thick-skin"] });
    h.open();
    h.run(CONFIG.floor.safeStart + 0.1);
    h.player.place(0, 0, 3, 0);
    h.game.hit();
    expect(h.pops).toEqual(["Thick Skin"]);
    h.run(CONFIG.floor.hitProtection + 0.1);
    h.player.place(0, 0, 3, 0);
    h.game.hit();
    expect(h.pops).toEqual(["Thick Skin", `-${CONFIG.difficulty.normal.hitCost}`]);
  });

  it("goes along with a saved run", () => {
    const h = makeGame(FLOORS, { gifts: ["good-shoes"], ending: LOBBY });
    const { saved } = h.game;
    const other = makeGame(FLOORS, { ending: LOBBY });
    other.game.resume({ ...saved, cleared: 1 });
    other.run(1 / 60);
    expect(other.player.haste).toBe(CONFIG.perks.shoes);
    other.game.startRun("next");
    other.run(1 / 60);
    expect(other.player.haste).toBe(1);
  });

  it("is kept with the save until a run uses it, and old saves still load", () => {
    const store = new ProgressStore();
    store.won(["door-stop"]);
    expect(store.value).toMatchObject({ wins: 1, gifts: ["door-stop"] });
    store.useGifts();
    expect(store.value.gifts).toEqual([]);
    expect(parseProgress('{"floors":4,"gifts":["door-stop","wings"]}').gifts).toEqual(["door-stop"]);
    expect(parseProgress('{"floors":4}').gifts).toEqual(FRESH.gifts);
  });
});
