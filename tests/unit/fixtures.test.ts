import { describe, expect, it } from "vitest";
import { Motions } from "../../src/core/motions";
import { Scope } from "../../src/core/scope";
import { hang, onFar, type Kind } from "../../src/floors/fixtures";
import { WALL_RIDDLES } from "../../src/puzzles/wall-riddles";
import { makeGame } from "./harness";
import budgetCuts from "../../src/floors/budget-cuts.floor";

describe("things on walls", () => {
  it.each(Object.keys(WALL_RIDDLES) as Kind[])("a %s hides its note until it is opened, and never covers it after", (kind) => {
    const { scene, world } = makeGame([budgetCuts]);
    const scope = new Scope(scene, world);
    const motions = new Motions();
    const before = new Set(scene.meshes);
    const thing = hang(scope, motions, kind, onFar(0, 5));
    scope.finishDetails();
    const mine = () => scene.meshes.filter((mesh) => !before.has(mesh));
    expect(mine().some(({ name }) => name === "note")).toBe(false);
    thing.open("Hello");
    motions.update(9);
    const note = mine().find(({ name }) => name === "note")!;
    note.computeWorldMatrix(true);
    const paper = note.getBoundingInfo().boundingBox;
    for (const mesh of mine()) {
      if (mesh === note) continue;
      // Corner by corner, because several still parts share one mesh.
      const at = mesh.computeWorldMatrix(true).asArray();
      const p = mesh.getVerticesData("position")!;
      const points = Array.from({ length: p.length / 3 }, (_, i) => [0, 1, 2].map((axis) => p[i * 3]! * at[axis]! + p[i * 3 + 1]! * at[4 + axis]! + p[i * 3 + 2]! * at[8 + axis]! + at[12 + axis]!));
      for (let i = 0; i < points.length; i += 4) {
        const face = points.slice(i, i + 4);
        const [xs, ys, zs] = [0, 1, 2].map((axis) => face.map((point) => point[axis]!)) as [number[], number[], number[]];
        const over = Math.min(...xs) < paper.maximumWorld.x - 0.02 && Math.max(...xs) > paper.minimumWorld.x + 0.02 && Math.min(...ys) < paper.maximumWorld.y - 0.02 && Math.max(...ys) > paper.minimumWorld.y + 0.02;
        // Someone looking toward +z sees whatever has the smaller z.
        if (over) expect(Math.min(...zs), kind).toBeGreaterThan(paper.minimumWorld.z);
      }
    }
    scope.dispose();
    expect(mine()).toEqual([]);
  });

  it("tells big people why they can't look under a desk, from both sides", () => {
    const h = makeGame([budgetCuts]);
    h.open();
    h.game.instance.trail!.solve(1);
    h.player.size = 1;
    const low = h.game.instance.usables!;
    expect(new Set(low.map(({ label }) => label))).toEqual(new Set(["Too low to look under"]));
    let prompts = 0;
    for (const { spot } of low) {
      const side = Math.sign(spot.z - Math.round(spot.z * 2) / 2) || 1;
      for (const dz of [-1.1, 1.1]) {
        h.player.size = 1;
        h.player.place(spot.x, 0, spot.z + dz * side, 0);
        const eye = h.player.eye();
        h.player.yaw = Math.atan2(spot.x - eye.x, spot.z - eye.z);
        h.player.pitch = Math.atan2(eye.y - spot.y, Math.abs(spot.z - eye.z));
        h.run(1 / 60);
        prompts += Number(h.hud().prompt === "Too low to look under");
      }
    }
    expect(prompts).toBeGreaterThanOrEqual(low.length);
  });
});
