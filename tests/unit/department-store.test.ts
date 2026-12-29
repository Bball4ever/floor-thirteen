import { describe, expect, it } from "vitest";
import { CONFIG } from "../../src/config";
import { NavGrid } from "../../src/core/nav";
import { overlaps, sightBlocked } from "../../src/core/physics";
import { canSee } from "../../src/core/view";
import { Mannequins } from "../../src/entities/mannequins";
import store, { pickPrices } from "../../src/floors/department-store.floor";
import type { FloorDef, FloorInstance, Usable } from "../../src/floors/types";
import { makeRng } from "../../src/core/rng";
import { shuffled } from "../../src/puzzles/card-choice";
import type { Things } from "../../src/puzzles/things";
import { makeSigns, outfits, type Outfit } from "../../src/puzzles/window";
import { goOn } from "./follow";
import { makeGame, turnTo } from "./harness";

const M = CONFIG.mannequins;

/** An open hall with chosen mannequins, so each rule can be tested alone. */
function hall(homes: { x: number; z: number }[], wall?: { minX: number; maxX: number; minZ: number; maxZ: number }) {
  let crowd!: Mannequins;
  const floor: FloorDef = {
    ...store,
    id: "hall",
    build(ctx) {
      const bounds = { minX: -10, maxX: 10, maxZ: 30 };
      ctx.scope.solid({ minX: -10, maxX: 10, minY: -1, maxY: 0, minZ: 0, maxZ: 30 });
      if (wall) ctx.scope.solid({ ...wall, minY: 0, maxY: 2.3 });
      crowd = new Mannequins(ctx, bounds, homes);
      return { bounds, height: 3.4, cardSpots: [{ x: 9, y: 1.3, z: 29 }], update: (dt) => crowd.update(dt), onHit: () => crowd.sendHome() };
    },
  };
  const h = makeGame([floor]);
  h.open();
  /** Puts the player somewhere and waits out the safe start with everyone in view or not yet allowed to move. */
  const start = (x: number, z: number, yaw: number) => {
    h.player.place(x, 0, z, yaw);
    h.run(CONFIG.floor.safeStart - 0.05);
  };
  return { ...h, crowd: () => crowd, start };
}

describe("mannequins", () => {
  it("stay frozen while watched", () => {
    const h = hall([{ x: 0, z: 20 }]);
    h.start(0, 10, 0);
    h.run(5);
    expect(h.crowd().all[0]).toMatchObject({ x: 0, z: 20 });
  });

  it("move at their set speed once unseen for long enough", () => {
    const h = hall([{ x: 0, z: 25 }]);
    h.start(0, 10, Math.PI);
    // The wait only begins once the safe start is over.
    expect(h.crowd().all[0]!.z).toBe(25);
    h.run(M.wakeDelay + 1.05);
    // One second of movement at 4.8 m/s: 25 - 4.8 = 20.2.
    expect(h.crowd().all[0]!.z).toBeCloseTo(25 - M.speed, 0);
    h.player.yaw = 0;
    h.run(1 / 60);
    const seenAt = h.crowd().all[0]!.z;
    h.run(1);
    expect(h.crowd().all[0]!.z).toBe(seenAt);
    h.player.yaw = Math.PI;
    h.run(M.wakeDelay - 0.05);
    expect(h.crowd().all[0]!.z).toBe(seenAt);
    h.run(0.2);
    expect(h.crowd().all[0]!.z).toBeLessThan(seenAt);
  });

  it("move when hidden behind a tall shelf, even if you face them", () => {
    const h = hall([{ x: 0, z: 22 }], { minX: -4, maxX: 4, minZ: 16, maxZ: 17 });
    h.start(0, 12, 0);
    h.run(M.wakeDelay + 0.2);
    expect(h.crowd().all[0]!.z).not.toBe(22);
  });

  it("cost one hit, then go home", () => {
    const h = hall([{ x: 0, z: 14 }]);
    h.start(0, 10, Math.PI);
    h.run(CONFIG.mannequins.wakeDelay + 0.9);
    expect(h.pops).toEqual(["-5"]);
    expect(h.player.pos.z).toBeCloseTo(-0.1, 2);
    expect(h.crowd().all[0]).toMatchObject({ x: 0, z: 14 });
  });

  it("only bump you when watched", () => {
    const h = hall([{ x: 0, z: 14 }]);
    h.start(0, 12, 0);
    h.run(3, { forward: 1 });
    expect(h.pops).toEqual([]);
    expect(h.player.pos.z).toBeCloseTo(14 - M.halfWidth - CONFIG.player.halfWidth, 2);
  });

  it("never come near the doorway, and lose interest while you're there", () => {
    const h = hall([{ x: 0, z: 8 }, { x: 4, z: 8 }, { x: -4, z: 8 }]);
    h.start(0, 5, Math.PI);
    for (let i = 0; i < 60 * 25; i++) {
      // Paces in and out of the safe circle, never looking at them.
      h.player.place(0, 0, i % 240 < 120 ? 2 : 3.4, Math.PI);
      h.run(1 / 60);
      for (const one of h.crowd().all) expect(Math.hypot(one.x, one.z)).toBeGreaterThan(M.doorRadius);
    }
    h.player.place(0, 0, -2, Math.PI);
    h.run(8);
    for (const one of h.crowd().all) expect(Math.hypot(one.x - one.home.x, one.z - one.home.z)).toBeLessThan(0.6);
  });
});

