import { describe, expect, it } from "vitest";
import { CONFIG } from "../../src/config";
import { tally } from "./drive";
import copycat, { ONE_SIDED } from "../../src/floors/copycat.floor";
import type { Trail } from "../../src/puzzles/trail";
import { makeGame } from "./harness";
import { play, start } from "./players/copycat";

describe("Copycat", () => {
  it("walks exactly where you were 5 seconds ago", () => {
    const { h, copy } = start();
    h.player.place(-7, 0, 4.2, 0);
    const trail: { x: number; z: number }[] = [];
    for (let i = 0; i < 60 * 9; i++) {
      trail.push({ x: h.player.pos.x, z: h.player.pos.z });
      h.player.look(0.004, 0);
      h.run(1 / 60, { forward: i % 200 < 140 ? 0.6 : 0 });
      if (i > 60 * 6) {
        const then = trail[trail.length - 1 - 60 * CONFIG.copycat.delay]!;
        expect(Math.hypot(copy.path[0]!.x - then.x, copy.path[0]!.z - then.z)).toBeLessThan(0.1);
      }
    }
  });

  it("never bothers someone reading the riddle, but catches anyone who stands still out there", () => {
    const { h, copy } = start();
    h.run(12);
    h.player.place(0, 0, 2, 0);
    h.run(12);
    expect(copy.visible).toBe(false);
    h.player.place(-7, 0, 9, 0);
    h.run(CONFIG.copycat.delay - 0.5);
    expect(h.pops).toEqual([]);
    h.run(1);
    expect(h.pops).toEqual(["-5"]);
    expect(copy.visible).toBe(false);
    expect(copy.path.length).toBe(0);
  });

  it("always shows itself for a second before it can hurt anyone", () => {
    for (const z of [4.05, 4.3, 5, 5.6]) {
      const { h, copy } = start();
      h.player.place(-1, 0, z, 0);
      let shown = 0;
      let warned = 0;
      for (let i = 0; i < 60 * 9 && !h.pops.length; i++) {
        h.run(1 / 60);
        shown += Number(copy.visible);
        warned += Number(h.hud().shadowLeft + h.hud().shadowRight > 0);
      }
      expect(h.pops).toEqual(["-5"]);
      expect(shown).toBeGreaterThan(60);
      expect(warned).toBeGreaterThan(60);
    }
  });

  it("hangs one copy the wrong way around, where nobody is copied while they look", () => {
    const wrongs = new Set<number>();
    for (let i = 0; i < 40; i++) {
      const h = makeGame([copycat], { seed: `copies-${i}` });
      h.open();
      const floor = h.game.instance as unknown as { painted: string[]; wrong: number; trail: Trail };
      expect(new Set(floor.painted).size).toBe(4);
      for (const picture of floor.painted) expect(ONE_SIDED).toContain(picture);
      wrongs.add(floor.wrong);
      // The four copies are the only planes on the right wall, and one has its left and right swapped.
      const flipped = h.scene.meshes.filter((mesh) => mesh.name === "picture" && mesh.getAbsolutePosition().x > 7.8).map((mesh) => {
        const uv = mesh.getVerticesData("uv")!;
        return uv[0]! > uv[2]!;
      });
      expect(flipped.length).toBe(4);
      expect(flipped.indexOf(true)).toBe(floor.wrong);
      expect(flipped.filter(Boolean).length).toBe(1);
    }
    expect(wrongs.size).toBe(4);
  });

  it("never lets two people pass in the narrow way", () => {
    // The gap is 1.1 m and two bodies need 0.6 + 0.56.
    expect(1.1).toBeLessThan(CONFIG.player.halfWidth * 2 + CONFIG.copycat.halfWidth * 2);
  });

  it.each([0, 1, 2, 3, 4])("is fair to someone who makes way and rough on someone who doesn't, keycard spot %i", (spot) => {
    const careful = tally(10, spot, play(true));
    const careless = tally(10, spot, play(false));
    const sprinter = tally(10, spot, play(false, true));
    expect(careful.cleared).toBeGreaterThanOrEqual(0.7);
    expect(careful.unhurt).toBeGreaterThanOrEqual(0.5);
    expect(careless.unhurt).toBeLessThanOrEqual(0.3);
    expect(sprinter.unhurt).toBeLessThanOrEqual(0.3);
  }, 60_000);
});
