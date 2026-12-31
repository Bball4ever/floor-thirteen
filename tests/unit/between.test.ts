import { describe, expect, it } from "vitest";
import { CONFIG } from "../../src/config";
import { NavGrid } from "../../src/core/nav";
import { makeRng } from "../../src/core/rng";
import { FLOORS } from "../../src/floors";
import { ROOF } from "../../src/floors/roof";
import type { Usable } from "../../src/floors/types";
import { LINES, makeBeds, makeNameLock, makeReflection, NAMES, PAGES_BEFORE } from "../../src/puzzles/between";
import { LAMP_EXAMPLE, LAMP_RULES } from "../../src/puzzles/lamp-board";
import { lampsFit, makeLamps, waysToPlace } from "../../src/puzzles/lamps";
import { ordersThatFit } from "../../src/puzzles/lineup";
import { makeGame, turnTo } from "./harness";

const words = (text: string): number => text.split(/\s+/).length;

describe("the puzzles on the floor between", () => {
  it("has an example that is right, and the only way to be right", () => {
    expect(lampsFit(LAMP_EXAMPLE, LAMP_EXAMPLE.lamps)).toBe(true);
    expect(waysToPlace(LAMP_EXAMPLE)).toBe(1);
    // It breaks when any lamp goes, or one more comes.
    LAMP_EXAMPLE.walls.forEach((wall, i) => wall === null && expect(lampsFit(LAMP_EXAMPLE, LAMP_EXAMPLE.lamps.map((on, n) => (n === i ? !on : on)))).toBe(false));
    expect(waysToPlace({ size: 2, walls: [null, null, null, null] })).toBe(2);
    for (const rule of LAMP_RULES) expect(words(rule)).toBeLessThan(15);
  });

  it("each have exactly one answer, on every seed", () => {
    const seen = new Set<string>();
    let most = 0;
    for (let i = 0; i < 150; i++) {
      const rng = makeRng(`between-${i}`);
      const mirror = makeReflection(rng, CONFIG.between.mirror);
      expect(mirror).not.toEqual(mirror.map((row) => [...row].reverse()));
      const lamps = makeLamps(rng, CONFIG.between.lamps, CONFIG.between.share);
      expect(waysToPlace(lamps)).toBe(1);
      expect(lampsFit(lamps, lamps.lamps)).toBe(true);
      expect(lamps.walls.some((wall) => typeof wall === "number")).toBe(true);
      const { order, facts } = makeBeds(rng, CONFIG.between.beds);
      expect(ordersThatFit(order, facts)).toEqual([order]);
      // Every line is needed.
      for (const fact of facts) expect(ordersThatFit(order, facts.filter((one) => one !== fact)).length).toBeGreaterThan(1);
      for (const { text } of facts) expect(words(text), text).toBeLessThan(15);
      most = Math.max(most, facts.length);
      seen.add(order.join());
    }
    expect(seen.size).toBeGreaterThan(140);
    expect(most).toBeLessThanOrEqual(7);
  });

  it("spell the name in the letter, which can always be dialed", () => {
    for (const [letter, lines] of Object.entries(LINES)) {
      for (const line of lines) {
        expect(line[0]).toBe(letter);
        expect(words(line), line).toBeLessThan(15);
      }
    }
    for (const name of NAMES) {
      for (let i = 0; i < 40; i++) {
        const { lines, wheels } = makeNameLock(makeRng(`${name}-${i}`), name);
        expect(lines.map((line) => line[0]).join("")).toBe(name);
        expect(new Set(lines).size).toBe(name.length);
        wheels.forEach((wheel, n) => {
          expect(wheel).toContain(name[n]);
          expect(wheel[0]).not.toBe(name[n]);
          expect(new Set(wheel).size).toBe(8);
        });
      }
    }
  });
});

