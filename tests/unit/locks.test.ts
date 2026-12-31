import { describe, expect, it } from "vitest";
import { CONFIG } from "../../src/config";
import budgetCuts from "../../src/floors/budget-cuts.floor";
import copycat from "../../src/floors/copycat.floor";
import motionLights from "../../src/floors/motion-lights.floor";
import { COUPLES, SPELLINGS } from "../../src/puzzles/couples";
import type { Picture } from "../../src/puzzles/art";
import type { FloorDef, FloorInstance } from "../../src/floors/types";
import { makeRng } from "../../src/core/rng";
import { makeGame } from "./harness";
import { type Bulbs, describeRow, fitsAll, pickRows } from "../../src/puzzles/bulbs";
import { OBJECTS } from "../../src/puzzles/riddles";
import type { Trail } from "../../src/puzzles/trail";

function start<T>(floor: FloorDef, seed = "test") {
  const h = makeGame([floor], { seed });
  h.open();
  h.game.timer.frozen = true;
  return { h, floor: h.game.instance as FloorInstance & T };
}
type Game = ReturnType<typeof start>["h"];

describe("the buttons in Copycat", () => {
  type Office = { lock: { open: boolean }; pairs: { done: boolean; riddle: string; all: Spot[]; buttons: Spot[] }[]; copy: { at: object | null } };
  type Spot = { x: number; z: number; picture: Picture; right: boolean };
  const walk = (h: Game, x: number, z: number, sprint = false): void => {
    for (let i = 0; i < 600 && Math.hypot(h.player.pos.x - x, h.player.pos.z - z) > 0.15; i++) {
      h.player.yaw = Math.atan2(x - h.player.pos.x, z - h.player.pos.z);
      h.run(1 / 60, { forward: 1, sprint });
    }
  };

  it.each([
    [0, 0], [0, 1], [1, 0], [1, 1],
  ] as const)("finish side %i with one person and their copy, whichever comes first (%i)", (pair, which) => {
    const { h, floor } = start<Office>(copycat);
    // Everything before it is solved.
    floor.trail!.solve(pair);
    if (pair) floor.pairs[0]!.done = true;
    const [first, second] = [floor.pairs[pair]!.buttons[which]!, floor.pairs[pair]!.buttons[1 - which]!];
    h.player.place(first.x, 0, first.z, 0);
    walk(h, first.x, first.z);
    walk(h, second.x, second.z);
    expect(floor.lock.open).toBe(false);
    expect(h.game.instance.clue).toBeTruthy();
    h.run(CONFIG.copycat.delay - 1);
    expect(floor.pairs[pair]!.done).toBe(true);
    expect(floor.lock.open).toBe(pair === 1);
    // Nobody had to be touched, and there is still time to step away.
    expect(h.pops).toEqual([]);
    expect(floor.trail!.at).toBe(pair + 2);
    // To the side of where the copy is coming from.
    if (first.x === second.x) walk(h, second.x + (Math.abs(second.x) < 5 ? 2.6 : -2.6) * Math.sign(second.x), second.z);
    else walk(h, second.x, second.z + (second.z > 9 ? -2.7 : 2.9));
    h.run(2);
    expect(h.pops).toEqual([]);
  });

  it("need both pairs, and a finished pair stays finished after a hit", () => {
    const { h, floor } = start<Office>(copycat);
    floor.trail!.solve(0);
    const [a, b] = floor.pairs[0]!.buttons as [Spot, Spot];
    h.player.place(a.x, 0, a.z, 0);
    walk(h, b.x, b.z);
    h.run(CONFIG.copycat.delay - 1);
    expect(floor.pairs.map(({ done }) => done)).toEqual([true, false]);
    expect(floor.lock.open).toBe(false);
    h.game.hit();
    expect(floor.pairs[0]!.done).toBe(true);
    expect(h.game.instance.clue).toBe(`Right side: ${floor.pairs[1]!.riddle}`);
  });

  it("cost time when two that don't belong together are held down, once each time", () => {
    const { h, floor } = start<Office>(copycat);
    floor.trail!.solve(0);
    const { all } = floor.pairs[0]!;
    const wrong = all.find(({ right }) => !right)!;
    const other = all.find((one) => one !== wrong && one.right)!;
    h.player.place(other.x, 0, other.z, 0);
    h.run(1);
    walk(h, wrong.x, wrong.z);
    h.run(CONFIG.copycat.delay - 1);
    expect(h.pops).toEqual(["-5"]);
    expect(floor.pairs[0]!.done).toBe(false);
  });

  it("have a riddle that fits two of the four pictures on each side, and never the same picture twice", () => {
    const riddles = new Set<string>();
    for (let i = 0; i < 60; i++) {
      const { floor } = start<Office>(copycat, `couple-${i}`);
      const pictures = floor.pairs.flatMap(({ all }) => all.map(({ picture }) => picture));
      expect(new Set(pictures).size).toBe(8);
      floor.pairs.forEach(({ riddle, all, buttons }, side) => {
        const spelling = SPELLINGS.find((one) => one.riddle === riddle);
        const couple = spelling ? { both: all.map(({ picture }) => picture).filter((picture, i, names) => names.some((other, n) => n !== i && spelling.of(other) === spelling.of(picture))), never: [] } : COUPLES.find((one) => one.riddle === riddle)!;
        // Nobody could pair up the others.
        expect(couple.both.length).toBe(2);
        for (const { both } of COUPLES) if (both.join() !== couple.both.join()) expect(both.every((picture) => all.some((one) => one.picture === picture)), both.join()).toBe(false);
        expect(buttons.map(({ picture }) => picture).sort()).toEqual([...couple.both].sort());
        for (const { picture } of all) expect((couple.never ?? []) as readonly string[]).not.toContain(picture);
        expect(riddle.split(" ").length, riddle).toBeLessThan(15);
        // One side after the other, and the clue says which.
        floor.trail!.solve(side);
        expect(floor.clue).toBe(`${side ? "Right" : "Left"} side: ${riddle}`);
        expect(all.every(({ x }) => (side ? x > -0.8 : x < -1.2))).toBe(true);
        riddles.add(riddle);
      });
    }
    expect(riddles.size).toBe(COUPLES.length + SPELLINGS.length);
  });

  it("ask about one side with a riddle and the other by spelling, every time", () => {
    for (let i = 0; i < 30; i++) {
      const { floor } = start<Office>(copycat, `kinds-${i}`);
      expect(floor.pairs.filter(({ riddle }) => SPELLINGS.some((one) => one.riddle === riddle)).length).toBe(1);
    }
  });

  it("do nothing before their own turn", () => {
    const { h, floor } = start<Office>(copycat);
    for (const { buttons } of floor.pairs) {
      const [a, b] = buttons as [Spot, Spot];
      h.player.place(a.x, 0, a.z, 0);
      walk(h, b.x, b.z);
      h.run(CONFIG.copycat.delay - 1);
    }
    expect(h.game.instance.trail!.at).toBe(0);
    expect(floor.pairs.some(({ done }) => done)).toBe(false);
  });

  it("never open for one person alone, however fast", () => {
    const { h, floor } = start<Office>(copycat);
    // Without a copy to help.
    const { update } = h.game.instance;
    h.game.instance.update = (dt) => {
      update(dt);
      (floor as unknown as { copy: { reset(): void } }).copy.reset();
    };
    for (const [i, { buttons }] of floor.pairs.entries()) {
      floor.trail!.solve(i);
      const [a, b] = buttons as [Spot, Spot];
      h.player.place(a.x, 0, a.z, 0);
      for (let i = 0; i < 6; i++) walk(h, (i % 2 ? a : b).x, (i % 2 ? a : b).z, true);
    }
    expect(floor.pairs.some(({ done }) => done)).toBe(false);
    expect(floor.lock.open).toBe(false);
  });
});

