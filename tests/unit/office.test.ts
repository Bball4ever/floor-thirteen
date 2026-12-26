import { expect, it } from "vitest";
import { SILENT } from "../../src/audio/sound";
import { makeRng } from "../../src/core/rng";
import office from "../../src/floors/perfectly-normal-office.floor";
import type { FloorInstance } from "../../src/floors/types";
import { makeGame, turnTo } from "./harness";

it("Perfectly Normal Office never does anything to anyone, however they behave", () => {
  let noises = 0;
  const heard = () => void noises++;
  let shadows = 0;
  let dimmest = 1;
  for (const seed of ["a", "b", "c", "d"]) {
    const h = makeGame([office], { seed, sound: { ...SILENT, phone: heard, knock: heard, creak: heard, warning: heard } });
    const rng = makeRng(seed);
    h.open();
    for (let i = 0; i < 70; i++) {
      h.player.look(rng() * 3 - 1.5, 0);
      h.run(1, { forward: 1, sprint: rng() < 0.5, jump: rng() < 0.5 });
      if (h.hud().shadowLeft + h.hud().shadowRight > 0) shadows++;
      dimmest = Math.min(dimmest, h.game.light);
    }
    expect(h.pops).toEqual([]);
    expect(h.game.timer.left).toBeCloseTo(5, 0);
    h.game.jumpTo(office.id);
    expect(h.game.light).toBe(1);
  }
  // It does try to worry you, though. Never with darkness.
  expect(noises).toBeGreaterThan(10);
  expect(shadows).toBeGreaterThan(0);
  expect(dimmest).toBeGreaterThan(0.4);
});

it("chairs only turn while nobody is looking at them", () => {
  type Instance = FloorInstance & { chairs: { mesh: { position: { x: number; z: number }; rotation: { y: number } } }[] };
  let turned = 0;
  for (const seed of ["a", "b", "c", "d", "e", "f"]) {
    const h = makeGame([office], { seed });
    h.open();
    const { chairs } = h.game.instance as Instance;
    // Stand in front of the first desk and stare at its chair for the whole floor.
    const watched = chairs[0]!.mesh;
    h.player.place(watched.position.x, 0, watched.position.z - 2.2, 0);
    turnTo(h.player, watched.position.x, 0.6, watched.position.z);
    h.run(70);
    expect(watched.rotation.y).toBe(0);
    turned += chairs.filter(({ mesh }) => mesh.rotation.y !== 0).length;
  }
  expect(turned).toBeGreaterThan(3);
});
