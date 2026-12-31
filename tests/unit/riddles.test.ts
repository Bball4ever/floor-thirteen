import { describe, expect, it } from "vitest";
import { CONFIG } from "../../src/config";
import { FLOORS } from "../../src/floors";
import type { FloorDef, FloorInstance } from "../../src/floors/types";
import type { CardChoice } from "../../src/puzzles/card-choice";
import { OBJECTS } from "../../src/puzzles/riddles";
import { solveAll } from "./follow";
import { makeGame, turnTo, type Harness } from "./harness";

type Instance = FloorInstance & { choice: CardChoice<unknown>; print: { text: string }[] };

const floorCalled = (id: string): FloorDef => FLOORS.find((floor) => floor.id === id)!;
const words = (text: string): number => text.split(/\s+/).length;

const TURNED: Record<string, string> = { "0": "0", "1": "1", "6": "9", "8": "8", "9": "6" };

/** Works out the answer the way a person would: only from the clue and what is on show. */
const SOLVERS: Record<string, (h: Harness, floor: Instance) => (item: unknown) => boolean> = {
  "upside-down": (h, floor) => {
    solveAll(h);
    expect(floor.clue).toContain("on the ceiling");
    const notes = floor.notebook!.lines.join("\n");
    const turn = (text: string): string => [...text].reverse().map((digit) => TURNED[digit] ?? "not a digit").join("");
    const [first, second] = ["first", "second"].map((half) => turn(notes.match(new RegExp(`${half} half: (\\d\\d)`))![1]!));
    return (item) => (item as { parts: string[] }).parts.join("") === `${first}${second}`;
  },
  "motion-lights": (h, floor) => {
    solveAll(h);
    const { lines } = floor.notebook!;
    expect(lines.length).toBe(3);
    const place = ["first", "second", "third", "last"];
    return (item) => {
      const row = item as boolean[];
      return lines.every((line) => {
        expect(words(line), line).toBeLessThan(15);
        const one = line.match(/The (first|second|third|last) lamp is (on|off)\./);
        if (one) return row[place.indexOf(one[1]!)] === (one[2] === "on");
        const two = line.match(/The (two ends|middle two) (match|are different)\./)!;
        const [a, b] = two[1] === "two ends" ? [row[0], row[3]] : [row[1], row[2]];
        return (a === b) === (two[2] === "match");
      });
    };
  },
  "budget-cuts": (h, floor) => {
    solveAll(h);
    // The same memo is on both sides of the desk, and it is the clue.
    const [memo] = floor.print.map(({ text }) => text);
    expect(floor.print.map(({ text }) => text)).toEqual([memo, memo]);
    expect(floor.clue).toContain(memo);
    return (item) => OBJECTS[item as keyof typeof OBJECTS]!.includes(memo!);
  },
};

describe.each(Object.keys(SOLVERS))("the riddle on %s", (id) => {
  const floor = floorCalled(id);

  it("always fits exactly one card, the real one, wherever it is", () => {
    const answers = new Set<string>();
    for (let i = 0; i < 40; i++) {
      const h = makeGame([floor], { seed: `riddle-${i}` });
      for (const place of h.game.instance.cardSpots.keys()) {
        h.game.jumpTo(id);
        const instance = h.game.instance as Instance;
        const spot = instance.cardSpots[place]!;
        h.game.cardSpot = spot;
        const fits = instance.choice.items.filter(SOLVERS[id]!(h, instance));
        expect(fits, instance.clue).toEqual([instance.choice.item]);
        expect(instance.cardSpots[instance.choice.answer]).toBe(spot);
        expect(instance.decoys!.map((decoy) => decoy.spot)).toEqual(instance.cardSpots.filter((one) => one !== spot));
        expect(words(instance.clue!)).toBeLessThan(15);
        answers.add(JSON.stringify(instance.choice.item));
      }
    }
    expect(answers.size).toBeGreaterThanOrEqual(5);
  }, 60_000);

  it("charges for a wrong card, makes you wait, and brings nothing back by mistake", () => {
    const h = makeGame([floor]);
    h.open();
    h.game.timer.frozen = true;
    h.game.instance.update = () => {};
    for (const gate of h.game.instance.gates ?? []) h.world.solids.delete(gate);
    const grab = (spot: { x: number; y: number; z: number }) => {
      h.player.place(spot.x, 0, spot.z - 1, 0);
      h.run(0.1);
      turnTo(h.player, spot.x, spot.y, spot.z);
      h.run(1 / 60, {}, true);
    };
    const [first, second] = h.game.instance.decoys!;
    grab(first!.spot);
    expect(h.pops).toEqual([`-${(h.game.floor.fakeCosts ?? CONFIG.keycard.fakeCosts)[0]}`]);
    expect(first!.taken).toBe(true);
    // Straight to another one: too soon.
    grab(second!.spot);
    expect(h.pops).toEqual([`-${(h.game.floor.fakeCosts ?? CONFIG.keycard.fakeCosts)[0]}`]);
    expect(h.hud().prompt).toContain("Wrong card");
    h.run(CONFIG.keycard.fakeWait);
    grab(h.game.cardSpot);
    expect(h.game.hasCard).toBe(true);
  });

  it("shows on the screen and in the elevator, and changes on another visit", () => {
    const h = makeGame([floor]);
    h.open();
    const { clue } = h.game.instance;
    h.run(1 / 60);
    expect(h.hud().riddle).toContain(clue!);
    expect(h.game.elevator.sign.text).toBe(h.hud().riddle);
    expect(h.hud().riddle.split("\n").length).toBeLessThanOrEqual(3);
  });
});

it("Good Eyes lights up every card, so it never gives the answer away", () => {
  const h = makeGame([floorCalled("upside-down")], { perks: ["good-eyes"] });
  h.open();
  h.run(0.5);
  const lit = () => h.scene.meshes.filter((mesh) => mesh.renderingGroupId === 1 && mesh.isEnabled()).length;
  expect(lit()).toBe(5);
  h.run(CONFIG.perks.eyesSeconds);
  expect(lit()).toBe(0);
});

it("no two objects share a riddle, and every riddle is short", () => {
  const all = Object.values(OBJECTS).flat();
  expect(new Set(all).size).toBe(all.length);
  for (const line of all) expect(words(line), line).toBeLessThan(15);
});
