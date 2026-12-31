import { describe, expect, it } from "vitest";
import { CONFIG } from "../../src/config";
import type { GravityFlip } from "../../src/entities/gravity-flip";
import { flipping } from "./halls";
import { makeGame } from "./harness";

const G = CONFIG.gravityFlip;
const start = () => {
  const h = makeGame([flipping]);
  h.open();
  return { h, flip: (h.game.instance as unknown as { flip: GravityFlip }).flip };
};

describe("gravity that flips", () => {
  it("turns over every 10 seconds, with the warning 2 seconds before", () => {
    const { h } = start();
    h.player.place(0, 0, 5, 0);
    h.run(7.9);
    expect(h.hud().alert).toBe(0);
    h.run(0.2);
    expect(h.hud().alert).toBeGreaterThan(0);
    expect(h.player.gravity).toBe(1);
    h.run(1.9);
    expect(h.player.gravity).toBe(-1);
    h.run(1);
    expect(h.player.pos.y).toBeCloseTo(4.2, 1);
    expect(h.hud().alert).toBe(0);
    h.run(9);
    expect(h.player.gravity).toBe(1);
  });

  it("is always normal at the doorway, so the elevator can be reached from the ceiling", () => {
    const { h } = start();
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

  it("opens the way along the ceiling, and only there", () => {
    const { h, flip } = start();
    h.player.place(-2, 0, 11, 0);
    h.run(2, { forward: 1, sprint: true, jump: true });
    expect(h.player.pos.z).toBeLessThan(14);
    h.player.place(-2, 0, 11, 0);
    flip.left = 0.01;
    h.run(1);
    h.run(1.5, { forward: 1, sprint: true });
    expect(h.player.pos.z).toBeGreaterThan(15);
  });
});
