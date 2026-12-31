import { describe, expect, it } from "vitest";
import { CONFIG } from "../../src/config";
import { FLOORS } from "../../src/floors";
import type { RoofEscape } from "../../src/floors/escape";
import type { Machine } from "../../src/floors/machine";
import { NIGHT_ROOF, ROOF } from "../../src/floors/roof";
import type { Portraits } from "../../src/floors/portraits";
import { parseRun } from "../../src/game/saved-run";
import type { Difficulty } from "../../src/game/difficulty";
import type { FloorInstance } from "../../src/floors/types";
import { COMPASS, DIRECTIONS, KINDS, makeScales, makeTiles, makeWord, ROMAN, SEARCHED, STARTS } from "../../src/puzzles/roof";
import { makeRng } from "../../src/core/rng";
import { makeGame, openGate, turnTo } from "./harness";

const words = (text: string): number => text.split(/\s+/).length;
const arrive = (seed: string, ending = ROOF, difficulty: Difficulty = "normal") => {
  const h = makeGame(FLOORS, { seed, ending, difficulty });
  h.game.cleared = h.game.run.length;
  (h.game as unknown as { board(): void }).board();
  h.open();
  const roof = h.game.instance as FloorInstance & { machine: Machine; escape: RoofEscape };
  const until = (at: number): void => {
    for (let i = 0; roof.escape.trail.at < at; i++) {
      if (i > 500) throw new Error("stuck");
      const { step, look } = roof.escape.trail;
      if (step) step.use();
      else look?.see();
      h.run(1 / 60);
    }
  };
  return { h, roof, escape: roof.escape, until };
};

