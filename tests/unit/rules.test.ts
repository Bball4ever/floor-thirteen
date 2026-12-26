import { describe, expect, it } from "vitest";
import { CONFIG } from "../../src/config";
import { NavGrid } from "../../src/core/nav";
import type { Mannequins } from "../../src/entities/mannequins";
import { FLOORS } from "../../src/floors";
import { planRun, riddleFor } from "../../src/game/run";
import { RULES } from "../../src/rules";
import type { RuleId, StackedRule } from "../../src/rules/types";
import { makeGame } from "./harness";
import { CAREFUL } from "./players";

/** Straight from the table in PLAN.md. */
const ALLOWED: Record<string, RuleId[]> = {
  "department-store": ["gravity-flip", "copycat", "bad-lights"],
  "upside-down": ["mannequins", "copycat"],
  "chess-club": ["bad-lights"],
  "perfectly-normal-office": [],
  "motion-lights": ["mannequins", "copycat"],
  "quiet-please": ["copycat", "bad-lights"],
  "wet-floor": ["bad-lights"],
  "budget-cuts": ["mannequins", "bad-lights"],
  copycat: ["mannequins", "gravity-flip", "bad-lights"],
  "long-hallway": ["mannequins", "bad-lights"],
  "lost-and-found": ["mannequins", "copycat"],
  "small-talk": ["copycat", "bad-lights"],
};
const REAL = FLOORS.filter((floor) => !floor.debugOnly);
const floorOf = (id: string) => FLOORS.find((floor) => floor.id === id)!;
const rule = (id: RuleId): StackedRule => RULES.find((one) => one.id === id)!;

/** Every set of one or two rules a floor may get. */
function combos(ids: readonly RuleId[]): StackedRule[][] {
  const rules = ids.map(rule);
  return [...rules.map((one) => [one]), ...rules.flatMap((a, i) => rules.slice(i + 1).map((b) => [a, b]))];
}
const ALL = REAL.flatMap((floor) => combos(floor.allows).map((rules) => [`${floor.name} + ${rules.map((r) => r.name).join(" + ")}`, floor, rules] as const));

describe("the stacked rules", () => {
  it("are allowed exactly where the plan says", () => {
    expect(RULES.map((one) => one.id).sort()).toEqual(["bad-lights", "copycat", "gravity-flip", "mannequins"]);
    expect(REAL.map((floor) => floor.id).sort()).toEqual(Object.keys(ALLOWED).sort());
    for (const floor of REAL) expect([...floor.allows].sort(), floor.id).toEqual([...ALLOWED[floor.id]!].sort());
    expect(() => makeGame([floorOf("chess-club")]).game.jumpTo("chess-club", [rule("copycat")])).toThrow();
  });

  it("follow the plan's tiers in every run, and the same seed gives the same ones", () => {
    const seen = new Set<string>();
    for (let i = 0; i < 300; i++) {
      const run = planRun(`tiers-${i}`, FLOORS, RULES);
      expect(planRun(`tiers-${i}`, FLOORS, RULES)).toEqual(run);
      // Adding rules never changes which floors come when.
      expect(planRun(`tiers-${i}`, FLOORS).map((stop) => stop.floor.id)).toEqual(run.map((stop) => stop.floor.id));
      run.forEach(({ floor, rules }, at) => {
        const ids = rules.map((one) => one.id);
        expect(new Set(ids).size).toBe(ids.length);
        for (const id of ids) expect(ALLOWED[floor.id]).toContain(id);
        const room = floor.allows.length;
        if (at < 4) expect(ids.length).toBe(0);
        else if (at < 8) expect(ids.length).toBe(Math.min(1, room));
        else {
          expect(ids.length).toBeGreaterThanOrEqual(Math.min(1, room));
          expect(ids.length).toBeLessThanOrEqual(2);
        }
        seen.add(`${floor.id}/${[...ids].sort().join("+")}`);
      });
    }
    // Every allowed set really comes up.
    for (const [name, floor, rules] of ALL) expect(seen, name).toContain(`${floor.id}/${rules.map((r) => r.id).sort().join("+")}`);
  });

  it("add their line to the riddle, which never takes more than three", () => {
    for (const one of RULES) expect(one.line.split(" ").length).toBeLessThan(15);
    for (const [name, floor, rules] of ALL) {
      const lines = riddleFor({ floor, rules }).split("\n");
      expect(lines.length, name).toBeLessThanOrEqual(3);
      for (const one of rules) expect(lines).toContain(one.line);
    }
  });
});

describe.each(ALL)("%s", (_name, floor, rules) => {
  it("leaves nothing behind, and can't touch you in the safe start, at the doorway or in the elevator", () => {
    const h = makeGame([floor], { rules });
    const clean = h.census();
    expect(h.game.live.length).toBe(rules.length);
    h.open();
    h.player.place(0, 0, 1, 0);
    h.run(CONFIG.floor.safeStart - 0.1);
    expect(h.pops).toEqual([]);
    h.game.timer.frozen = true;
    h.run(14);
    h.player.place(0, 0, -1.6, 0);
    h.run(8);
    expect(h.pops).toEqual([]);
    h.game.jumpTo(floor.id, rules);
    expect(h.census()).toEqual(clean);
    h.game.jumpTo(floor.id);
    expect(h.game.live).toEqual([]);
    expect(h.census()).toEqual(makeGame([floor]).census());
  });
});

