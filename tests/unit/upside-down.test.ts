import { describe, expect, it } from "vitest";
import { CONFIG } from "../../src/config";
import { makeRng } from "../../src/core/rng";
import upsideDown, { codeOf, LAYOUT, pickCodes, turned } from "../../src/floors/upside-down.floor";
import { sweepSpots } from "./drive";
import { makeGame } from "./harness";
import { G, type Instance, play } from "./players/upside-down";

describe("Upside Down", () => {
  it("flips every 10 seconds, with the warning 2 seconds before", () => {
    const h = makeGame([upsideDown]);
    h.open();
    h.player.place(0, 0, 5, 0);
    h.run(7.9);
    expect(h.hud().alert).toBe(0);
    h.run(0.2);
    expect(h.hud().alert).toBeGreaterThan(0);
    expect(h.player.gravity).toBe(1);
    h.run(1.8);
    h.run(0.1);
    expect(h.player.gravity).toBe(-1);
    h.run(1);
    expect(h.player.pos.y).toBeCloseTo(4.2, 1);
    expect(h.hud().alert).toBe(0);
    h.run(9);
    expect(h.player.gravity).toBe(1);
  });

  it("always has normal gravity at the doorway, so the elevator can be reached from the ceiling", () => {
    const h = makeGame([upsideDown]);
    h.open();
    h.run(10.2);
    expect(h.player.gravity).toBe(1);
    h.run(1.2, { forward: 1 });
    expect(h.player.gravity).toBe(-1);
    expect(h.player.pos.z).toBeGreaterThan(G.flippedAboveZ);
    h.game.takeCard();
    h.player.yaw = Math.PI;
    h.run(2.5, { forward: 1 });
    expect(h.game.cleared).toBe(1);
    expect(h.player.gravity).toBe(1);
  });

  it("lets the player wait out any flip on any clear pad", () => {
    const h = makeGame([upsideDown]);
    h.open();
    h.run(CONFIG.floor.safeStart);
    LAYOUT.forEach((line, row) =>
      [...line].forEach((spot, col) => {
        if (spot !== "." || row < 1) return;
        h.game.timer.reset(60);
        h.player.place((col - 3) * 2, 0, row * 2 + 1, 0);
        // place() turns the player upright, so drop them on whichever surface is live.
        (h.game.instance as Instance).flip.direction = 1;
        (h.game.instance as Instance).flip.left = 0.5;
        h.run(4);
        expect(h.pops, `row ${row} col ${col}`).toEqual([]);
      }),
    );
  });

  it("can't be crossed along the floor, even jumping, but can along the ceiling", () => {
    const h = makeGame([upsideDown]);
    h.open();
    h.player.place(-2, 0, 11, 0);
    h.run(2, { forward: 1, sprint: true, jump: true });
    expect(h.player.pos.z).toBeLessThan(13.6);
    h.player.place(-2, 0, 11, 0);
    (h.game.instance as Instance).flip.left = 0.01;
    h.run(1);
    h.run(1.5, { forward: 1, sprint: true });
    expect(h.player.pos.z).toBeGreaterThan(15);
  });

  it("is fair to someone who listens and rough on someone who doesn't", () => {
    const careful = sweepSpots(5, 10, play(0.85));
    const careless = sweepSpots(5, 10, play(0));
    expect(careful.cleared).toBeGreaterThanOrEqual(0.7);
    expect(careful.unhurt).toBeGreaterThanOrEqual(0.5);
    expect(careless.unhurt).toBeLessThanOrEqual(0.2);
  }, 60_000);
});

describe("the code in Upside Down", () => {
  it("has a card waiting for everyone who turns only one half, neither, or puts them in the wrong order", () => {
    for (let i = 0; i < 200; i++) {
      const codes = pickCodes(makeRng(`codes-${i}`));
      const all = codes.map(codeOf);
      expect(new Set(all).size).toBe(5);
      for (const { parts: [a, b] } of codes) {
        expect(turned(turned(a))).toBe(a);
        const halfway = [turned(a) + b, a + turned(b)];
        expect(halfway).not.toContain(a + b);
        // From the ceiling, a whole card is upside down. It must never look like another one.
        expect(all).not.toContain(turned(a + b));
        expect(halfway.filter((code) => all.includes(code)).length).toBeGreaterThan(0);
      }
    }
  });
});