describe("sneaking", () => {
  it("circle around to come from behind instead of walking into view", () => {
    // A long wall hides it. The gaps at the ends are about 70 degrees to either side.
    const h = hall([{ x: 0, z: 18 }], { minX: -8.5, maxX: 8.5, minZ: 13, maxZ: 14 });
    h.start(0, 10, 0);
    let framesInView = 0;
    let frames = 0;
    let angle = 0;
    while (h.pops.length === 0 && frames < 60 * 20) {
      const one = h.crowd().all[0]!;
      angle = Math.abs(Math.atan2(one.x - h.player.pos.x, one.z - h.player.pos.z));
      if (canSee(h.player, one.box, 16 / 9, h.world)) framesInView++;
      h.run(1 / 60);
      frames++;
    }
    // The view is about 95 degrees wide. It gets there anyway, from outside it.
    expect(h.pops).toEqual(["-5"]);
    expect(framesInView).toBe(0);
    expect(angle).toBeGreaterThan(Math.PI / 4);
  });
});

describe("mannequins in a crowd", () => {
  /** A window so narrow that nothing is ever seen. */
  const BLIND = 1e-6;

  it("reach a player standing anywhere, so there is no safe spot", () => {
    const h = makeGame([store], { aspect: BLIND });
    h.open();
    h.run(CONFIG.floor.safeStart);
    h.game.timer.frozen = true;
    const grid = new NavGrid(h.game.instance.bounds, [...h.world.solids], CONFIG.player.halfWidth);
    let spots = 0;
    // 7 is coprime with the grid width, so this samples every part of the room, corners included.
    for (let cell = 0; cell < grid.free.length; cell += 7) {
      const { x, z } = grid.center(cell);
      if (!grid.free[cell] || Math.hypot(x, z) < M.doorRadius + 0.5) continue;
      const before = h.pops.length;
      h.player.place(x, 0, z, 0);
      // The longest route is about 35 m, which takes 8 s at 4.8 m/s, plus 2 s of protection.
      for (let t = 0; t < 14 && h.pops.length === before; t += 0.25) h.run(0.25);
      expect(h.pops.length, `standing at ${x},${z}`).toBe(before + 1);
      spots++;
    }
    expect(spots).toBeGreaterThan(200);
  });

  it("still come from behind while you stare at one up close", () => {
    for (const distance of [0.59, 0.8, 1.2]) {
      const h = hall([{ x: 0, z: 15 }, { x: 0, z: 25 }, { x: 4, z: 8 }, { x: -4, z: 8 }]);
      h.start(0, 15 - distance, 0);
      h.run(10);
      expect(h.pops.length, `${distance} m away`).toBeGreaterThan(0);
    }
  });

  it("never overlap, however long they chase", () => {
    const h = makeGame([store]);
    h.open();
    h.game.timer.frozen = true;
    let moved = 0;
    for (let i = 0; i < 40; i++) {
      h.player.place([-10.8, 0, 10.6][i % 3]!, 0, 13.4, i * 1.7);
      const boxes = [...h.world.movers];
      for (let j = 0; j < 20; j++) {
        const x = boxes[0]!.minX;
        h.run(0.05);
        if (boxes[0]!.minX !== x) moved++;
        for (const a of boxes) for (const b of boxes) {
          if (a === b) continue;
          const gap = Math.hypot(a.minX - b.minX, a.minZ - b.minZ);
          expect(gap).toBeGreaterThan(M.minSpacing - 0.001);
        }
      }
    }
    expect(moved).toBeGreaterThan(20);
  });

  it("can't touch you through a shelf", () => {
    // The wall is thinner than touching distance and closes off the whole hall.
    const h = hall([{ x: 0, z: 10.4 }], { minX: -10, maxX: 10, minZ: 10, maxZ: 10.08 });
    h.start(0, 9.68, 0);
    h.run(5);
    expect(h.pops).toEqual([]);
  });
});

