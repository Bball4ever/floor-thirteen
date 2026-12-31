import { describe, expect, it } from "vitest";
import { CONFIG } from "../../src/config";
import { FLOORS } from "../../src/floors";
import { goOn } from "./follow";
import { makeGame } from "./harness";

const { costs, stuckAfter } = CONFIG.frontDesk;
const words = (text: string): number => text.split(/\s+/).length;
const start = (floor = FLOORS.find(({ id }) => id === "staff-only")!, seed = "desk") => {
  const h = makeGame([floor], { seed, difficulty: "easy" });
  h.open();
  // Past the floors without a clock, where hints are free.
  h.game.cleared = CONFIG.difficulty.easy.calmFloors;
  h.game.timer.frozen = true;
  return h;
};
const ask = (h: ReturnType<typeof makeGame>) => {
  h.game.tick(1 / 60, { intent: { forward: 0, strafe: 0, sprint: false, jump: false }, interact: false, help: true });
  return h.hud().desk!;
};

describe("the front desk", () => {
  it("sells three hints for one thing, each dearer than the last, then has nothing more to say", () => {
    const h = start();
    h.run(0.1);
    const { hints } = h.game.instance;
    expect(h.hud().desk).toEqual({ text: "", cost: costs[0], stuck: false });
    costs.forEach((cost, i) => {
      expect(ask(h)).toEqual({ text: hints![i], cost: costs[i + 1] ?? null, stuck: false });
      expect(h.pops.at(-1)).toBe(`-${cost}`);
    });
    ask(h);
    expect(h.pops.length).toBe(costs.length);
  });

  it("starts again with every step forward, and remembers what was paid for", () => {
    const h = start();
    h.run(0.1);
    ask(h);
    const first = h.hud().desk!.text;
    for (let i = 0; i < 80 && h.hud().desk!.text; i++) {
      h.game.instance.nextStep!()!.use();
      h.run(0.1);
    }
    expect(h.hud().desk).toMatchObject({ text: "", cost: costs[0] });
    expect(ask(h).text).not.toBe(first);
    // A hit takes nothing back. Another visit does.
    h.run(CONFIG.floor.safeStart);
    const paid = h.hud().desk!.text;
    h.player.place(0, 0, 2, 0);
    h.game.hit();
    h.run(0.1);
    expect(h.hud().desk!.text).toBe(paid);
    h.game.cleared = 0;
    h.game.jumpTo("staff-only");
    h.run(0.1);
    expect(h.hud().desk).toBe(null);
    h.open();
    h.run(0.1);
    expect(h.hud().desk).toMatchObject({ text: "", cost: 0 });
  });

  it("offers louder after a while, but never takes the last of anyone's time", () => {
    const h = start();
    h.run(stuckAfter - 1);
    expect(h.hud().desk!.stuck).toBe(false);
    h.run(1.1);
    expect(h.hud().desk!.stuck).toBe(true);
    h.game.timer.reset(costs[0]!);
    ask(h);
    expect(h.pops).toEqual([]);
    expect(h.game.phase).toBe("floor");
  });
});

it.each(["normal", "hard"] as const)("%s has no front desk: nothing is offered, and the key does nothing", (difficulty) => {
  for (const floor of FLOORS) {
    const h = makeGame([floor], { difficulty });
    h.open();
    h.run(0.1);
    const offer = h.hud().desk;
    expect(offer, floor.id).toEqual({ text: "", cost: null, stuck: false });
    expect(ask(h), floor.id).toEqual(offer);
    expect(h.pops, floor.id).toEqual([]);
  }
});

it.each(FLOORS.filter(({ debugOnly }) => !debugOnly).map((floor) => [floor.name, floor] as const))("%s has short, plain help at every step of its puzzle", (_name, floor) => {
  for (let run = 0; run < 6; run++) {
    const h = start(floor, `help-${run}`);
    const { instance } = h.game;
    const heard = new Set<string>();
    const listen = (): void => {
      const { hints = [] } = instance;
      expect(new Set(hints).size).toBe(hints.length);
      for (const hint of hints) {
        expect(words(hint), hint).toBeLessThan(15);
        expect(hint).not.toMatch(/undefined|NaN|null/);
      }
      heard.add(hints.join("\n"));
    };
    listen();
    expect(instance.hints!.length).toBeGreaterThan(0);
    for (let i = 0; i < 80; i++) {
      const { trail } = instance;
      const look = trail?.look;
      const step = instance.nextStep?.() ?? (look ? { label: trail.clue, use: () => look.see() } : null);
      if (!step) break;
      // Nobody can get stuck where the desk has nothing to say.
      expect(instance.hints!.length, step.label).toBeGreaterThan(0);
      if (trail) goOn(h);
      else step.use();
      listen();
    }
    if (instance.trail) expect(heard.size).toBeGreaterThan(1);
  }
});
