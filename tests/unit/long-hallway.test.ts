import { describe, expect, it } from "vitest";
import { CONFIG } from "../../src/config";
import longHallway from "../../src/floors/long-hallway.floor";
import { makeGame, turnTo } from "./harness";

const C = CONFIG.hallway;

function start() {
  const h = makeGame([longHallway]);
  h.open();
  return h;
}

describe("The Long Hallway", () => {
  it("never ends for someone walking forward or sideways, however fast", () => {
    for (const [yaw, intent] of [[0, { forward: 1 }], [0, { forward: 1, sprint: true, jump: true }], [Math.PI / 2, { strafe: -1 }], [-Math.PI / 2, { strafe: 1 }], [0.8, { forward: 1 }]] as const) {
      const h = start();
      h.player.yaw = yaw;
      h.game.timer.frozen = true;
      h.run(40, intent);
      expect(h.player.pos.z).toBeLessThan(C.from + 0.5);
      expect(h.pops).toEqual([]);
    }
  });

  it("can be cleared by walking backward both ways, from every keycard spot, in under 30 seconds", () => {
    for (let spot = 0; spot < 4; spot++) {
      const h = start();
      const { game, player } = h;
      game.cardSpot = game.instance.cardSpots[spot]!;
      const walk = (x: number, z: number, backward: boolean): void => {
        for (let i = 0; i < 60 * 20 && Math.hypot(player.pos.x - x, player.pos.z - z) > 0.2 && game.phase === "floor"; i++) {
          player.yaw = Math.atan2(x - player.pos.x, z - player.pos.z) + (backward ? Math.PI : 0);
          h.run(1 / 60, { forward: backward ? -1 : 1 });
        }
      };
      walk(0, 27, true);
      expect(player.pos.z).toBeGreaterThan(26);
      walk(0, 34.5, false);
      walk(game.cardSpot.x * 0.6, game.cardSpot.z - 0.9, false);
      turnTo(player, game.cardSpot.x, game.cardSpot.y, game.cardSpot.z);
      h.run(1 / 60, {}, true);
      expect(game.hasCard, `spot ${spot}`).toBe(true);
      walk(0, 31, false);
      walk(0, 27, false);
      // The way home has the same trick.
      player.yaw = Math.PI;
      h.run(6, { forward: 1 });
      expect(player.pos.z).toBeGreaterThan(C.to - 1);
      walk(0, 5, true);
      walk(0, -1.5, false);
      expect(game.phase).toBe("closing");
      // 6 of those seconds were wasted on purpose.
      expect(CONFIG.run.tiers[0]!.seconds - game.timer.left).toBeLessThan(36);
    }
  });

  it("slides the walls past, without a gap, and never moves anything solid", () => {
    const h = start();
    h.player.place(0, 0, 10, 0);
    h.run(0.1);
    const doors = () => h.scene.meshes.filter((mesh) => mesh.name === "hall-door").map((mesh) => mesh.position.z).sort((a, b) => a - b);
    const before = doors();
    h.run(0.5, { forward: 1 });
    const after = doors();
    expect(after).not.toEqual(before);
    expect(h.player.pos.z).toBeCloseTo(10, 1);
    const steps = [...new Set(after)].map((z, i, all) => (i ? z - all[i - 1]! : 4));
    for (const step of steps) if (step > 0.01) expect(step).toBeCloseTo(4, 3);
    expect(after.every((z) => z > C.from - 0.5 && z < C.to + 0.6)).toBe(true);
  });

  it("always lets you walk out of either end", () => {
    const h = start();
    h.player.place(0, 0, C.to - 0.2, 0);
    h.run(1, { forward: 1 });
    expect(h.player.pos.z).toBeGreaterThan(C.to + 1);
    h.player.place(0, 0, C.from + 0.2, Math.PI);
    h.run(1, { forward: 1 });
    expect(h.player.pos.z).toBeLessThan(C.from - 1);
  });
});