describe("mannequin warnings", () => {
  const level = (h: { hud: () => { shadowLeft: number; shadowRight: number } }) =>
    Math.max(h.hud().shadowLeft, h.hud().shadowRight);

  it("darken the side it is on, or both when it is behind you", () => {
    const h = hall([{ x: 0, z: 16 }]);
    h.start(0, 10, Math.PI);
    h.run(0.6);
    expect(h.hud().shadowLeft).toBeGreaterThan(0.2);
    expect(h.hud().shadowLeft).toBeCloseTo(h.hud().shadowRight, 1);
    // Facing left (-x) puts it on the right.
    h.player.yaw = -Math.PI / 2;
    h.run(0.1);
    expect(h.hud().shadowRight).toBeGreaterThan(h.hud().shadowLeft + 0.2);
  });

  it("always come well before a hit, even right as the safe start ends", () => {
    const h = hall([{ x: 0, z: 12 }]);
    h.start(0, 11.3, Math.PI);
    let warned = 0;
    while (h.pops.length === 0) {
      h.run(1 / 60);
      if (level(h) > 0.5) warned += 1 / 60;
    }
    // It can't act until the wake delay is up, and the warning shows for all of it.
    expect(warned).toBeGreaterThan(M.wakeDelay - 0.05);
  });

  it("start over after a hit, with time to react", () => {
    const h = hall([{ x: 0, z: 12 }]);
    h.start(0, 11.3, Math.PI);
    while (h.pops.length === 0) h.run(1 / 60);
    h.player.place(0, 0, 11.3, Math.PI);
    let time = 0;
    while (h.pops.length === 1) {
      h.run(1 / 60);
      time += 1 / 60;
    }
    expect(time).toBeGreaterThan(CONFIG.floor.hitProtection + M.wakeDelay - 0.05);
  });

  it("stop on a look, a hit, a win, a loss and a jump", () => {
    const near = () => {
      const h = hall([{ x: 0, z: 16 }]);
      h.start(0, 10, Math.PI);
      h.run(0.6);
      expect(level(h)).toBeGreaterThan(0.2);
      return h;
    };
    const cases: [string, (h: ReturnType<typeof near>) => void][] = [
      ["look", (h) => (h.player.yaw = 0)],
      ["hit", (h) => h.game.hit()],
      ["win", (h) => (h.game.takeCard(), h.player.place(0, 0, -1, 0))],
      ["loss", (h) => h.game.timer.reset(0)],
      ["jump", (h) => h.game.jumpTo("hall")],
    ];
    for (const [name, act] of cases) {
      const h = near();
      act(h);
      h.run(2 / 60);
      expect(level(h), name).toBe(0);
    }
  });
});

describe("seeing", () => {
  it("never misses one right in front of you, at any pitch or window shape", () => {
    for (const aspect of [0.6, 1, 16 / 9, 3.5]) {
      const h = makeGame([store], { aspect });
      const box = { minX: -M.halfWidth, maxX: M.halfWidth, minY: 0, maxY: M.height, minZ: 10.52, maxZ: 11.08 };
      h.world.solids.clear();
      h.player.place(0, 0, 10, 0);
      // Straight at it from 0.8 m away, from the floor to over its head.
      for (let pitch = -0.6; pitch <= 1.2; pitch += 0.05) {
        h.player.pitch = pitch;
        expect(canSee(h.player, box, aspect, h.world), `aspect ${aspect} pitch ${pitch}`).toBe(true);
      }
      h.player.yaw = Math.PI;
      h.player.pitch = 0;
      expect(canSee(h.player, box, aspect, h.world)).toBe(false);
    }
  });
});

