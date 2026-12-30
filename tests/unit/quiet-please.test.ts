import { describe, expect, it } from "vitest";
import { CONFIG } from "../../src/config";
import { tally } from "./drive";
import { C, play, start } from "./players/quiet-please";

describe("Quiet Please", () => {
  it("fills the meter by sprinting and jumping, never by walking, and drains it slowly", () => {
    const { h, floor } = start();
    h.player.place(8, 0, 2, -Math.PI / 2);
    h.run(2, { forward: 1 });
    expect(floor.noise).toBe(0);
    h.run(1, { forward: 1, sprint: true });
    expect(floor.noise).toBeCloseTo(1 / C.sprintFills, 1);
    const before = floor.noise;
    h.run(1 / 60, { jump: true });
    expect(floor.noise).toBeCloseTo(before + C.jump, 1);
    const full = floor.noise;
    h.run(C.drainDelay + 1);
    expect(floor.noise).toBeCloseTo(full - 1 / C.drains, 1);
    expect(h.hud().meter).toEqual({ label: "Noise", value: floor.noise });
  });

  it("lets anyone run on the rugs without a sound, but not beside them", () => {
    const { h, floor } = start();
    for (const { aside, from, to } of C.rugs) {
      h.player.place(aside - 0.3, 0, (from + to) / 2, -Math.PI / 2);
      h.run(0.25, { forward: 1, sprint: true });
      expect(floor.noise).toBe(0);
    }
    h.player.place(8, 0, 5.2, -Math.PI / 2);
    h.run(0.25, { forward: 1, sprint: true });
    expect(floor.noise).toBeGreaterThan(0);
  });

  it("keeps the back covers you have read once the bookcase asks about them", () => {
    const { h, floor } = start();
    for (const { x, z } of floor.books) {
      h.player.place(x, 0, z - 1, 0);
      h.run(1 / 60);
    }
    floor.trail!.solve(2);
    h.player.place(-6, 0, 16.9, 0);
    const lines = h.game.instance.notebook!.lines.join();
    for (const { summary } of floor.asked) expect(lines).toContain(summary);
  });

  it("counts each pile once, and hides the meter on other floors", () => {
    const { h, floor } = start();
    const { box } = floor.piles[0]!;
    h.player.place((box.minX + box.maxX) / 2, 0, box.minZ - 0.8, 0);
    h.run(0.6, { forward: 1 });
    expect(floor.piles[0]!.down).toBe(true);
    expect(floor.noise).toBeCloseTo(C.pile, 1);
    h.run(0.8, { forward: -1 });
    expect(floor.noise).toBeLessThan(C.pile + 0.01);
    h.game.startRun("next");
    h.run(0.1);
    expect(h.hud().meter).toBeNull();
  });

  it("sends the Librarian from far away, and she gives up when it's quiet again", () => {
    for (const [x, z] of [[0, 3], [-8, 9], [8, 9], [0, 15], [0, 24], [8, 22]] as const) {
      const { h, floor } = start();
      h.run(CONFIG.floor.safeStart);
      h.player.place(x, 0, z, 0);
      h.run(0.1);
      floor.noise = 0.9;
      h.run(1 / 60, { jump: true });
      expect(floor.chasing).toBe(true);
      expect(floor.librarian.distanceFrom(floor.librarian.x, floor.librarian.z), `${x},${z}`).toBeGreaterThanOrEqual(C.startsAway - 1);
      expect(h.pops).toEqual([]);
      floor.noise = 0.01;
      h.run(1);
      expect(floor.chasing).toBe(false);
      expect(floor.librarian.mesh.isEnabled()).toBe(false);
    }
  });

  it("catches someone who just stands there, then resets everything", () => {
    const { h, floor } = start();
    h.run(CONFIG.floor.safeStart);
    h.player.place(0, 0, 9, 0);
    h.run(0.1);
    floor.noise = 0.9;
    h.run(1 / 60, { jump: true });
    h.run(8);
    expect(h.pops).toEqual(["-5"]);
    expect(floor.noise).toBe(0);
    expect(floor.chasing).toBe(false);
    expect(floor.piles.every((pile) => !pile.down)).toBe(true);
  });

  it.each([0, 1, 2, 3, 4])("is fair to the quiet and rough on the loud, keycard spot %i", (spot) => {
    const careful = tally(8, spot, play(0.6, false));
    const loud = tally(8, spot, play(2, true));
    expect(careful.cleared).toBeGreaterThanOrEqual(0.7);
    expect(loud.unhurt).toBeLessThanOrEqual(0.3);
  }, 60_000);

  it("is just as rough on someone who tiptoes through the piles of books", () => {
    // All the spots together, because some of them have no pile on the shortest way.
    const all = [0, 1, 2, 3, 4].map((spot) => tally(10, spot, play(0, true)).unhurt);
    expect(all.reduce((sum, one) => sum + one, 0) / all.length).toBeLessThanOrEqual(0.3);
  }, 60_000);
});
