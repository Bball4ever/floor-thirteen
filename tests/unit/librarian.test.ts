import { describe, expect, it } from "vitest";
import { CONFIG } from "../../src/config";
import type { Librarian } from "../../src/entities/librarian";
import { library } from "./halls";
import { makeGame } from "./harness";

const C = CONFIG.library;
const start = () => {
  const h = makeGame([library]);
  h.open();
  return { h, librarian: (h.game.instance as unknown as { librarian: Librarian }).librarian };
};

describe("the Librarian", () => {
  it("hears sprinting and jumping, never walking, and forgets slowly", () => {
    const { h, librarian } = start();
    h.player.place(8, 0, 2, -Math.PI / 2);
    h.run(2, { forward: 1 });
    expect(librarian.noise).toBe(0);
    h.run(1, { forward: 1, sprint: true });
    expect(librarian.noise).toBeCloseTo(1 / C.sprintFills, 1);
    const before = librarian.noise;
    h.run(1 / 60, { jump: true });
    expect(librarian.noise).toBeCloseTo(before + C.jump, 1);
    const full = librarian.noise;
    h.run(C.drainDelay + 1);
    expect(librarian.noise).toBeCloseTo(full - 1 / C.drains, 1);
    expect(h.hud().meter).toEqual({ label: "Noise", value: librarian.noise });
  });

  it("takes the meter along when the floor is over", () => {
    const { h, librarian } = start();
    librarian.noise = 0.5;
    h.run(1 / 60);
    expect(h.hud().meter).not.toBeNull();
    h.game.startRun("next");
    h.run(0.1);
    expect(h.hud().meter).toBeNull();
  });

  it("comes from far away, and gives up when it's quiet again", () => {
    for (const [x, z] of [[0, 3], [-8, 9], [8, 9], [0, 15], [0, 24], [8, 22]] as const) {
      const { h, librarian } = start();
      h.run(CONFIG.floor.safeStart);
      h.player.place(x, 0, z, 0);
      h.run(0.1);
      librarian.noise = 0.9;
      h.run(1 / 60, { jump: true });
      expect(librarian.chasing).toBe(true);
      const { stalker } = librarian;
      expect(stalker.distanceFrom(stalker.x, stalker.z), `${x},${z}`).toBeGreaterThanOrEqual(C.startsAway - 1);
      expect(h.pops).toEqual([]);
      librarian.noise = 0.01;
      h.run(1);
      expect(librarian.chasing).toBe(false);
      expect(stalker.mesh.isEnabled()).toBe(false);
    }
  });

  it("loses someone who goes quiet at once, and catches someone who doesn't", () => {
    for (const loud of [false, true]) {
      const { h, librarian } = start();
      h.run(CONFIG.floor.safeStart);
      h.player.place(0, 0, 9, 0);
      h.run(0.1);
      librarian.noise = 0.9;
      h.run(1 / 60, { jump: true });
      expect(librarian.chasing).toBe(true);
      for (let i = 0; i < 80 && !h.pops.length; i++) h.run(0.1, { jump: loud });
      expect(h.pops).toEqual(loud ? ["-5"] : []);
      expect(librarian.noise).toBe(0);
      expect(librarian.chasing).toBe(false);
    }
  });
});
