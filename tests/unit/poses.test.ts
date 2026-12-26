import { VertexBuffer } from "@babylonjs/core/Buffers/buffer";
import { describe, expect, it } from "vitest";
import { CONFIG } from "../../src/config";
import { Scope } from "../../src/core/scope";
import { canSee } from "../../src/core/view";
import { Mannequins } from "../../src/entities/mannequins";
import { buildPose, POSES } from "../../src/entities/poses";
import store from "../../src/floors/department-store.floor";
import type { FloorDef } from "../../src/floors/types";
import { makeGame } from "./harness";

describe("mannequin poses", () => {
  it("never reach outside the space the game checks when it decides if you can see one", () => {
    const { scene, world } = makeGame([store]);
    const scope = new Scope(scene, world);
    // The corner of the square base they have always stood on.
    const reach = Math.hypot(0.25, 0.25) + 1e-3;
    for (const pose of POSES) {
      const at = buildPose(scope, pose).getVerticesData(VertexBuffer.PositionKind)!;
      for (let i = 0; i < at.length; i += 3) {
        expect(Math.hypot(at[i]!, at[i + 2]!), pose.name).toBeLessThanOrEqual(reach);
        expect(at[i + 1]!, pose.name).toBeLessThanOrEqual(CONFIG.mannequins.height);
        expect(at[i + 1]!, pose.name).toBeGreaterThanOrEqual(-1e-6);
      }
    }
  });

  function hall(count: number) {
    let crowd!: Mannequins;
    const floor: FloorDef = {
      ...store,
      id: "hall",
      build(ctx) {
        const bounds = { minX: -10, maxX: 10, maxZ: 30 };
        ctx.scope.solid({ minX: -10, maxX: 10, minY: -1, maxY: 0, minZ: 0, maxZ: 30 });
        crowd = new Mannequins(ctx, bounds, Array.from({ length: count }, (_, i) => ({ x: i * 2 - count + 1, z: 25 })));
        return { bounds, height: 3.4, cardSpots: [{ x: 9, y: 1.3, z: 29 }], update: (dt) => crowd.update(dt), onHit: () => crowd.sendHome() };
      },
    };
    const h = makeGame([floor]);
    h.open();
    return { ...h, crowd };
  }

  it("change only while nobody is looking, with one body showing at a time", () => {
    const h = hall(6);
    const { all } = h.crowd;
    expect(new Set(all.map((one) => one.pose)).size).toBe(6);
    h.player.place(0, 0, 8, 0);
    let before = all.map((one) => one.pose);
    let changes = 0;
    for (let i = 0; i < 60 * 25; i++) {
      // Look at them, then away, over and over.
      h.player.yaw = i % 240 < 60 ? 0 : Math.PI;
      const hits = h.pops.length;
      h.run(1 / 60);
      // A hit sends them all home at once, while the screen is dark.
      if (h.pops.length > hits) before = all.map((one) => one.pose);
      all.forEach((one, n) => {
        expect(one.poses.filter((mesh) => mesh.isEnabled())).toEqual([one.mesh]);
        if (one.pose === before[n]) return;
        changes++;
        expect(canSee(h.player, one.box, 16 / 9, h.world)).toBe(false);
      });
      before = all.map((one) => one.pose);
    }
    expect(changes).toBeGreaterThan(6);
  });

  it("reach out once they are right behind you", () => {
    const h = hall(1);
    const [one] = h.crowd.all;
    h.player.place(0, 0, 14, Math.PI);
    let closest = Infinity;
    for (let i = 0; i < 60 * 20 && !h.pops.length; i++) {
      h.run(1 / 60);
      if (h.pops.length) break;
      closest = Math.hypot(one!.x - h.player.pos.x, one!.z - h.player.pos.z);
      if (closest < CONFIG.mannequins.reachWithin - 0.1) expect(POSES[one!.pose]!.name).toBe("reaching");
      if (closest > CONFIG.mannequins.reachWithin + 0.1) expect(POSES[one!.pose]!.name).not.toBe("reaching");
    }
    expect(closest).toBeLessThan(CONFIG.mannequins.reachWithin);
    // Once it has caught you and gone home, its arms are down.
    expect(h.pops).toEqual(["-10"]);
    expect(POSES[one!.pose]!.name).not.toBe("reaching");
  });
});
