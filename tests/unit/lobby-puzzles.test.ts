import { describe, expect, it } from "vitest";
import { CONFIG } from "../../src/config";
import { NavGrid } from "../../src/core/nav";
import { makeRng } from "../../src/core/rng";
import { FLOORS } from "../../src/floors";
import { LOBBY, NIGHT_LOBBY } from "../../src/floors/lobby";
import { BELL, BOOK, PLANTS, type LobbyPuzzles } from "../../src/floors/lobby-puzzles";
import type { Portraits } from "../../src/floors/portraits";
import testRoom from "../../src/floors/test-room.floor";
import type { FloorInstance, Usable } from "../../src/floors/types";
import { FRESH, parseProgress, ProgressStore } from "../../src/game/perks";
import { COUNTED, EVERY_ORDER, makeBagOrder, makeBellVerse } from "../../src/puzzles/lobby";
import { makeGame, turnTo } from "./harness";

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
      const { order, notes } = makeBagOrder(makeRng(`bags-${i}`));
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
});

describe.each([["day", LOBBY], ["night", NIGHT_LOBBY]] as const)("the lobby by %s", (_name, ending) => {
  const arrive = (seed = "lobby") => {
    const h = makeGame(FLOORS, { seed, ending });
    h.game.cleared = h.game.run.length;
    (h.game as unknown as { board(): void }).board();
    h.open();
    const lobby = h.game.instance as FloorInstance & { puzzles: LobbyPuzzles; portraits: Portraits };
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
    const { h, lobby } = arrive();
    const count = (name: string) => h.scene.meshes.filter((mesh) => mesh.name === name).length;
    expect(PLANTS.length).toBe(COUNTED.plants.count);
    expect(count("suitcase")).toBe(COUNTED.bags.count);
    expect(count("portrait")).toBe(COUNTED.portraits.count);
    expect(lobby.portraits.usables.length).toBe(COUNTED.portraits.count);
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

  it("the luggage goes on in the porter's order, from a note behind a plant", () => {
    for (const seed of ["one", "two", "three", "four", "five"]) {
      const { h, lobby, press } = arrive(seed);
      const { luggage } = lobby.puzzles;
      const load = (order: readonly string[]) => order.forEach((name) => press(`Load the ${name} suitcase`));
      load([...luggage.answer.order].reverse());
      expect(luggage.solved).toBe(false);
      expect(h.hud().line).toContain("plant");
      for (let i = 0; !luggage.read; i++) {
        expect(i).toBeLessThan(PLANTS.length);
        press("Look behind the plant");
      }
      load(luggage.answer.order);
      h.run(1 / 60);
      expect(h.hud().notebook!.lines).toEqual(luggage.answer.notes.map(({ text }) => text));
      expect(luggage.solved).toBe(true);
      expect(lobby.gifts).toEqual(["good-shoes"]);
    }
  });

  it("only a first answer about the manager earns something", () => {
    const right = arrive();
    right.lobby.portraits.usables.find(({ person }) => person === right.h.game.mystery.manager)!.use();
    expect(right.lobby.gifts).toEqual(["door-stop"]);
    const wrong = arrive();
    wrong.lobby.portraits.usables.find(({ person }) => person !== wrong.h.game.mystery.manager)!.use();
    wrong.lobby.portraits.usables.find(({ person }) => person === wrong.h.game.mystery.manager)!.use();
    expect(wrong.lobby.gifts).toEqual([]);
  });

  it("the desk and the bags open the right page, and everywhere else is the manager's", () => {
    const { h, lobby } = arrive();
    lobby.puzzles.bell.usables.find(({ label }) => label === "Read the guest book")!.use();
    h.player.place(BOOK.x, 0, BELL.z - 1.2, 0);
    h.run(1 / 60);
    expect(h.hud().notebook!.title).toBe("The guest book");
    h.player.place(0, 0, 2, 0);
    h.run(1 / 60);
    expect(h.hud().notebook!.lines).toEqual(h.game.mystery.pages);
  });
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
    expect(h.pops).toEqual(["Thick Skin", `-${CONFIG.floor.hitCost}`]);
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
