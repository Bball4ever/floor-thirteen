import { describe, expect, it } from "vitest";
import { CONFIG } from "../../src/config";
import { NavGrid } from "../../src/core/nav";
import { FLOORS } from "../../src/floors";
import type { Secrets } from "../../src/floors/secrets";
import type { Usable } from "../../src/floors/types";
import type { Trail } from "../../src/puzzles/trail";
import { WALL_RIDDLES } from "../../src/puzzles/wall-riddles";
import { goOn } from "./follow";
import { makeGame, turnTo } from "./harness";

/** The last floor has three keycards in its trail, so its own file tests all of this. */
const TRAILS = FLOORS.filter((floor) => !floor.final && makeGame([floor]).game.instance.trail);
const words = (text: string): number => text.split(/\s+/).length;

describe.each(TRAILS.map((floor) => [floor.name, floor] as const))("the trail in %s", (_name, floor) => {
  const start = (seed: string) => {
    const h = makeGame([floor], { seed });
    h.open();
    h.game.timer.frozen = true;
    h.game.instance.update = () => {};
    return { h, room: h.game.instance, trail: h.game.instance.trail as Trail };
  };

  it("has a clue from the first second, and each part leads to the next", () => {
    const stories = new Set<string>();
    for (let i = 0; i < 25; i++) {
      const { h, room, trail } = start(`trail-${i}`);
      expect(trail.links.length).toBeGreaterThanOrEqual(3);
      const clues = new Set<string>();
      const done: string[] = [];
      let lines = -1;
      let page = room.notebook!.title;
      for (let at = 0; ; at = trail.at) {
        expect(words(room.clue!), room.clue).toBeLessThan(15);
        // One line on the screen, whoever's screen it is.
        expect(room.clue!.length, room.clue).toBeLessThanOrEqual(80);
        expect(room.clue).not.toMatch(/undefined|NaN|\n/);
        // Where to go is always said outright, in a line or two.
        expect(words(trail.where), trail.where).toBeLessThanOrEqual(24);
        expect(trail.where).not.toMatch(/undefined|NaN|\n/);
        expect(clues.has(room.clue!), room.clue).toBe(false);
        clues.add(room.clue!);
        // Everything it says goes in the notebook, once, and stays there. A floor of several rooms has a page for each.
        if (room.notebook!.title !== page) lines = -1;
        page = room.notebook!.title;
        expect(room.notebook!.lines.length).toBeGreaterThanOrEqual(lines);
        lines = room.notebook!.lines.length;
        for (const line of room.notebook!.lines) expect(line).not.toMatch(/undefined|NaN/);
        expect(room.hints!.length).toBe(3);
        for (const hint of room.hints!) expect(words(hint), hint).toBeLessThan(15);
        if (trail.done && !room.nextStep!()) break;
        for (let press = 0; trail.at === at && press < 80; press++) {
          done.push(JSON.stringify(room.nextStep!()?.spot));
          goOn(h);
          if (trail.done && !room.nextStep!()) break;
        }
        if (trail.done && at === trail.at) break;
        expect(trail.at, `after "${trail.links[at]!.clue}"`).toBe(at + 1);
      }
      // Nothing about doing it right costs time.
      expect(h.pops.filter((pop) => !pop.startsWith("+"))).toEqual([]);
      // Where every room has a page, the story is in what has to be done there.
      stories.add([...clues].join() + (page ? done.join() : room.notebook!.lines.join()));
    }
    expect(stories.size).toBeGreaterThan(15);
  });

  it("keeps what is solved after a hit, and starts over on another visit", () => {
    const parts = start("count").trail.links.length;
    for (let n = 1; n < parts; n++) {
      const { h, trail } = start("keep");
      for (let i = 0; trail.at < n && i < 200; i++) goOn(h);
      h.run(CONFIG.floor.safeStart + 0.1);
      h.player.place(0, 0, 1, 0);
      expect(h.game.hit()).toBe(true);
      expect(trail.at).toBe(n);
      h.game.jumpTo(floor.id);
      expect(h.game.instance.trail!.at).toBe(0);
    }
  });

  it("only holds back what an earlier part puts there", () => {
    const { room, trail } = start("early");
    const offered = new Set(room.usables!.map(({ spot }) => spot));
    trail.links.forEach(({ usables = [], placed }, i) => {
      for (const { spot } of usables) expect(offered.has(spot), trail.links[i]!.clue).toBe(!placed || i === 0);
    });
  });

  it("can be reached and pressed, all of it", () => {
    for (let i = 0; i < 4; i++) {
      const { h, room, trail } = start(`reach-${i}`);
      for (const gate of room.gates ?? []) h.world.solids.delete(gate);
      const grid = new NavGrid(room.bounds, h.world.solids, CONFIG.player.halfWidth + 0.02, room.ground);
      const field = grid.fieldTo(0, 0.7);
      const pressable = (usable: Usable): boolean => {
        const { x, y, z } = usable.spot;
        // Things near the ceiling, on a floor where people walk on it.
        const up = y > 2 && room.height > 4;
        for (const far of [0.7, 1, 1.3]) for (let turn = 0; turn < 16; turn++) {
          const [sx, sz] = [x + Math.sin((turn / 8) * Math.PI) * far, z + Math.cos((turn / 8) * Math.PI) * far];
          if (sz < 0.4 || Math.abs(sx) > room.bounds.maxX - 0.35 || sz > room.bounds.maxZ - 0.35 || field[grid.cell(sx, sz)]! < 0) continue;
          h.player.place(sx, 0, sz, 0);
          if (floor.id === "budget-cuts" && trail.at > 0) h.player.size = CONFIG.budget.smallest;
          if (up) [h.player.gravity, h.player.pos.y] = [-1, room.height];
          turnTo(h.player, x, y, z);
          if (h.game.canUse(usable)) return true;
        }
        return false;
      };
      for (let presses = 0; presses < 200; presses++) {
        // Wrong answers have to be as easy to give as right ones.
        for (const usable of trail.links[trail.at]!.usables ?? []) expect(pressable(usable), `${usable.label} at ${JSON.stringify(usable.spot)}`).toBe(true);
        if (trail.done) break;
        goOn(h);
      }
      expect(trail.done).toBe(true);
    }
  });

  it("keeps the walls clear of anything hidden there", () => {
    for (let i = 0; i < 12; i++) {
      const h = makeGame([floor], { seed: `walls-${i}` });
      h.game.cleared = 8;
      h.game.run = Array.from({ length: 9 }, () => h.game.run[0]!);
      (h.game as unknown as { board(): void }).board();
      const { secrets } = h.game as unknown as { secrets: Secrets | null };
      expect(secrets!.all.length).toBeGreaterThan(0);
      for (const { spot, kind } of secrets!.all) for (const at of h.game.instance.trail!.spots) {
        expect(Math.hypot(at.x - spot.x, at.y - spot.y, at.z - spot.z), kind).toBeGreaterThanOrEqual(CONFIG.secrets.clear);
      }
    }
  });
});

it("fills the notebook on screen only while out on the floor", () => {
  const h = makeGame([TRAILS[0]!]);
  h.run(0.1);
  // On the way up it is about who runs the building, never about the floor.
  expect(h.hud().notebook!.title).toContain("runs this place");
  h.open();
  expect(h.hud().notebook).toEqual(h.game.instance.notebook);
});

it("is how every floor works", () => {
  const without = FLOORS.filter((floor) => !floor.debugOnly && !makeGame([floor]).game.instance.trail).map(({ id }) => id);
  expect(without).toEqual([]);
});

it("has riddles for things on walls that fit after a word or two, and no two alike", () => {
  const all = Object.values(WALL_RIDDLES).flat();
  expect(new Set(all).size).toBe(all.length);
  for (const line of all) expect(words(line), line).toBeLessThanOrEqual(11);
});