describe("Department Store layout", () => {
  it("hides every keycard spot from the doorway, at least 14 m away", () => {
    const h = makeGame([store]);
    for (const spot of h.game.instance.cardSpots) {
      expect(Math.hypot(spot.x, spot.z)).toBeGreaterThan(14);
      for (const x of [-0.5, 0, 0.5]) {
        for (const z of [-1.6, 0, 1]) {
          expect(sightBlocked({ x, y: 1.6, z }, spot, h.world), `${spot.x},${spot.z} from ${x},${z}`).toBe(true);
        }
      }
    }
  });

  it("starts every mannequin on open floor, away from the doorway and the cards", () => {
    const h = makeGame([store]);
    expect(h.world.movers.size).toBe(3);
    for (const mover of h.world.movers) {
      const x = (mover.minX + mover.maxX) / 2;
      const z = (mover.minZ + mover.maxZ) / 2;
      expect(Math.hypot(x, z)).toBeGreaterThan(5);
      for (const solid of h.world.solids) expect(overlaps(mover, solid)).toBe(false);
      for (const spot of h.game.instance.cardSpots) expect(Math.hypot(spot.x - x, spot.z - z)).toBeGreaterThan(1.5);
    }
  });

  it("has nothing low enough to climb", () => {
    const h = makeGame([store]);
    for (const solid of [...h.world.solids, ...h.world.movers]) {
      expect(solid.maxY <= 0 || solid.maxY > CONFIG.player.jumpHeight + 0.2).toBe(true);
    }
  });

  it("always leaves a way through, wherever the mannequins freeze", () => {
    let checked = 0;
    for (let seed = 0; seed < 6; seed++) {
      const h = makeGame([store], { seed: `freeze-${seed}` });
      h.open();
      h.game.timer.frozen = true;
      const targets = [...h.game.instance.cardSpots, ...h.game.instance.usables!.map(({ spot }) => spot), { x: 0, z: 0.25 }];
      // Wander between spots without looking, then freeze everyone and look for a path.
      for (let i = 0; i < 24; i++) {
        const at = targets[(seed + i) % targets.length]!;
        h.player.place(at.x + 0.9, 0, Math.max(3.5, at.z - 0.9), i);
        h.run(0.7);
        const { x, z } = h.player.pos;
        if (z < 0.5) continue;
        const grid = new NavGrid(h.game.instance.bounds, [...h.world.solids, ...h.world.movers], CONFIG.player.halfWidth);
        const reached = grid.fieldTo(x, z);
        for (const target of targets) {
          // Somewhere within arm's reach of the target must be connected to the player.
          const close = [...reached.keys()].filter((cell) => {
            const at = grid.center(cell);
            return Math.hypot(at.x - target.x, at.z - target.z) < 1.4;
          });
          expect(close.some((cell) => reached[cell]! >= 0), `seed ${seed} step ${i} to ${target.x},${target.z}`).toBe(true);
          checked++;
        }
      }
    }
    expect(checked).toBeGreaterThan(300);
  });
});

it("simulates fast enough for a slow laptop", () => {
  const h = makeGame([store]);
  h.open();
  h.run(4);
  h.player.place(0, 0, 14, 0);
  const steps = 600;
  const start = performance.now();
  for (let i = 0; i < steps; i++) {
    if (i % 60 === 0) h.player.place((i / 60) % 5, 0, 13.5, i);
    h.run(1 / 60);
  }
  // A 60 FPS frame is 16.7 ms. This leaves wide room for a much slower machine.
  expect((performance.now() - start) / steps).toBeLessThan(2);
});

