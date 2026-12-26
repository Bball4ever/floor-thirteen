import { describe, expect, it } from "vitest";
import { CONFIG } from "../../src/config";
import { FLOORS } from "../../src/floors";
import { makeGame, walkForCard } from "./harness";

const words = (text: string): number => text.split(/\s+/).length;

// Every floor file is checked, including ones added later.
describe.each(FLOORS.map((floor) => [floor.name, floor] as const))("%s", (_name, floor) => {
  it("leaves nothing behind after clearing, losing, restarting or jumping", () => {
    const h = makeGame([floor]);
    const clean = h.census();
    for (let i = 0; i < 3; i++) {
      h.game.jumpTo(floor.id);
      h.open();
      h.game.takeCard();
      h.run(CONFIG.elevator.doorSeconds + 0.1);
      expect(h.game.cleared).toBe(i + 1);
      expect(h.census()).toEqual(clean);
    }
    h.open();
    h.run(1, { forward: 1 });
    h.game.timer.reset(0);
    h.run(2);
    h.game.startRun("again");
    expect(h.census()).toEqual(clean);
    h.game.jumpTo(floor.id);
    expect(h.census()).toEqual(clean);
  });

  it("can be completed from every keycard spot, with time to spare", () => {
    const h = makeGame([floor]);
    // Rule-free walk: proves the layout, not the danger.
    const spots = h.game.instance.cardSpots.length;
    for (let i = 0; i < spots; i++) {
      h.game.jumpTo(floor.id);
      h.game.cardSpot = h.game.instance.cardSpots[i]!;
      h.game.instance.update = () => {};
      for (const gate of h.game.instance.gates ?? []) h.world.solids.delete(gate);
      h.open();
      let left = 0;
      const done = walkForCard(h, () => (left = h.game.timer.left));
      expect(done, `spot ${i}`).toBe(true);
      expect(left).toBeGreaterThan(15);
    }
  });

  it("has a short riddle", () => {
    expect(words(floor.riddle)).toBeLessThan(15);
    expect(floor.riddle.split("\n").length).toBeLessThanOrEqual(3);
  });
});

it("has no two floors sharing an id or number", () => {
  expect(new Set(FLOORS.map((f) => f.id)).size).toBe(FLOORS.length);
  expect(new Set(FLOORS.map((f) => f.number)).size).toBe(FLOORS.length);
});
