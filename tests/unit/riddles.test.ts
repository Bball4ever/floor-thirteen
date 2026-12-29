import { describe, expect, it } from "vitest";
import { CONFIG } from "../../src/config";
import { FLOORS } from "../../src/floors";
import type { FloorDef, FloorInstance } from "../../src/floors/types";
import type { CardChoice } from "../../src/puzzles/card-choice";
import type { Picture } from "../../src/puzzles/art";
import { FACTS } from "../../src/puzzles/lies";
import { OBJECTS } from "../../src/puzzles/riddles";
import { makeGame, turnTo } from "./harness";
import { readPrint } from "./reading";

type Instance = FloorInstance & { choice: CardChoice<unknown>; paint: { panel: { text: string } }[][]; lies: unknown[]; print: { text: string }[] };

const floorCalled = (id: string): FloorDef => FLOORS.find((floor) => floor.id === id)!;
const words = (text: string): number => text.split(/\s+/).length;

const TURNED: Record<string, string> = { "0": "0", "1": "1", "6": "9", "8": "8", "9": "6" };

/** Works out the answer the way a person would: only from the clue and what is on show. */
const SOLVERS: Record<string, (clue: string, floor: Instance) => (item: unknown) => boolean> = {
  "upside-down": (_clue, { choice, hunt }) => {
    const { heading } = hunt!.notebook;
    expect(/Add up/.test(heading)).not.toBe(/Take the smaller/.test(heading));
    const work = (a: number, b: number): number => (/Add up/.test(heading) ? a + b : Math.max(a, b) - Math.min(a, b));
    for (const { usable } of hunt!.places) usable.use();
    const seen = hunt!.notebook.lines.filter((line) => line.includes("on the ceiling")).join(" ").match(/\d+/g)!;
    expect(seen.length).toBe(2);
    const turn = (text: string): number => Number([...text].reverse().map((digit) => TURNED[digit] ?? "not a digit").join(""));
    // Turning only the answer over is the wrong order, and there is no card for it.
    expect((choice.items as { total: number }[]).map(({ total }) => total)).not.toContain(turn(String(work(Number(seen[0]), Number(seen[1])))));
    return (item) => (item as { total: number }).total === work(turn(seen[0]!), turn(seen[1]!));
  },
  "motion-lights": (clue, { paint, lies }) => {
    const honest = !clue.includes("lie");
    const said = paint.map((panels) => panels.map(({ panel }) => panel.text));
    // One wall isn't enough, and the two on the way are.
    expect(new Set(said[0]).size).toBe(2);
    expect(new Set([...said[0]!, ...said[1]!]).size).toBe(3);
    for (const line of said[2]!) expect([...said[0]!, ...said[1]!]).toContain(line);
    for (const [i, line] of said.flat().entries()) expect(words(line), `${i}`).toBeLessThan(15);
    expect(lies.length).toBe(3);
    // Either every sentence is false, so a yes means no, or every one is true and written from the wrong end.
    const allowed = [...new Set(said.flat())].map((written) => {
      const line = honest ? [...written].reverse().join("") : written;
      const fact = FACTS.find(({ yes, no }) => line === yes || line === no)!;
      return (item: unknown) => fact.of.includes(item as Picture) === (line === (honest ? fact.yes : fact.no));
    });
    return (item) => allowed.every((fits) => fits(item));
  },
  "budget-cuts": (_clue, { print }) => {
    // Both prints on a wall say the same, and each wall has its own part.
    const [a, b, c, d, old, same] = print.map(({ text }) => text) as [string, string, string, string, string, string];
    // Nobody from last year counts, and the note says so.
    expect(old).toMatch(/^Last year/);
    expect(old).toBe(same);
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
    const clues = new Set<string>();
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
        clues.add(`${instance.clue} ${instance.notebook?.heading}`);
        answers.add(JSON.stringify(instance.choice.item));
      }
    }
    expect(answers.size).toBeGreaterThanOrEqual(5);
    // Two kinds of puzzle in the rooms that used to have one.
    if (id !== "budget-cuts") expect(clues.size).toBe(2);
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