describe("the eyes in Motion Lights", () => {
  type Dark = { dark: boolean };
  it("are only there in the dark, up out of reach, and never the same ones for long", () => {
    const { h, floor } = start<Dark>(motionLights);
    const open = () => h.scene.meshes.filter((mesh) => mesh.name === "eyes" && mesh.isEnabled());
    const seen = new Set<string>();
    for (let i = 0; i < 6; i++) {
      h.player.place(-8, 0, 4, Math.PI / 2);
      h.run(0.8, { forward: 1 });
      expect(floor.dark).toBe(false);
      expect(open()).toEqual([]);
      h.run(1.5);
      expect(floor.dark).toBe(true);
      for (const { position } of open()) expect(position.y).toBeGreaterThan(CONFIG.player.height + 0.5);
      seen.add(open().map(({ position }) => position.x + position.z).join());
    }
    expect(seen.size).toBeGreaterThan(3);
    expect(h.pops).toEqual([]);
  });
});
describe("the bulbs", () => {
  it("can always be lit, never start lit, and pressing one twice changes nothing", () => {
    for (let i = 0; i < 40; i++) {
      const { floor, h } = (() => { const h = makeGame([motionLights], { seed: `bulbs-${i}` }); h.open(); return { h, floor: h.game.instance as unknown as { bulbs: Bulbs[] } }; })();
      for (const bulbs of floor.bulbs) {
        expect(bulbs.on).toContain(false);
        const before = [...bulbs.on];
        for (const usable of bulbs.usables) {
          usable.use();
          if (bulbs.solved) break;
          expect(bulbs.on).not.toEqual(before);
          usable.use();
          expect(bulbs.on).toEqual(before);
        }
        for (let n = 0; n < 9 && !bulbs.solved; n++) bulbs.step!.use();
        expect(bulbs.solved).toBe(true);
        expect(bulbs.on).not.toContain(false);
      }
      expect(h.pops).toEqual([]);
    }
  });

  it("lead to notes that fit one card, and every one of the three is needed", () => {
    for (let i = 0; i < 200; i++) {
      const rng = makeRng(`rows-${i}`);
      const rows = pickRows(rng, 5);
      for (const row of rows) {
        const notes = describeRow(rng, row, rows);
        expect(notes.length).toBe(3);
        expect(rows.filter((one) => fitsAll(one, notes))).toEqual([row]);
        for (const note of notes) expect(rows.filter((one) => fitsAll(one, notes.filter((other) => other !== note))).length).toBeGreaterThan(1);
      }
    }
  });

  it("stand where the lights stay on and nothing comes, for as long as anyone likes", () => {
    const { h, floor } = start<{ dark: boolean; booths: { x: number; z: number }[]; shapes: { stalker: { x: number; z: number; place(x: number, z: number): void } }[] }>(motionLights);
    h.game.timer.frozen = true;
    h.run(CONFIG.floor.safeStart);
    for (const [i, { x, z }] of floor.booths.entries()) {
      const side = i ? 1 : -1;
      floor.shapes[0]!.stalker.place(x + 2.5, z + side * 1.2);
      h.player.place(x, 0, z + side, i ? Math.PI : 0);
      h.run(20);
      expect(floor.dark).toBe(false);
      expect(h.pops).toEqual([]);
    }
  });
});