describe("the escape room on the roof", () => {
  it.each([["day", ROOF], ["night", NIGHT_ROOF]] as const)("by %s, has twelve steps, and each has a short clue, a place to go and three hints", (_name, ending) => {
    const stories = new Set<string>();
    for (let i = 0; i < 6; i++) {
      const { h, escape, until } = arrive(`steps-${i}`, ending);
      expect(escape.trail.links.length).toBe(12);
      const clues = new Set<string>();
      for (let at = 0; at < 12; at++) {
        until(at);
        h.run(1 / 60);
        const { clue, where, hints } = escape.trail;
        for (const text of [clue, where, ...hints, ...escape.notebook.lines]) expect(text).not.toMatch(/undefined|NaN|\n/);
        expect(words(clue), clue).toBeLessThan(15);
        expect(clue.length, clue).toBeLessThanOrEqual(80);
        expect(words(where), where).toBeLessThanOrEqual(26);
        expect(hints.length).toBe(3);
        for (const hint of hints) expect(words(hint), hint).toBeLessThan(15);
        clues.add(clue);
        expect(h.hud().where).toBe(where);
      }
      expect(clues.size).toBe(12);
      // The words may repeat now and then. What they ask for doesn't.
      stories.add([...clues].join() + JSON.stringify(escape.answers));
    }
    expect(stories.size).toBe(6);
  });

  it.each([["day", ROOF], ["night", NIGHT_ROOF]] as const)("by %s, comes back with everything solved so far, and can be finished from there", (_name, ending) => {
    for (let solved = 0; solved <= 12; solved++) {
      const { h, roof, escape, until } = arrive(`back-${solved}`, ending);
      if (solved < 12) until(solved);
      else openGate(h);
      h.run(1 / 60);
      const save = parseRun(JSON.stringify(h.saves.at(-1)))!;
      const other = makeGame(FLOORS, { seed: "other", ending });
      expect(other.game.resume(save)).toBe(true);
      const again = other.game.instance as typeof roof;
      expect([again.escape.trail.at, again.machine.open]).toEqual([escape.trail.at, solved === 12]);
      expect(again.escape.answers).toEqual(escape.answers);
      expect(again.escape.notebook).toEqual(escape.notebook);
      other.run(1 / 60);
      expect(other.hud().line).toBe("");
      expect(other.saves.at(-1)!.roof).toEqual({ solved, named: [] });
      other.open();
      if (solved < 12) openGate(other);
      expect(again.machine.open).toBe(true);
    }
  }, 60_000);

  it("remembers who was named, so a second first try can't be had", () => {
    const { h, roof } = arrive("named");
    const { portraits } = roof as unknown as { portraits: Portraits };
    const right = portraits.usables.findIndex(({ person }) => person === h.game.mystery.manager);
    const wrong = (right + 1) % portraits.usables.length;
    portraits.usables[wrong]!.use();
    h.game.remember();
    const other = makeGame(FLOORS, { seed: "other", ending: ROOF });
    other.game.resume(parseRun(JSON.stringify(h.saves.at(-1)))!);
    const again = (other.game.instance as unknown as { portraits: Portraits }).portraits;
    expect([again.guesses, again.found, again.left.length]).toEqual([1, null, 5]);
    again.usables[right]!.use();
    expect([again.guesses, again.firstTry]).toEqual([2, false]);
  });

  it("starts over when what was saved makes no sense", () => {
    const { h } = arrive("nonsense");
    const save = h.saves.at(-1)!;
    for (const roof of [null, 4, { solved: -1, named: [] }, { solved: 2 }, { solved: 1, named: ["x"] }]) expect(parseRun(JSON.stringify({ ...save, roof }))!.roof).toBeUndefined();
  });

  it("has the front desk on the line too, for free", () => {
    const { h, until } = arrive("help", ROOF, "easy");
    h.run(CONFIG.frontDesk.stuckAfter + 1, {}, false, 10);
    expect(h.hud().desk!.stuck).toBe(true);
    expect(h.hud().desk!.cost).toBe(0);
    h.game.askForHelp();
    h.run(1 / 60);
    expect(h.hud().desk!.text).not.toBe("");
    expect(h.pops).toEqual([]);
    until(1);
    h.run(1 / 60);
    expect(h.hud().desk!.text).toBe("");
  });

  it("can be solved on every seed, without a clock or a mistake that costs anything", () => {
    for (let i = 0; i < 25; i++) {
      const { h, roof } = arrive(`solve-${i}`);
      openGate(h);
      expect(roof.machine.open).toBe(true);
      expect(h.pops).toEqual([]);
      expect(h.hud().time).toBe("");
    }
  }, 60_000);

  it("charges nothing for wrong answers, and says so only in words", () => {
    const { h, escape, until } = arrive("wrong");
    until(3);
    const [first, second, third, fourth] = escape.answers.song.map((i) => escape.trail.usables.find(({ label }) => label === `Ring bell ${i + 1}`)!);
    for (const bell of [second, first, third, fourth]) bell!.use();
    h.run(1 / 60);
    expect(escape.trail.at).toBe(3);
    expect(h.pops).toEqual([]);
    expect(h.hud().line).not.toBe("");
  });

  it("only puts on the tiles, the scales, the compass and the gate what has one right answer", () => {
    for (let i = 0; i < 300; i++) {
      const rng = makeRng(`roof-${i}`);
      const { name, right, tiles } = makeTiles(rng);
      const kind = KINDS.find((one) => one.name === name)!;
      expect(new Set(tiles).size).toBe(12);
      right.forEach((col, row) => expect(tiles.slice(row * 3, row * 3 + 3).map((thing) => kind.things.includes(thing))).toEqual([0, 1, 2].map((c) => c === col)));
      // The scales chain all four together, so there is only one order.
      const { order, scales } = makeScales(rng);
      const heavier = scales.map((one) => (one.heavier === "left" ? [one.right, one.left] : [one.left, one.right]));
      order.slice(1).forEach((thing, n) => expect(heavier).toContainEqual([order[n], thing]));
      const { word, pictures, dials } = makeWord(rng);
      [...word].forEach((letter, n) => {
        expect(pictures[n]![0]!.toUpperCase()).toBe(letter);
        expect(new Set(dials[n]).size).toBe(6);
        expect(dials[n]).toContain(letter);
      });
    }
    for (const [letter, things] of Object.entries(STARTS)) for (const thing of things) expect(thing[0]!.toUpperCase()).toBe(letter);
    expect(new Set(DIRECTIONS.flatMap((way) => COMPASS[way])).size).toBe(8);
    expect(ROMAN.length).toBe(12);
    expect(new Set(SEARCHED.map((word) => word.length))).toEqual(new Set([4]));
  });

  it("starts the tiles over after a wrong one, and doesn't mind the gaps between them", () => {
    const { h, escape, until } = arrive("tiles");
    until(8);
    const { right } = escape.answers.floor;
    const step = (col: number, row: number): void => {
      h.player.place([2.5, 3.35, 4.2][col]!, 0, 2.3 + row * 0.85, 0);
      h.run(1 / 60);
      // Between two tiles on the way.
      h.player.place(2.925, 0, 2.3 + row * 0.85 + 0.42, 0);
      h.run(1 / 60);
    };
    step(right[0]!, 0);
    step(right[1]!, 1);
    step((right[2]! + 1) % 3, 2);
    step(right[2]!, 2);
    step(right[3]!, 3);
    expect(escape.trail.at).toBe(8);
    right.forEach((col, row) => step(col, row));
    expect(escape.trail.at).toBe(9);
    expect(CONFIG.roof.tile * 2).toBeLessThan(0.85);
  });

  it("lights up all four pictures over the gate before anybody has to read them", () => {
    const { h, until } = arrive("badges");
    until(10);
    h.run(1 / 60);
    const over = h.scene.meshes.filter((mesh) => mesh.name === "picture" && mesh.position.y > 2.6 && mesh.position.z > 11);
    expect(over.length).toBe(4);
    expect(over.every((mesh) => mesh.isEnabled())).toBe(true);
  });

  it("keeps its instructions on screen at every plant, though portraits hang right behind them", () => {
    for (const [name, ending] of [["day", ROOF], ["night", NIGHT_ROOF]] as const) {
      const { h, escape, until } = arrive("plants", ending);
      until(6);
      for (const { spot } of escape.trail.usables.filter(({ label }) => label.startsWith("Look behind plant"))) {
        h.player.place(spot.x - Math.sign(spot.x) * 0.9, 0, spot.z, 0);
        turnTo(h.player, spot.x, spot.y, spot.z);
        h.run(1 / 60);
        expect(h.hud().where, `${name} at ${spot.x}, ${spot.z}`).toBe(escape.trail.where);
      }
    }
  });

  it("has no crank until the word is right, offers no later lock early, and the wrong number of turns opens nothing", () => {
    const { h, roof, escape, until } = arrive("crank");
    const { machine } = roof;
    const cranks = () => machine.usables.filter(({ label }) => label.startsWith("Turn the crank"));
    for (let at = 0; at < 11; at++) {
      until(at);
      h.run(1 / 60);
      expect(cranks(), `part ${at + 1}`).toEqual([]);
      const allowed = new Set(escape.trail.links[at]!.usables);
      expect(escape.usables.every((usable) => allowed.has(usable))).toBe(true);
    }
    until(11);
    for (const turns of [machine.crankTurns - 1, machine.crankTurns + 1]) {
      for (let i = 0; i < turns; i++) cranks()[0]!.use();
      h.run(CONFIG.lobby.bellWait + 0.1);
      expect(machine.open, `${turns} turns`).toBe(false);
    }
    for (let i = 0; i < machine.crankTurns; i++) cranks()[0]!.use();
    h.run(CONFIG.lobby.bellWait + 0.1);
    expect(machine.open).toBe(true);
  });

  it("leaves nothing behind", () => {
    const { h } = arrive("clean");
    openGate(h);
    h.game.startRun("next");
    expect(h.census()).toEqual(makeGame(FLOORS, { seed: "next", ending: ROOF }).census());
  });
});