describe("the floor between", () => {
  const arrive = (seed: string, cleared = 9) => {
    const h = makeGame(FLOORS, { seed, ending: ROOF });
    h.game.cabin.restore(3);
    h.game.cleared = cleared;
    (h.game as unknown as { board(): void }).board();
    const button = (label: string): void => {
      const usable = h.game.cabin.usables.find((one) => one.label === label)!;
      h.player.place(-0.5, 0, -0.9, 0);
      turnTo(h.player, usable.spot.x, usable.spot.y, usable.spot.z);
      h.run(1 / 60);
      expect(h.hud().prompt).toBe(label);
      h.run(1 / 60, {}, true);
    };
    /** Walks somewhere it can be seen from, looks, and presses the key. */
    const press = (usable: Usable): void => {
      const { spot } = usable;
      const grid = new NavGrid(h.game.instance.bounds, h.world.solids, CONFIG.player.halfWidth + 0.02);
      const field = grid.fieldTo(0, 0.7);
      for (const far of [1.1, 1.5]) {
        for (let turn = 0; turn < 24; turn++) {
          const [x, z] = [spot.x + far * Math.sin((turn * Math.PI) / 12), spot.z + far * Math.cos((turn * Math.PI) / 12)];
          if (Math.abs(x) > 4.6 || z < 0.5 || z > 27.6 || (field[grid.cell(x, z)] ?? -1) < 0 || !grid.free[grid.cell(x, z)]) continue;
          h.player.place(x, 0, z, 0);
          turnTo(h.player, spot.x, spot.y, spot.z);
          if (h.game.canUse(usable)) return h.run(1 / 60, {}, true);
        }
      }
      throw new Error(`Nobody can reach "${usable.label}" at ${spot.x}, ${spot.y}, ${spot.z}`);
    };
    return { h, button, press };
  };

  it.each(["a", "b", "c", "d"])("can be walked and solved, room by room, in run %s", (seed) => {
    const { h, button, press } = arrive(seed);
    const { floor } = h.game;
    const { left } = h.game.timer;
    button("Press 9½");
    expect(h.hud().place).toBe("Floor 9½");
    h.open();
    expect(h.hud().time).toBe("");
    const clues = new Set<string>();
    const { instance } = h.game;
    for (let i = 0; instance.nextStep!(); i++) {
      expect(i).toBeLessThan(120);
      clues.add(instance.clue!);
      expect(words(instance.clue!)).toBeLessThan(15);
      expect(h.game.hasCard).toBe(false);
      press(instance.nextStep!()!);
      h.run(1 / 60);
      expect(words(h.hud().line)).toBeLessThan(15);
      // Let a wall go down.
      if (!clues.has(instance.clue!)) h.run(CONFIG.between.sink + 0.2);
    }
    expect(clues.size).toBe(4);
    const { x, y, z } = h.game.cardSpot;
    h.player.place(x, 0, z - 1.2, 0);
    turnTo(h.player, x, y, z);
    h.run(1 / 60, {}, true);
    expect(h.game.hasCard).toBe(true);
    h.player.place(0, 0, -1.6, 0);
    h.run(CONFIG.elevator.doorSeconds + 0.2);
    // Back to the same floor, with nothing lost and something gained.
    expect([h.game.phase, h.game.floor, h.game.cleared, h.game.timer.left]).toEqual(["ride", floor, 9, left]);
    expect(h.game.gifts).toContain("good-eyes");
    expect(h.game.saved.metGuest).toBe(true);
    expect(h.game.masterKey).toBe(CONFIG.masterKey.uses);
    expect(h.pops).toEqual([]);
    expect(h.game.cabin.usables.map(({ label }) => label)).not.toContain("Press 9½");
  });

  it("shuts its rooms until they are solved, and the keycard until the name is right", () => {
    const { h, button } = arrive("shut");
    button("Press 9½");
    h.open();
    h.player.place(0, 0, 3, 0);
    h.run(4, { forward: 1, sprint: true });
    expect(h.player.pos.z).toBeLessThan(7);
    h.player.place(0, 0, 26.3, 0);
    const { x, y, z } = h.game.cardSpot;
    turnTo(h.player, x, y, z);
    h.run(1 / 60, {}, true);
    expect(h.hud().prompt).toBe("Locked. It wants a name.");
    expect(h.game.hasCard).toBe(false);
  });

  it("hangs three pages of the letter on the way, and never says so", () => {
    for (let i = 0; i < 12; i++) {
      const { h, button } = arrive(`pages-${i}`);
      button("Press 9½");
      h.open();
      const { pages, rooms } = h.game.instance as unknown as { pages: { lines: string[]; hung: number[] }; rooms: { notebook: { lines: string[] } }[] };
      expect(pages.hung.length).toBe(PAGES_BEFORE);
      const last = rooms[3]!.notebook.lines.join("\n");
      pages.lines.forEach((line, n) => expect(last.includes(`Page ${n + 1}: ${line}`)).toBe(!pages.hung.includes(n)));
    }
  });

  it("lets anyone out from anywhere, if they ask twice", () => {
    const { h, button } = arrive("quit");
    button("Press 9½");
    h.open();
    h.player.place(1, 0, 4, 0);
    h.run(1 / 60);
    expect(h.hud().canLeave).toBe(true);
    h.run(1 / 60, {}, false, 60, true);
    expect(h.game.phase).toBe("floor");
    // Once, by accident, and long ago, doesn't count.
    h.run(CONFIG.leaveSeconds + 0.5);
    h.run(1 / 60, {}, false, 60, true);
    expect(h.game.phase).toBe("floor");
    h.run(1 / 60, {}, false, 60, true);
    expect(h.game.phase).toBe("closing");
    h.run(CONFIG.elevator.doorSeconds + 0.2);
    expect([h.game.phase, h.game.cleared, h.game.masterKey, h.game.metGuest]).toEqual(["ride", 9, 0, false]);
    expect(h.player.pos.z).toBeLessThan(0);
  });

  it("can be left at any time, and found again", () => {
    const { h, button } = arrive("leave");
    button("Press 9½");
    h.open();
    button("Leave this floor");
    h.run(CONFIG.elevator.doorSeconds + 0.2);
    expect([h.game.phase, h.game.cleared, h.game.metGuest]).toEqual(["ride", 9, false]);
    expect(h.game.gifts).toEqual([]);
    button("Press 9½");
    expect(h.hud().place).toBe("Floor 9½");
  });

  it("leaves nothing behind", () => {
    const { h, button } = arrive("clean");
    const before = h.census();
    button("Press 9½");
    h.open();
    button("Leave this floor");
    h.run(CONFIG.elevator.doorSeconds + 0.2);
    expect(h.census()).toEqual(before);
  });

  it("isn't offered without the button", () => {
    const h = makeGame(FLOORS, { seed: "none", ending: ROOF });
    expect(h.game.cabin.usables.some(({ label }) => label.includes("9½"))).toBe(false);
  });
});
