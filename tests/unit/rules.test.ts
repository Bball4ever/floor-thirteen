import { describe, expect, it } from "vitest";
import { CONFIG } from "../../src/config";
import { NavGrid } from "../../src/core/nav";
import { overlaps } from "../../src/core/physics";
import type { Mannequins } from "../../src/entities/mannequins";
import { FLOORS } from "../../src/floors";
import { planRun, riddleFor } from "../../src/game/run";
import { RULES } from "../../src/rules";
import type { RuleId, StackedRule } from "../../src/rules/types";
import { makeGame } from "./harness";
import { ALL } from "./combos";

/** Straight from the table in PLAN.md. */
const ALLOWED: Record<string, RuleId[]> = {
  "department-store": [],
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
const REAL = FLOORS.filter((floor) => !floor.debugOnly && !floor.final);
const floorOf = (id: string) => FLOORS.find((floor) => floor.id === id)!;
const rule = (id: RuleId): StackedRule => RULES.find((one) => one.id === id)!;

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

it.each(ALL)("%s can't touch you in the safe start, even far from the door", (_name, floor, rules) => {
  const h = makeGame([floor], { rules });
  h.open();
  const { instance } = h.game;
  const grid = new NavGrid(instance.bounds, h.world.solids, CONFIG.player.halfWidth + 0.05, instance.ground);
  const cells = Array.from({ length: grid.size }, (_, cell) => cell).filter((cell) => grid.free[cell] && Math.hypot(grid.center(cell).x, grid.center(cell).z) > 6);
  const crowd = (h.game.live as unknown as { crowd?: Mannequins }[]).find((one) => one.crowd)?.crowd;
  const at = grid.center(cells[Math.floor(cells.length / 2)]!);
  h.player.place(at.x, 0, at.z, 0);
  // As close as anything can get: right behind them.
  if (crowd) (crowd as unknown as { place(one: unknown, x: number, z: number, yaw: number): void }).place(crowd.all[0], at.x, at.z - 0.7, 0);
  h.run(CONFIG.floor.safeStart - 0.1);
  expect(h.pops).toEqual([]);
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
    /** Metres the closest one covers in a second behind the player's back. */
    const stalked = (size: number): number => {
      const h = makeGame([floorOf("budget-cuts")], { rules: [rule("mannequins")] });
      h.open();
      h.run(CONFIG.floor.safeStart + 0.2);
      const crowd = crowdOf(h);
      h.player.place(0, 0, 9, Math.PI);
      crowd.update(1 / 60);
      h.player.size = size;
      const before = crowd.all.map(({ x, z }) => ({ x, z }));
      for (let i = 0; i < 60; i++) crowd.update(1 / 60);
      return Math.max(...crowd.all.map((one, i) => Math.hypot(one.x - before[i]!.x, one.z - before[i]!.z)));
    };
    const full = stalked(1);
    expect(full).toBeGreaterThan(0.5);
    expect(stalked(CONFIG.budget.smallest)).toBeLessThan(full * 0.75);
  });

  it("never stand in a doorway or hit through a shut door on Motion Lights", () => {
    for (let i = 0; i < 12; i++) {
      const h = makeGame([floorOf("motion-lights")], { seed: `doors-${i}`, rules: [rule("mannequins")] });
      h.open();
      h.run(CONFIG.floor.safeStart);
      h.game.timer.frozen = true;
      const { all } = crowdOf(h);
      const gates = h.game.instance.gates!;
      const door = gates[i % gates.length]!;
      const [x, z] = [(door.minX + door.maxX) / 2, (door.minZ + door.maxZ) / 2];
      // Walking in place at a shut door, so it stays shut. They are all on the other side.
      const crowd = crowdOf(h) as unknown as { place(one: unknown, x: number, z: number, yaw: number): void; update(dt: number): void };
      all.forEach((one, n) => crowd.place(one, x + (n - 1) * 1.2, z + 1.6, 0));
      for (let step = 0; step < 60 * 6; step++) {
        h.player.place(x, 0, z - 0.45, Math.PI);
        crowd.update(1 / 60);
        for (const one of all) for (const gate of gates) {
          expect(overlaps({ ...one.box, minY: 0.1 }, gate), `door ${i % gates.length}`).toBe(false);
        }
      }
      expect(h.pops).toEqual([]);
    }
  });

  it("land clear of the player and the furniture when gravity flips back", () => {
    for (const [id, extra] of [["copycat", ["gravity-flip"]], ["upside-down", []]] as const) {
      const h = makeGame([floorOf(id)], { rules: [rule("mannequins"), ...extra.map(rule)] });
      h.open();
      h.run(CONFIG.floor.safeStart);
      h.game.timer.frozen = true;
      const crowd = crowdOf(h) as unknown as {
        all: Mannequins["all"]; nav: NavGrid; ctx: { pull: { direction: number } };
        place(one: unknown, x: number, z: number, yaw: number): void; update(dt: number): void;
      };
      const free = crowd.nav;
      for (let cell = 0; cell < free.size; cell += 7) {
        const at = free.center(cell);
        if (!free.free[cell]) continue;
        h.player.place(at.x, 0, at.z, 0);
        const { pull } = crowd.ctx;
        pull.direction = -1;
        crowd.update(1 / 60);
        for (const one of crowd.all) crowd.place(one, at.x, at.z, 0);
        const pops = h.pops.length;
        pull.direction = 1;
        crowd.update(1 / 60);
        expect(h.pops.length, `${id} at ${at.x},${at.z}`).toBe(pops);
        for (const one of crowd.all) {
          expect(Math.hypot(one.x - at.x, one.z - at.z)).toBeGreaterThanOrEqual(CONFIG.stacked.landing);
          for (const solid of h.world.solids) expect(overlaps({ ...one.box, minY: 0.1 }, solid)).toBe(false);
        }
      }
    }
  });
});

it("a copy waits while a coworker holds you, so it can't hit someone who can't move", () => {
  const h = makeGame([floorOf("small-talk")], { rules: [rule("copycat")] });
  h.open();
  h.run(CONFIG.floor.safeStart);
  h.game.timer.frozen = true;
  h.player.place(0, 0, 6, 0);
  h.run(CONFIG.stacked.copyDelay - 1);
  const pops = h.pops.length;
  h.player.heldFor = CONFIG.smallTalk.hold;
  h.run(CONFIG.smallTalk.hold - 0.1);
  expect(h.pops.length).toBe(pops);
  // It is still coming once they can move again.
  h.run(2);
  expect(h.pops.length).toBeGreaterThan(pops);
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
