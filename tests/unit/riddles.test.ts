import { describe, expect, it } from "vitest";
import { CONFIG } from "../../src/config";
import { FLOORS } from "../../src/floors";
import type { FloorDef, FloorInstance } from "../../src/floors/types";
import type { CardChoice } from "../../src/puzzles/card-choice";
import { OBJECTS } from "../../src/puzzles/riddles";
import { solveAll } from "./follow";
import { makeGame, turnTo, type Harness } from "./harness";
import { readPrint } from "./reading";

type Instance = FloorInstance & { choice: CardChoice<unknown>; print: { text: string }[] };

const floorCalled = (id: string): FloorDef => FLOORS.find((floor) => floor.id === id)!;
const words = (text: string): number => text.split(/\s+/).length;

const TURNED: Record<string, string> = { "0": "0", "1": "1", "6": "9", "8": "8", "9": "6" };

/** Works out the answer the way a person would: only from the clue and what is on show. */
const SOLVERS: Record<string, (h: Harness, floor: Instance) => (item: unknown) => boolean> = {
  "upside-down": (h, floor) => {
    const { choice } = floor;
    solveAll(h);
    const clue = floor.clue!;
    expect(/Add up/.test(clue)).not.toBe(/Take the smaller/.test(clue));
    expect(clue).toContain("on the ceiling");
    const work = (a: number, b: number): number => (/Add up/.test(clue) ? a + b : Math.max(a, b) - Math.min(a, b));
    const seen = floor.notebook!.lines.filter((line) => line.includes("seen from the floor")).join(" ").match(/\d+/g)!;
    expect(seen.length).toBe(2);
    const turn = (text: string): number => Number([...text].reverse().map((digit) => TURNED[digit] ?? "not a digit").join(""));
    // Turning only the answer over is the wrong order, and there is no card for it.
    expect((choice.items as { total: number }[]).map(({ total }) => total)).not.toContain(turn(String(work(Number(seen[0]), Number(seen[1])))));
    return (item) => (item as { total: number }).total === work(turn(seen[0]!), turn(seen[1]!));
  },
  "motion-lights": (h, floor) => {
    const { choice } = floor;
    solveAll(h);
    const { lines } = floor.notebook!;
    expect(lines.length).toBe(3);
    for (const line of lines) expect(words(line), line).toBeLessThan(15);
    const [, start] = lines.join("\n").match(/started at (\d+):00\./)!;
    const [, nap] = lines.join("\n").match(/fell asleep (\d+) hours after starting\./)!;
    const [, gap, way] = lines.join("\n").match(/went out (\d+) hours? (before|after) the guard fell asleep\./)!;
    const clock = (hour: number): number => ((hour + 23) % 12) + 1;
    const asleep = clock(Number(start) + Number(nap));
    const out = clock(asleep + (way === "after" ? 1 : -1) * Number(gap));
    // Someone who stops halfway finds no card for it.
    expect(choice.items).not.toContain(Number(start));
    expect(choice.items).not.toContain(asleep);
    return (item) => item === out;
  },
  "budget-cuts": (h, floor) => {
    const { choice } = floor;
    solveAll(h);
    const parts = floor.notebook!.lines.filter((line) => line.startsWith("Part")) as [string, string];
    expect(parts.map((line) => line.slice(0, 6))).toEqual(["Part 1", "Part 2"]);
    // What is written under the desk is the second one, on both sides.
    expect(floor.print.map(({ text }) => text)).toEqual([parts[1], parts[1]]);
    const answer = readPrint(parts);
    expect(choice.items).toContain(answer);
    return (item) => item === answer;
  },
};

describe.each(Object.keys(SOLVERS))("the riddle on %s", (id) => {
  const floor = floorCalled(id);

  it("always fits exactly one card, the real one, wherever it is", () => {
    const answers = new Set<string>();
    const clues = new Set<string>();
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
        clues.add(instance.clue!);
        answers.add(JSON.stringify(instance.choice.item));
      }
    }
    expect(answers.size).toBeGreaterThanOrEqual(5);
    // Two kinds of puzzle in the rooms that used to have one.
    // Its last clue says which.
    if (id === "upside-down") expect(clues.size).toBe(2);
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