describe("the fine print in Budget Cuts", () => {
  it("fits one card and nothing that stands on a desk", () => {
    for (let i = 0; i < 40; i++) {
      const h = makeGame([budgetCuts], { seed: `memo-${i}` });
      const { choice, trail } = h.game.instance as unknown as { choice: { items: Picture[]; item: Picture }; trail: Trail };
      trail.solve(2);
      const fits = choice.items.filter((picture) => OBJECTS[picture]!.some((line) => trail.clue.includes(line)));
      expect(fits).toEqual([choice.item]);
      expect(new Set(choice.items).size).toBe(5);
      for (const picture of choice.items) expect(trail.links[2]!.usables!.map(({ label }) => label).join()).not.toMatch(new RegExp(`\\b${picture}\\b`));
    }
  });

  it("can't be seen at full size, and is clear to someone small", () => {
    const { h } = start(budgetCuts);
    const riding = makeGame([budgetCuts]);
    expect(riding.scene.meshes.filter((mesh) => mesh.name.startsWith("print-")).some((mesh) => mesh.isEnabled())).toBe(false);
    const panels = () => h.scene.meshes.filter((mesh) => mesh.name.startsWith("print-"));
    h.run(1 / 60);
    expect(panels().length).toBe(2);
    expect(panels().every((mesh) => !mesh.isEnabled())).toBe(true);
    // It isn't there before the tiny door has been opened.
    h.player.size = CONFIG.budget.smallest;
    h.run(1 / 60);
    expect(panels().every((mesh) => !mesh.isEnabled())).toBe(true);
    h.player.size = 1;
    h.game.instance.trail!.solve(1);
    h.run(1 / 60);
    expect(panels().every((mesh) => !mesh.isEnabled())).toBe(true);
    h.game.instance.trail!.solve(2);
    h.run(1 / 60);
    expect(panels().every((mesh) => !mesh.isEnabled())).toBe(true);
    h.run(CONFIG.budget.shrinkSeconds * 0.7);
    expect(h.player.size).toBeLessThan(CONFIG.budget.print.clear);
    expect(panels().every((mesh) => mesh.isEnabled() && mesh.material!.alpha === 1)).toBe(true);
  });
});
