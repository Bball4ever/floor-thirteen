import { describe, expect, it } from "vitest";
import { CONFIG } from "../../src/config";
import { FLOORS } from "../../src/floors";
import { makeGame, walkForCard } from "./harness";

/** These cases only open by where someone walks, or through the floor's own rule, which this test switches off. Their own tests open them. */
const OPENED_BY_RULE = new Set(["nobody-here", "wet-floor", "copycat", "floor-13", "carnival", "staff-only"]);

const words = (text: string): number => text.split(/\s+/).length;

// Every floor file is checked, including ones added later.
describe.each(FLOORS.map((floor) => [floor.name, floor] as const))("%s", (_name, floor) => {
  it("leaves nothing behind after clearing, losing, restarting or jumping", () => {
    const h = makeGame([floor]);
    // Some floors are laid out by the seed, so compare with a new game that only ever saw this one.
    const fresh = (cleared: number, seed = "test") => {
      const other = makeGame([floor], { seed });
      other.game.cleared = cleared;
      other.game.run = Array.from({ length: cleared + 1 }, () => other.game.run[0]!);
      other.game.jumpTo(floor.id);
      return other.census();
    };
    for (let i = 0; i < 3; i++) {
      h.game.jumpTo(floor.id);
      h.open();
      while (!h.game.hasCard) h.game.takeCard();
      h.run(CONFIG.elevator.doorSeconds + 0.1);
      expect(h.game.cleared).toBe(i + 1);
      h.game.jumpTo(floor.id);
      expect(h.census()).toEqual(fresh(i + 1));
    }
    h.open();
    h.run(1, { forward: 1 });
    h.game.timer.reset(0);
    h.run(2);
    h.game.startRun("again");
    // A real run has a safe on its first floor. A jump hides nothing.
    expect(h.census()).toEqual(makeGame([floor], { seed: "again" }).census());
    h.game.jumpTo(floor.id);
    expect(h.census()).toEqual(fresh(0, "again"));
  });

  it("can be completed from every keycard spot, with time to spare", () => {
    const h = makeGame([floor]);
    // Rule-free walk: proves the layout, not the danger.
    const groups = h.game.instance.cardGroups ?? [h.game.instance.cardSpots];
    const spots = Math.max(...groups.map((group) => group.length));
    for (let i = 0; i < spots; i++) {
      h.game.jumpTo(floor.id);
      h.game.cards.forEach((card, n) => (card.spot = groups[n]![i % groups[n]!.length]!));
      h.game.instance.update = () => {};
      // Locks are opened by pressing things on the way, or by the rule that was just switched off.
      if (OPENED_BY_RULE.has(floor.id) || !h.game.instance.nextStep) h.game.instance.outOfReach = () => "";
      // Clues that open nothing aren't needed to walk out, and may be up on the ceiling.
      // In Budget Cuts, only size keeps anyone from a card.
      if (!h.game.instance.outOfReach || floor.id === "budget-cuts") h.game.instance.nextStep = undefined;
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
