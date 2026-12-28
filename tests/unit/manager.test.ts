import { describe, expect, it } from "vitest";
import { CONFIG } from "../../src/config";
import { NavGrid } from "../../src/core/nav";
import { makeRng } from "../../src/core/rng";
import { FLOORS } from "../../src/floors";
import { ROOF, NIGHT_ROOF } from "../../src/floors/roof";
import type { Portraits } from "../../src/floors/portraits";
import type { FloorInstance } from "../../src/floors/types";
import { ASIDES, makeMystery, TRAITS, type Person } from "../../src/puzzles/manager";
import { makeGame, openGate, turnTo } from "./harness";

const FLOORS_IN_RUN = CONFIG.run.floors;
const words = (text: string): number => text.split(/\s+/).length;
const all = TRAITS.flat();

/** Reads a page the way a player would, and says who it leaves. Null if it is no help. */
function rulesOut(page: string): ((person: Person) => boolean) | null {
  const named = all.filter(({ does, not }) => page.includes(does) || page.includes(not));
  if (!named.length) return null;
  const count = (person: Person): number => named.filter(({ picture }) => person.traits.includes(picture)).length;
  if (page.startsWith("The manager either")) return (person) => count(person) === 1;
  if (page.startsWith("Nobody who")) return (person) => count(person) < 2;
  expect(page).toBe(`The manager ${named[0]!.not}.`);
  return (person) => count(person) === 0;
}

describe("who runs the building", () => {
  it("can always be worked out from the pages, and only with all four that matter", () => {
    const managers = new Set<string>();
    for (let i = 0; i < 200; i++) {
      const { people, manager, pages, clues } = makeMystery(makeRng(`who-${i}`), FLOORS_IN_RUN);
      expect(pages.length).toBe(FLOORS_IN_RUN);
      expect(new Set(pages).size).toBe(FLOORS_IN_RUN);
      expect(new Set(people.map(({ traits }) => traits.join())).size).toBe(6);
      const useful = pages.flatMap((page) => rulesOut(page) ?? []);
      expect(useful.length).toBe(clues.length);
      const left = (rules: typeof useful) => people.filter((person) => rules.every((fits) => fits(person)));
      expect(left(useful)).toEqual([manager]);
      for (const rule of useful) expect(left(useful.filter((one) => one !== rule)).length).toBeGreaterThan(1);
      for (const page of pages) expect(words(page), page).toBeLessThan(15);
      managers.add(manager.name);
    }
    expect(managers.size).toBe(6);
    for (const line of ASIDES) expect(rulesOut(line), line).toBe(null);
  });

  it("comes one page at a time, read on the way up, and is the same for the whole run", () => {
    const h = makeGame(FLOORS, { seed: "pages", ending: ROOF });
    const { pages } = h.game.mystery;
    h.run(1 / 60);
    expect(h.hud().notebook!.lines).toEqual([]);
    for (const cleared of [1, 5, 12]) {
      h.game.cleared = cleared;
      (h.game as unknown as { board(): void }).board();
      h.run(1 / 60);
      expect(h.hud().notebook!.lines).toEqual(pages.slice(0, cleared));
    }
    h.game.startRun("other");
    expect(h.game.mystery.pages).not.toEqual(pages);
    h.game.startRun("pages");
    expect(h.game.mystery.pages).toEqual(pages);
  });
});

describe.each([["day", ROOF], ["night", NIGHT_ROOF]] as const)("the portraits on the roof by %s", (_name, ending) => {
  const arrive = () => {
    const h = makeGame(FLOORS, { seed: "roof", ending });
    h.game.cleared = h.game.run.length;
    (h.game as unknown as { board(): void }).board();
    h.open();
    return { h, roof: h.game.instance as FloorInstance & { portraits: Portraits } };
  };

  it("can all be walked up to and named, and only the right one changes the goodbye", () => {
    const { h, roof } = arrive();
    const { portraits } = roof;
    const order = [...portraits.usables].sort((a, b) => Number(a.person === h.game.mystery.manager) - Number(b.person === h.game.mystery.manager));
    const grid = new NavGrid(roof.bounds, h.world.solids, CONFIG.player.halfWidth + 0.02);
    const field = grid.fieldTo(0, 0.7);
    for (const { spot, label } of order) {
      expect(roof.farewell!.text).toBe(ending.farewell!.text);
      const at = { x: spot.x - Math.sign(spot.x) * 1.1, z: spot.z };
      expect(field[grid.cell(at.x, at.z)], label).toBeGreaterThanOrEqual(0);
      h.player.place(at.x, 0, at.z, 0);
      turnTo(h.player, spot.x, spot.y, spot.z);
      h.run(1 / 60);
      expect(h.hud().prompt).toBe(label);
      expect(h.hud().notebook!.lines).toEqual(h.game.mystery.pages);
      h.run(1 / 60, {}, true);
    }
    expect(portraits.guesses).toBe(6);
    expect(portraits.found).toBe(h.game.mystery.manager);
    expect(roof.farewell!.text).not.toBe(ending.farewell!.text);
    expect(words(roof.farewell!.text)).toBeLessThan(15);
    h.run(1 / 60);
    expect(h.hud().prompt).toBe("");
    expect([h.pops, h.lost]).toEqual([[], []]);
  });

  it("can be walked past, once the gate is open", () => {
    const { h } = arrive();
    openGate(h);
    h.player.yaw = 0;
    for (let i = 0; i < 60 * 15 && h.game.phase === "floor"; i++) h.run(1 / 60, { forward: 1 });
    expect(h.game.phase).toBe("won");
  });
});