describe("dressing the window", () => {
  type Shop = FloorInstance & { signs: string[]; outfit: Outfit; things: Things };
  const NAMES = ["glasses", "hat", "scarf", "shoe", "tie"] as const;

  /** What each kind of sign means, written separately from the floor's own rules. */
  const READ: [RegExp, (at: (name: string) => number, a: string, b: string) => boolean][] = [
    [/^The (\w+) (?:is|are) at one end\.$/, (at, a) => at(a) === 1 || at(a) === 3],
    [/^The (\w+) (?:is|are) in the window, but not on the left\.$/, (at, a) => at(a) > 1],
    [/^The (\w+) (?:is|are) in the window, but not on the right\.$/, (at, a) => at(a) === 1 || at(a) === 2],
    [/^The (\w+) (?:is|are) somewhere to the left of the (\w+)\.$/, (at, a, b) => at(a) > 0 && at(b) > at(a)],
    [/^The (\w+) and the (\w+) stand side by side\.$/, (at, a, b) => at(a) > 0 && at(b) > 0 && Math.abs(at(a) - at(b)) === 1],
    [/^The (\w+) and the (\w+) are both here, but never side by side\.$/, (at, a, b) => at(a) > 0 && at(b) > 0 && Math.abs(at(a) - at(b)) === 2],
  ];
  it("has one best deal and one total, and neither is the easy guess", () => {
    const right = new Set<number>();
    for (let i = 0; i < 300; i++) {
      const { prices, best, ringUp } = pickPrices(makeRng(`prices-${i}`), 5);
      const saved = prices.map(({ was, now }) => was - now);
      expect(saved.filter((one) => one >= saved[best]!)).toEqual([saved[best]]);
      expect(prices[best]!.was).toBeLessThan(Math.max(...prices.map(({ was }) => was)));
      expect(prices[best]!.now).toBeGreaterThan(Math.min(...prices.map(({ now }) => now)));
      const total = prices[ringUp[0]]!.now + prices[ringUp[1]]!.now;
      expect(total).toBeGreaterThanOrEqual(10);
      expect(total).toBeLessThan(100);
      expect(ringUp).not.toContain(best);
      right.add(best);
    }
    expect(right.size).toBe(5);
  });

  const solve = (signs: readonly string[]): string[] =>
    outfits(NAMES).filter((outfit) =>
      signs.every((sign) => {
        const [shape, test] = READ.find(([one]) => one.test(sign))!;
        const [, a, b] = sign.match(shape)!;
        return test((name) => outfit.indexOf(name as "hat") + 1, a!, b ?? "");
      })).map((outfit) => outfit.join());

  it("has three signs that need each other and allow one answer, on every seed", () => {
    const answers = new Set<string>();
    const kinds = new Set<number>();
    for (let i = 0; i < 300; i++) {
      const rng = makeRng(`window-${i}`);
      const outfit = shuffled(rng, NAMES).slice(0, 3) as unknown as Outfit;
      const signs = makeSigns(rng, shuffled(rng, NAMES), outfit);
      expect(solve(signs), signs.join(" ")).toEqual([outfit.join()]);
      for (const sign of signs) {
        expect(solve(signs.filter((one) => one !== sign)).length).toBeGreaterThan(1);
        expect(sign.split(" ").length).toBeLessThan(15);
        expect(sign).not.toMatch(/glasses is|(?<!glasses) are (?!both)/);
        kinds.add(READ.findIndex(([shape]) => shape.test(sign)));
      }
      answers.add(outfit.join());
    }
    expect(answers.size).toBeGreaterThan(50);
    expect([...kinds].sort()).toEqual(READ.map((_, i) => i));
  });

  it("opens the case only for the right outfit, and keeps it open after a hit", () => {
    const h = makeGame([store]);
    h.open();
    h.game.timer.frozen = true;
    const shop = h.game.instance as Shop;
    expect(solve(shop.signs)).toEqual([shop.outfit.join()]);
    const press = (usable: Usable): void => {
      const { spot } = usable;
      h.player.place(spot.x, 0, spot.z - 1.2, 0);
      turnTo(h.player, spot.x, spot.y, spot.z);
      h.game.instance.update = () => {};
      h.run(1 / 60);
      expect(h.hud().prompt).toBe(usable.label);
      h.run(1 / 60, {}, true);
    };
    const bell = () => shop.usables!.at(-1)!;
    while (shop.trail!.at < 3) goOn(h);
    const now = shop.notebook!.lines;
    expect([...now].sort()).toEqual([...shop.signs].sort());
    press(bell());
    expect(h.pops).toEqual([]);
    // The right clothes in the wrong order.
    const wrong = [shop.outfit[1], shop.outfit[2], shop.outfit[0]];
    for (let step; (step = shop.things.stepToward(wrong)); ) press(step);
    press(bell());
    expect(h.pops).toEqual(["-5"]);
    expect(h.game.instance.outOfReach!()).toBe("Locked");
    for (let step; (step = shop.nextStep!()); ) press(step);
    // Each one really hangs on its dummy, in front of it and between its feet and hat.
    shop.things.slots.forEach(({ thing, spot }) => {
      const { x, y, z } = thing!.mesh.position;
      expect(x).toBeCloseTo(spot.x);
      expect(y).toBeGreaterThan(0.4);
      expect(y).toBeLessThan(2.4);
      expect(Math.abs(z - spot.z)).toBeLessThan(0.5);
    });
    expect(h.pops).toEqual(["-5"]);
    expect(h.game.instance.outOfReach!()).toBe("");
    expect(h.game.instance.carrying).toBeNull();
    expect(h.game.instance.clue).not.toContain("bell");
    expect(h.game.instance.outOfReach!()).toBe("");
    h.run(CONFIG.floor.safeStart);
    h.player.place(0, 0, 3, 0);
    h.game.hit();
    expect(h.game.instance.outOfReach!()).toBe("");
  });
});
