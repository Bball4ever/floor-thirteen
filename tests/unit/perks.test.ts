import { describe, expect, it } from "vitest";
import { CONFIG } from "../../src/config";
import { FLOORS } from "../../src/floors";
import floor13 from "../../src/floors/floor-13.floor";
import testRoom from "../../src/floors/test-room.floor";
import type { FloorDef } from "../../src/floors/types";
import { FRESH, parseProgress, PERKS, slots, toggle, unlocked, type PerkId, type Progress } from "../../src/game/perks";
import { SKIP_PROMPT } from "../../src/game/prompts";
import { makeGame } from "./harness";

const save = (progress: Partial<Progress>): Progress => ({ ...FRESH, ...progress });
/** Plain rooms, so only the perk matters. */
const rooms = (count: number): FloorDef[] => Array.from({ length: count }, (_, i) => ({ ...testRoom, debugOnly: false, id: `room-${i}`, number: 20 + i }));
const start = (perks: PerkId[], floors = rooms(4), difficulty: "normal" | "hard" = "normal") => {
  const h = makeGame(floors, { perks, difficulty });
  h.open();
  return h;
};
/** Presses the skip key once, then lets the doors finish. */
const skip = (h: ReturnType<typeof makeGame>) => {
  h.run(1 / 60, {}, false, 60, true);
  h.run(CONFIG.elevator.doorSeconds + 0.1);
};

describe("unlocking perks", () => {
  it("follows the plan's table", () => {
    expect(PERKS.map((perk) => [perk.floors, perk.name])).toEqual([
      [3, "Good Shoes"], [8, "Thick Skin"], [15, "Coffee"], [25, "Door Stop"], [40, "Good Eyes"], [60, "Wrong Floor"],
    ]);
    expect(unlocked(save({ floors: 2 }))).toEqual([]);
    expect(unlocked(save({ floors: 15 })).map((perk) => perk.id)).toEqual(["good-shoes", "thick-skin", "coffee"]);
  });

  it("lets you wear one, and two after a win", () => {
    let progress = toggle(save({ floors: 20 }), "good-shoes");
    expect(progress.equipped).toEqual(["good-shoes"]);
    progress = toggle(progress, "coffee");
    expect(progress.equipped).toEqual(["coffee"]);
    expect(toggle(progress, "coffee").equipped).toEqual([]);
    expect(toggle(progress, "wrong-floor").equipped).toEqual(["coffee"]);
    expect(slots(progress)).toBe(1);
    expect(toggle({ ...progress, wins: 1 }, "good-shoes").equipped).toEqual(["coffee", "good-shoes"]);
  });

  it("loads old, broken and edited saves without trouble", () => {
    const good = save({ floors: 30, wins: 2, equipped: ["good-shoes", "door-stop"] });
    expect(parseProgress(JSON.stringify(good))).toEqual(good);
    for (const bad of [null, "", "{", "7", "[]", "null", '{"floors":-3,"wins":"x","equipped":"no"}', '{"floors":1.5}']) {
      expect(parseProgress(bad), String(bad)).toEqual(FRESH);
    }
    // Can't wear what isn't unlocked, or more than fits.
    expect(parseProgress('{"floors":8,"equipped":["wrong-floor","thick-skin","good-shoes","thick-skin"]}').equipped).toEqual(["thick-skin"]);
    // The order they were put on survives, so the oldest still makes room first.
    const worn = save({ floors: 30, wins: 1, equipped: ["coffee", "good-shoes"] });
    expect(toggle(parseProgress(JSON.stringify(worn)), "thick-skin").equipped).toEqual(["good-shoes", "thick-skin"]);
  });

  it("counts floors that were really cleared, including ones done again, but not debug jumps", () => {
    const h = start([]);
    const clear = () => {
      h.game.takeCard();
      h.run(CONFIG.elevator.doorSeconds + 0.1);
    };
    clear();
    expect(h.counted()).toBe(1);
    h.open();
    h.game.timer.reset(0);
    h.run(2);
    h.game.retry();
    h.open();
    clear();
    expect(h.counted()).toBe(2);
    h.game.jumpTo("room-0");
    h.open();
    clear();
    expect(h.counted()).toBe(2);
  });
});

