import { describe, expect, it } from "vitest";
import { CONFIG } from "../../src/config";
import { sightBlocked, World, type Box } from "../../src/core/physics";
import { IDLE, Player, type Intent } from "../../src/core/player";

const box = (minX: number, maxX: number, minY: number, maxY: number, minZ: number, maxZ: number): Box => ({
  minX, maxX, minY, maxY, minZ, maxZ,
});

function setup(...solids: Box[]) {
  const world = new World();
  world.solids.add(box(-50, 50, -1, 0, -50, 50));
  for (const solid of solids) world.solids.add(solid);
  const player = new Player();
  const run = (seconds: number, intent: Partial<Intent>, fps = 60) => {
    for (let i = 0; i < Math.round(seconds * fps); i++) player.step(1 / fps, { ...IDLE, ...intent }, world);
  };
  run(0.1, {});
  return { world, player, run };
}

describe("player", () => {
  it("walks and sprints at the configured speeds", () => {
    const { player, run } = setup();
    run(1, { forward: 1 });
    const start = player.pos.z;
    run(1, { forward: 1 });
    expect(player.pos.z - start).toBeCloseTo(CONFIG.player.walkSpeed, 1);
    run(1, { forward: 1, sprint: true });
    const sprintStart = player.pos.z;
    run(1, { forward: 1, sprint: true });
    expect(player.pos.z - sprintStart).toBeCloseTo(CONFIG.player.sprintSpeed, 1);
  });

  it("is no faster on the diagonal", () => {
    const { player, run } = setup();
    run(1, { forward: 1, strafe: 1 });
    const { x, z } = { ...player.pos };
    run(1, { forward: 1, strafe: 1 });
    expect(Math.hypot(player.pos.x - x, player.pos.z - z)).toBeCloseTo(CONFIG.player.walkSpeed, 1);
  });

  it("stops at a wall, slides along it, and never tunnels at a low frame rate", () => {
    const { player, run } = setup(box(-20, 20, 0, 3, 3, 3.1));
    run(3, { forward: 1, strafe: 1, sprint: true }, 5);
    expect(player.pos.z).toBeLessThanOrEqual(3 - CONFIG.player.halfWidth + 1e-3);
    expect(player.pos.z).toBeGreaterThan(2.6);
    expect(player.pos.x).toBeGreaterThan(5);
  });

  it("jumps to the configured height and lands", () => {
    const { player, run, world } = setup();
    player.step(1 / 60, { ...IDLE, jump: true }, world);
    let top = 0;
    for (let i = 0; i < 90; i++) {
      run(1 / 60, {});
      top = Math.max(top, player.pos.y);
    }
    expect(top).toBeCloseTo(CONFIG.player.jumpHeight, 1);
    expect(player.pos.y).toBeCloseTo(0, 3);
    expect(player.grounded).toBe(true);
  });

  it("runs out of sprint, then gets it back", () => {
    const { player, run } = setup();
    run(CONFIG.player.sprintSeconds + 0.1, { forward: 1, sprint: true });
    // Dry: holding sprint no longer drains, and 0.6 s later the bar starts to refill.
    expect(player.stamina).toBeLessThan(0.01);
    run(CONFIG.player.sprintRefillDelay + CONFIG.player.sprintRefillSeconds + 0.2, {});
    expect(player.stamina).toBe(1);
    run(0.5, { forward: 1, sprint: true });
    const start = player.pos.z;
    run(1, { forward: 1, sprint: true });
    expect(player.pos.z - start).toBeCloseTo(CONFIG.player.sprintSpeed, 1);
  });

  it("covers nearly the same ground at 20 and 60 frames a second", () => {
    const slow = setup();
    const fast = setup();
    slow.run(2, { forward: 1 }, 20);
    fast.run(2, { forward: 1 }, 60);
    expect(Math.abs(slow.player.pos.z - fast.player.pos.z)).toBeLessThan(0.1);
  });

  it("can't sprint backward, but can sprint sideways", () => {
    for (const [intent, speed] of [
      [{ forward: -1 }, CONFIG.player.walkSpeed],
      [{ strafe: 1 }, CONFIG.player.sprintSpeed],
    ] as const) {
      const { player, run } = setup();
      run(1, { ...intent, sprint: true });
      const { x, z } = { ...player.pos };
      run(1, { ...intent, sprint: true });
      expect(Math.hypot(player.pos.x - x, player.pos.z - z)).toBeCloseTo(speed, 1);
    }
  });

  it("lands on the ceiling when gravity flips, jumps down from it, and comes back", () => {
    const { player, run, world } = setup(box(-50, 50, 4.2, 5, -50, 50));
    player.setGravity(-1);
    // Turning over happens in place: the body still fills 0 to 1.75.
    expect(player.box().minY).toBeCloseTo(0, 2);
    run(1.5, {});
    expect(player.pos.y).toBeCloseTo(4.2, 2);
    expect(player.grounded).toBe(true);
    expect(player.eye().y).toBeCloseTo(4.2 - CONFIG.player.eyeHeight, 2);
    expect(player.tilt).toBe(1);
    let lowest = 9;
    player.step(1 / 60, { ...IDLE, jump: true }, world);
    for (let i = 0; i < 60; i++) {
      run(1 / 60, {});
      lowest = Math.min(lowest, player.pos.y);
    }
    expect(4.2 - lowest).toBeCloseTo(CONFIG.player.jumpHeight, 1);
    player.setGravity(1);
    run(1.5, {});
    expect(player.pos.y).toBeCloseTo(0, 2);
    expect(player.tilt).toBe(0);
  });

  it("mirrors turning and stepping while upside down, so they feel the same", () => {
    const { player, run } = setup(box(-50, 50, 4.2, 5, -50, 50));
    player.setGravity(-1);
    run(1, {});
    run(1, { strafe: 1 });
    expect(player.pos.x).toBeLessThan(-2);
    player.look(0.5, 0.2);
    expect(player.yaw).toBeCloseTo(-0.5);
    expect(player.pitch).toBeCloseTo(-0.2);
  });

  it("can't be trapped by a box that lands on it", () => {
    const { player, run, world } = setup();
    world.movers.add(box(-0.5, 0.5, 0, 2, -0.5, 0.5));
    run(1, { forward: 1 });
    expect(player.pos.z).toBeGreaterThan(2);
  });
});

describe("sight", () => {
  it("is blocked by tall things and passes over low ones", () => {
    const world = new World();
    const eye = { x: 0, y: 1.6, z: 0 };
    const target = { x: 0, y: 1.6, z: 5 };
    expect(sightBlocked(eye, target, world)).toBe(false);
    world.solids.add(box(-1, 1, 0, 1.2, 2, 3));
    expect(sightBlocked(eye, target, world)).toBe(false);
    world.solids.add(box(-1, 1, 0, 2.2, 2, 3));
    expect(sightBlocked(eye, target, world)).toBe(true);
  });
});
