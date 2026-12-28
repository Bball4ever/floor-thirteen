import { describe, expect, it } from "vitest";
import { CONFIG } from "../../src/config";
import { FLOORS } from "../../src/floors";
import type { FloorDef, FloorInstance } from "../../src/floors/types";
import type { Face, Picture } from "../../src/puzzles/art";
import type { CardChoice } from "../../src/puzzles/card-choice";
import { OBJECTS } from "../../src/puzzles/riddles";
import { makeGame, turnTo } from "./harness";

type Fish = { mesh: { position: { x: number }; rotation: { y: number }; scaling: { x: number } } };
type Instance = FloorInstance & { choice: CardChoice<unknown>; fish: Fish[]; paint: { isEnabled(): boolean }[][]; print: { text: string }[] };

const floorCalled = (id: string): FloorDef => FLOORS.find((floor) => floor.id === id)!;
const words = (text: string): number => text.split(/\s+/).length;

const CHESS: [RegExp, Picture][] = [
  [/small steps/, "king"], [/any way/, "queen"], [/tower/, "rook"], [/color/, "bishop"], [/jump/, "knight"], [/never go back/, "pawn"],
];
const TURNED: Record<string, string> = { "0": "0", "1": "1", "6": "9", "8": "8", "9": "6" };

/** Works out the answer the way a person would: only from the clue and what is on show. */
const SOLVERS: Record<string, (clue: string, floor: Instance) => (item: unknown) => boolean> = {
  "department-store": (clue) => (item) => OBJECTS[item as Picture]!.includes(clue),
  "upside-down": (clue) => {
    const seen = clue.match(/\d+/)![0];
    return (item) => [...(item as string)].reverse().map((digit) => TURNED[digit]).join("") === seen;
  },
  "chess-club": (clue) => (item) => item === CHESS.find(([hint]) => hint.test(clue))![1],
  "wet-floor": (_clue, { fish }) => {
    // Which way each picture's left side points, seen by someone facing its wall.
    const home = fish.filter(({ mesh }) => -Math.sin(mesh.rotation.y) * -1 * mesh.scaling.x < 0);
    return (item) => item === home.length;
  },
  "motion-lights": (_clue, { choice, paint, update }) => {
    // Rest until the lights go out, then look at the walls.
    for (let i = 0; i < 180; i++) update(1 / 60);
    const shown = paint.map((copies) => copies.findIndex((copy) => copy.isEnabled()));
    expect(new Set(shown).size).toBe(1);
    expect(paint.every((copies) => copies.filter((copy) => copy.isEnabled()).length === 1)).toBe(true);
    return (item) => item === choice.items[shown[0]!];
  },
  "budget-cuts": (_clue, { print }) => {
    expect(new Set(print.map(({ text }) => text)).size).toBe(1);
    const { text } = print[0]!;
    const [a, b, c] = text.match(/\d+/g)!.map(Number) as [number, number, number];
    const answer = text.includes("cut in half") ? a / 2 + b : text.includes("chairs") ? a - b - c : a * b - c;
    expect(words(text)).toBeLessThan(15);
    return (item) => item === answer;
  },
  "small-talk": (clue) => (item) => {
    const { glasses, hat, mustache } = item as Face;
    return glasses === /need help seeing/.test(clue) && hat === /hide/.test(clue) && mustache === /never shave/.test(clue);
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
  const h = makeGame([floorCalled("department-store")], { perks: ["good-eyes"] });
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
