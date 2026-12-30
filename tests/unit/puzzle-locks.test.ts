import { describe, expect, it } from "vitest";
import { Motions } from "../../src/core/motions";
import { FLOORS } from "../../src/floors";
import { onLeft } from "../../src/floors/fixtures";
import type { FloorContext } from "../../src/floors/types";
import { Dials, Order, Switches, type Lock } from "../../src/puzzles/locks";
import { PickOne, Trail } from "../../src/puzzles/trail";
import { makeGame } from "./harness";

/** A room to hang things in, and a count of what mistakes and answers happened. */
function room() {
  const h = makeGame([FLOORS.find(({ id }) => id === "lost-and-found")!]);
  const count = { mistakes: 0, solved: 0 };
  const ctx = { ...(h.game as unknown as { context(): FloorContext }).context?.(), scope: (h.game as unknown as { scope: FloorContext["scope"] }).scope, sound: new Proxy({}, { get: () => () => {} }), mistake: () => count.mistakes++, say: () => {} } as unknown as FloorContext;
  return { ctx, count, options: { at: onLeft(-8, 5), wrong: "No.", onSolved: () => count.solved++ } };
}
const finish = (lock: Lock): number => {
  let presses = 0;
  for (; lock.step && presses < 60; presses++) lock.step.use();
  return presses;
};

describe("locks on walls", () => {
  it("dials start blank, say nothing until all are set, and charge once for a wrong number", () => {
    const { ctx, count, options } = room();
    const dials = new Dials(ctx, [0, 7], { ...options, button: "Try" });
    const [first, second, button] = dials.usables;
    button!.use();
    first!.use();
    button!.use();
    expect(count).toEqual({ mistakes: 0, solved: 0 });
    second!.use();
    button!.use();
    expect(count).toEqual({ mistakes: 1, solved: 0 });
    finish(dials);
    expect(dials.values).toEqual([0, 7]);
    expect(count).toEqual({ mistakes: 1, solved: 1 });
    button!.use();
    expect(count.solved).toBe(1);
    expect(dials.usables).toEqual([]);
  });

  it("switches are only judged by the lever", () => {
    const { ctx, count, options } = room();
    const switches = new Switches(ctx, new Motions(), [true, false, true], { ...options, lever: "Pull" });
    const lever = switches.usables.at(-1)!;
    switches.usables[1]!.use();
    lever.use();
    expect(count).toEqual({ mistakes: 1, solved: 0 });
    // What was set stays set.
    expect(switches.up).toEqual([false, true, false]);
    expect(finish(switches)).toBe(4);
    expect(count).toEqual({ mistakes: 1, solved: 1 });
  });

  it("an order is only judged once everything is pressed, so the first wrong one gives nothing away", () => {
    const { ctx, count } = room();
    const order = new Order(ctx, [2, 0, 1], { places: [1, 2, 3].map((z) => onLeft(-8, z)), label: String, wrong: "No.", onSolved: () => count.solved++ });
    order.usables[0]!.use();
    order.usables[0]!.use();
    expect(count.mistakes).toBe(0);
    order.usables[0]!.use();
    expect(count).toEqual({ mistakes: 1, solved: 0 });
    expect(order.pressed).toEqual([]);
    order.usables[1]!.use();
    finish(order);
    expect(count.solved).toBe(1);
  });

  it("a wrong pick costs once and is never offered again", () => {
    const { ctx, count } = room();
    const pick = new PickOne(ctx, [0, 1, 2].map((x) => ({ spot: { x, y: 1, z: 1 }, label: String(x) })), 1, () => count.solved++, "No.");
    const wrong = pick.usables[0]!;
    wrong.use();
    wrong.use();
    expect(count).toEqual({ mistakes: 1, solved: 0 });
    expect(pick.usables.map(({ label }) => label)).toEqual(["1", "2"]);
    pick.step!.use();
    expect(count).toEqual({ mistakes: 1, solved: 1 });
    expect(pick.usables).toEqual([]);
    expect(pick.step).toBe(null);
  });
});

it("solving a later part first counts for everything before it", () => {
  const trail = new Trail([
    { where: "There.", clue: "a", hints: [] }, { where: "There.", clue: "b", note: "one", hints: [] }, { where: "There.", clue: "c", note: "two", hints: [] }, { where: "There.", clue: "d", note: "three", hints: [] },
  ]);
  trail.solve(1);
  expect(trail.clue).toBe("c");
  expect(trail.notebook.lines).toEqual(["one", "two"]);
  trail.solve(0);
  expect(trail.clue).toBe("c");
  trail.solve(2);
  expect(trail.done).toBe(true);
  trail.solve(3);
  expect(trail.clue).toBe("d");
});

it("a swinging picture ends up exactly where it was sent, even if it is sent somewhere else halfway", () => {
  const h = makeGame([FLOORS[0]!]);
  const mesh = h.scene.meshes[0]!;
  mesh.unfreezeWorldMatrix();
  const { x, y } = mesh.position.clone();
  const motions = new Motions();
  motions.move(mesh as never, [1, 0, 0]);
  motions.update(0.1);
  expect(mesh.position.x).toBeGreaterThan(x);
  motions.move(mesh as never, [0, 2, 0]);
  for (let i = 0; i < 90; i++) motions.update(1 / 60);
  expect(mesh.position.x).toBeCloseTo(x + 1);
  expect(mesh.position.y).toBeCloseTo(y + 2);
});