describe("what perks do", () => {
  it("Good Shoes: 10% faster, walking and sprinting", () => {
    const distance = (perks: PerkId[], sprint: boolean): number => {
      const h = start(perks);
      h.player.place(0, 0, 1, 0);
      h.run(1, { forward: 1, sprint });
      return h.player.pos.z - 1;
    };
    for (const sprint of [false, true]) expect(distance(["good-shoes"], sprint) / distance([], sprint)).toBeCloseTo(1.1, 2);
  });

  it("Thick Skin: only the first hit each run is free", () => {
    const h = start(["thick-skin"]);
    const hitCosts = (): number => {
      h.run(CONFIG.floor.safeStart + CONFIG.floor.hitProtection);
      h.player.place(0, 0, 3, 0);
      const before = h.game.timer.left;
      expect(h.game.hit()).toBe(true);
      return before - h.game.timer.left;
    };
    expect(hitCosts()).toBe(0);
    expect(h.player.pos.z).toBeLessThan(0);
    expect(hitCosts()).toBe(CONFIG.difficulty.normal.hitCost);
    // Going back a floor is still the same run.
    h.game.timer.reset(0);
    h.run(2);
    h.game.retry();
    h.open();
    expect(hitCosts()).toBe(CONFIG.difficulty.normal.hitCost);
    h.game.startRun("again");
    h.open();
    expect(hitCosts()).toBe(0);
  });

  it("Coffee: sprint comes back twice as fast", () => {
    const refill = (perks: PerkId[]): number => {
      const h = start(perks);
      h.player.stamina = 0;
      h.run(1);
      return h.player.stamina;
    };
    expect(refill(["coffee"]) / refill([])).toBeCloseTo(CONFIG.perks.coffee, 1);
  });

  it("Door Stop: ten more seconds at zero, once per run", () => {
    const h = start(["door-stop"]);
    h.game.timer.reset(0.1);
    h.run(0.2);
    expect(h.game.phase).toBe("floor");
    expect(h.game.timer.left).toBeGreaterThan(9.8);
    expect(h.pops).toContain("+10");
    h.game.timer.reset(0.1);
    h.run(0.2);
    expect(h.game.phase).toBe("lost");
  });

  it("Good Eyes: every keycard shows through walls for the first 3 seconds, and never after", () => {
    for (const floor of FLOORS) {
      const h = start(["good-eyes"], [floor]);
      h.run(0.1);
      // Where the floor draws the real card, it lights up among the fakes instead.
      const { drawsCard, alsoGlow = [] } = h.game.instance;
      const cards = [...(drawsCard ? [] : h.game.cards.map((card) => card.mesh)), ...alsoGlow.filter((mesh) => mesh.isEnabled())];
      expect(cards.length).toBeGreaterThan(0);
      expect(cards.every((mesh) => mesh.renderingGroupId === 1 && mesh.isEnabled()), floor.id).toBe(true);
      h.run(CONFIG.perks.eyesSeconds);
      expect(cards.every((mesh) => mesh.renderingGroupId === 0 && mesh.scaling.x === 1), floor.id).toBe(true);
      expect(cards.every((mesh) => mesh.isEnabled()), floor.id).toBe(true);
      const plain = start([], [floor]);
      plain.run(0.1);
      expect(plain.game.cards.every((card) => card.mesh.renderingGroupId === 0), floor.id).toBe(true);
    }
  });
});

describe("Wrong Floor", () => {
  it("skips one floor from inside the elevator, once per run, and it doesn't count as cleared", () => {
    const h = start(["wrong-floor"]);
    const first = h.game.floor.id;
    h.run(0.05);
    expect(h.hud().prompt).toBe(SKIP_PROMPT);
    h.player.place(0, 0, 2, 0);
    skip(h);
    expect(h.game.floor.id).toBe(first);
    h.player.place(0, 0, -1.6, 0);
    skip(h);
    expect(h.game.floor.id).not.toBe(first);
    expect([h.game.cleared, h.game.done, h.counted()]).toEqual([1, 0, 0]);
    h.open();
    h.run(0.05);
    expect(h.hud().prompt).toBe("");
    skip(h);
    expect(h.game.phase).toBe("floor");
  });

  it("does nothing without the perk", () => {
    const h = start([]);
    skip(h);
    expect(h.game.phase).toBe("floor");
    expect(h.game.cleared).toBe(0);
  });

  it("keeps the floor skipped when you lose and go back", () => {
    const h = start(["wrong-floor"], rooms(4), "hard");
    h.game.takeCard();
    h.run(1.2);
    h.open();
    skip(h);
    h.open();
    expect(h.game.cleared).toBe(2);
    h.game.timer.reset(0);
    h.run(2);
    expect(h.game.retryAt).toBe(0);
    h.game.retry();
    h.open();
    h.game.takeCard();
    h.run(1.2);
    expect(h.game.cleared).toBe(2);
    expect(h.game.done).toBe(1);
  });

  it("can't get past a floor by losing right after skipping the first one", () => {
    const h = start(["wrong-floor"], rooms(4), "hard");
    skip(h);
    h.open();
    h.game.timer.reset(0);
    h.run(2);
    expect(h.game.retryAt).toBe(1);
  });

  it("never works on Floor 13", () => {
    const h = start(["wrong-floor"], [floor13]);
    skip(h);
    expect(h.game.phase).toBe("floor");
    expect(h.game.canSkip()).toBe(false);
  });

  it("can be the last regular floor, and Floor 13 still comes next", () => {
    const h = start(["wrong-floor"], [...rooms(1), floor13]);
    skip(h);
    expect(h.game.floor.id).toBe("floor-13");
  });
});
