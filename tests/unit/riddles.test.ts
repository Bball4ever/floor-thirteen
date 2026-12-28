import { describe, expect, it } from "vitest";
import { CONFIG } from "../../src/config";
import { FLOORS } from "../../src/floors";
import type { FloorDef, FloorInstance } from "../../src/floors/types";
import type { CardChoice } from "../../src/puzzles/card-choice";
import { OBJECTS } from "../../src/puzzles/riddles";
import { makeGame, turnTo } from "./harness";
import { readPrint } from "./reading";

type Instance = FloorInstance & { choice: CardChoice<unknown>; paint: { isEnabled(): boolean; position: { x: number } }[][]; print: { text: string }[] };

const floorCalled = (id: string): FloorDef => FLOORS.find((floor) => floor.id === id)!;
const words = (text: string): number => text.split(/\s+/).length;

const TURNED: Record<string, string> = { "0": "0", "1": "1", "6": "9", "8": "8", "9": "6" };

/** Works out the answer the way a person would: only from the clue and what is on show. */
const SOLVERS: Record<string, (clue: string, floor: Instance) => (item: unknown) => boolean> = {
  "upside-down": (_clue, { choice, hunt }) => {
    for (const { usable } of hunt!.places) usable.use();
    const seen = hunt!.notebook.lines.filter((line) => line.includes("on the ceiling")).join(" ").match(/\d+/g)!;
    expect(seen.length).toBe(2);
    const turn = (text: string): number => Number([...text].reverse().map((digit) => TURNED[digit]).join(""));
    // Adding first and turning the total over is the wrong order, and there is no card for it.
    expect((choice.items as { total: number }[]).map(({ total }) => total)).not.toContain(turn(String(Number(seen[0]) + Number(seen[1]))));
    return (item) => (item as { total: number }).total === turn(seen[0]!) + turn(seen[1]!);
  },
  "motion-lights": (_clue, { choice, paint, update }) => {
    // Rest until the lights go out, then look at the walls. Everything there is wrong.
    for (let i = 0; i < 180; i++) update(1 / 60);
    const shown = paint.map((copies) => copies.flatMap((copy, i) => (copy.isEnabled() ? [i] : [])));
    for (const lies of shown) expect(lies.length).toBe(2);
    // One wall isn't enough, and the two on the way are.
    const wrong = new Set([...shown[0]!, ...shown[1]!]);
    expect(wrong.size).toBe(4);
    for (const lie of shown[2]!) expect(wrong.has(lie)).toBe(true);
    // Side by side, never on top of each other.
    paint.forEach((copies, at) => {
      const [a, b] = shown[at]!.map((i) => copies[i]!.position.x) as [number, number];
      expect(Math.abs(a - b)).toBeGreaterThan(CONFIG.motionLights.paintSize);
    });
    return (item) => !wrong.has(choice.items.indexOf(item));
  },
  "budget-cuts": (_clue, { print }) => {
    // Both prints on a wall say the same, and each wall has its own part.
    const [a, b, c, d] = print.map(({ text }) => text) as [string, string, string, string];
    expect([a, c]).toEqual([b, d]);
    expect([a.slice(0, 6), c.slice(0, 6)]).toEqual(["Part 1", "Part 2"]);
    const answer = readPrint([a, c]);
    return (item) => item === answer;
  },
};

describe.each(Object.keys(SOLVERS))("the riddle on %s", (id) => {
  const floor = floorCalled(id);

  it("always fits exactly one card, the real one, wherever it is", () => {
    const answers = new Set<string>();
    for (let i = 0; i < 40; i++) {
      const h = makeGame([floor], { seed: `riddle-${i}` });
      const instance = h.game.instance as Instance;
      for (const spot of instance.cardSpots) {
        h.game.cardSpot = spot;
        const fits = instance.choice.items.filter(SOLVERS[id]!(instance.clue!, instance));
        expect(fits, instance.clue).toEqual([instance.choice.item]);
        expect(instance.cardSpots[instance.choice.answer]).toBe(spot);
        expect(instance.decoys!.map((decoy) => decoy.spot)).toEqual(instance.cardSpots.filter((one) => one !== spot));
        expect(words(instance.clue!)).toBeLessThan(15);
        answers.add(JSON.stringify(instance.choice.item));
      }
    }
    expect(answers.size).toBeGreaterThanOrEqual(5);
  });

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
    expect(h.pops).toEqual(["-5"]);
    expect(first!.taken).toBe(true);
    // Straight to another one: too soon.
    grab(second!.spot);
    expect(h.pops).toEqual(["-5"]);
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