describe("added mannequins", () => {
  const crowdOf = (h: ReturnType<typeof makeGame>) => (h.game.live[0] as unknown as { crowd: Mannequins }).crowd;
  const floors = REAL.filter((floor) => floor.allows.includes("mannequins"));

  it.each(floors.map((floor) => [floor.name, floor] as const))("start away from the doorway and the keycards on %s, all of them", (_name, floor) => {
    for (let i = 0; i < 12; i++) {
      const h = makeGame([floor], { seed: `homes-${i}`, rules: [rule("mannequins")] });
      const { all } = crowdOf(h);
      expect(all.length).toBe(CONFIG.stacked.mannequins);
      for (const one of all) {
        expect(Math.hypot(one.x, one.z)).toBeGreaterThanOrEqual(CONFIG.stacked.fromDoor);
        for (const card of h.game.instance.cardSpots) expect(Math.hypot(one.x - card.x, one.z - card.z)).toBeGreaterThan(0.85);
      }
    }
  });

  it.each(floors.map((floor) => [floor.name, floor] as const))("never seal off a keycard on %s, wherever one freezes", (_name, floor) => {
    const h = makeGame([floor], { rules: [rule("mannequins")] });
    const crowd = crowdOf(h) as unknown as { nav: NavGrid };
    const { instance } = h.game;
    const gates = new Set(instance.gates);
    const solids = [...h.world.solids].filter((solid) => !gates.has(solid));
    const w = CONFIG.mannequins.halfWidth;
    const me = CONFIG.player.halfWidth + 0.01;
    let tried = 0;
    for (let cell = 0; cell < crowd.nav.size; cell += 5) {
      if (!crowd.nav.free[cell]) continue;
      const { x, z } = crowd.nav.center(cell);
      const grid = new NavGrid(instance.bounds, [...solids, { minX: x - w, maxX: x + w, minY: 0, maxY: 1.85, minZ: z - w, maxZ: z + w }], me, undefined, undefined, 0.2);
      const field = grid.fieldTo(0, 0.7);
      for (const card of instance.cardSpots) {
        let reach = false;
        for (let dx = -1.4; dx <= 1.4 && !reach; dx += 0.2) {
          for (let dz = -1.4; dz <= 1.4 && !reach; dz += 0.2) {
            const at = grid.cell(card.x + dx, card.z + dz);
            reach = Math.hypot(dx, dz) < 1.4 && field[at]! >= 0;
          }
        }
        expect(reach, `frozen at ${x},${z}`).toBe(true);
      }
      tried++;
    }
    expect(tried).toBeGreaterThan(8);
  }, 30_000);

  it("stand on the ceiling while gravity is flipped, and come down with it", () => {
    const h = makeGame([floorOf("copycat")], { rules: [rule("mannequins"), rule("gravity-flip")] });
    h.open();
    h.game.timer.frozen = true;
    const { all } = crowdOf(h);
    const { every } = CONFIG.gravityFlip;
    h.player.place(2, 0, 2.1, 0);
    h.run(every + 1);
    expect(h.player.gravity).toBe(-1);
    for (const one of all) expect(one.box.maxY).toBeCloseTo(h.game.instance.height, 5);
    h.run(every);
    expect(h.player.gravity).toBe(1);
    for (const one of all) expect(one.box.minY).toBe(0);
    // The next run starts the right way up, however this one ended.
    h.run(every);
    h.game.startRun("again");
    h.open();
    h.run(1, { forward: 1 });
    expect(h.player.gravity).toBe(1);
  });

  it("slow down along with someone who has shrunk", () => {
    const h = makeGame([floorOf("budget-cuts")]);
    h.player.size = CONFIG.budget.smallest;
    expect(CONFIG.mannequins.speed * h.player.stride).toBeLessThan(CONFIG.player.sprintSpeed * h.player.stride);
    expect(h.player.stride).toBeLessThan(0.7);
  });
});

describe("Bad Lights", () => {
  it("flickers, but never goes dark and never flashes more than three times a second", () => {
    const h = makeGame([floorOf("wet-floor")], { rules: [rule("bad-lights")] });
    h.open();
    h.game.timer.frozen = true;
    const drops: number[] = [];
    let last = 1;
    let dim = 0;
    const seconds = 90;
    for (let i = 0; i < seconds * 60; i++) {
      h.run(1 / 60);
      const { light } = h.game;
      expect(light).toBeGreaterThanOrEqual(CONFIG.badLights.dimmest);
      if (light < 1 && last === 1) drops.push(i / 60);
      dim += Number(light < 1);
      last = light;
    }
    expect(drops.length).toBeGreaterThan(15);
    drops.forEach((at) => expect(drops.filter((other) => other >= at && other < at + 1).length).toBeLessThanOrEqual(3));
    expect(dim / (seconds * 60)).toBeGreaterThan(0.1);
    expect(dim / (seconds * 60)).toBeLessThan(0.5);
    h.game.startRun("again");
    expect(h.game.light).toBe(1);
  });
});

// Bad Lights changes what you see, not what can happen, so the other rules stand in for it here.
const RISKY = ALL.filter(([, , rules]) => rules.every((one) => one.id !== "bad-lights"));
it.each(RISKY)("%s can be cleared by a careful player on the shortest clock", (_name, floor, rules) => {
  const spots = makeGame([floor]).game.instance.cardSpots.length;
  let wins = 0;
  for (let i = 0; i < 10; i++) wins += Number(CAREFUL[floor.id]!(`stacked-${i}`, i % spots, { rules }).cleared);
  expect(wins).toBeGreaterThanOrEqual(7);
}, 60_000);
