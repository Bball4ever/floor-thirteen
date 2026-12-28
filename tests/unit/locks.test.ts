import { describe, expect, it } from "vitest";
import { CONFIG } from "../../src/config";
import budgetCuts, { finePrint } from "../../src/floors/budget-cuts.floor";
import copycat, { BUTTONS } from "../../src/floors/copycat.floor";
import motionLights from "../../src/floors/motion-lights.floor";
import quietPlease, { STORIES } from "../../src/floors/quiet-please.floor";
import type { Stalker } from "../../src/entities/stalker";
import type { FloorDef, FloorInstance, Usable } from "../../src/floors/types";
import { makeRng } from "../../src/core/rng";
import { makeGame, turnTo } from "./harness";

function start<T>(floor: FloorDef, seed = "test") {
  const h = makeGame([floor], { seed });
  h.open();
  h.game.timer.frozen = true;
  return { h, floor: h.game.instance as FloorInstance & T };
}
type Game = ReturnType<typeof start>["h"];
const face = (h: Game, { x, y, z }: { x: number; y: number; z: number }): void => {
  h.player.place(x, 0, z - 1.1, 0);
  h.run(0.05);
  turnTo(h.player, x, y, z);
};

describe("the books in Quiet Please", () => {
  type Library = { story: string[]; titles: string[]; pulled: string[]; lock: { open: boolean }; noise: number; usables: Usable[] };
  const pull = (h: Game, floor: Library, title: string): void => {
    const usable = floor.usables.find((_, i) => floor.titles.filter((one) => !floor.pulled.includes(one))[i] === title)!;
    face(h, usable.spot);
    h.run(1 / 60);
    expect(h.hud()).toMatchObject({ prompt: "Pull the book", promptKey: "interact" });
    h.run(1 / 60, {}, true);
  };

  it("open the case when pulled in the order of the story, and it stays open after a hit", () => {
    const orders = new Set<string>();
    for (let i = 0; i < 30; i++) {
      const { h, floor } = start<Library>(quietPlease, `story-${i}`);
      expect(STORIES.map((one) => one.join())).toContain(floor.story.join());
      face(h, h.game.cardSpot);
      h.run(1 / 60, {}, true);
      expect(h.hud()).toMatchObject({ prompt: "Locked", promptKey: "" });
      expect(h.game.hasCard).toBe(false);
      for (const title of floor.story) pull(h, floor, title);
      expect(floor.lock.open).toBe(true);
      expect(h.pops).toEqual([]);
      // Three calm pulls never bring her.
      expect(floor.noise).toBeLessThan(CONFIG.library.loud);
      orders.add(floor.titles.map((title) => floor.story.indexOf(title)).join());
      h.run(CONFIG.floor.safeStart);
      h.player.place(0, 0, 5, 0);
      h.game.hit();
      expect(floor.lock.open).toBe(true);
      face(h, h.game.cardSpot);
      h.run(1 / 60, {}, true);
      expect(h.game.hasCard).toBe(true);
    }
    expect(orders.size).toBe(6);
  });

  it("say nothing until all three are out, then charge once and go back", () => {
    const { h, floor } = start<Library>(quietPlease);
    const wrong = [...floor.story].reverse();
    pull(h, floor, wrong[0]!);
    pull(h, floor, wrong[1]!);
    expect(h.pops).toEqual([]);
    pull(h, floor, wrong[2]!);
    h.run(0.05);
    expect(h.pops).toEqual(["-5"]);
    expect(floor.pulled).toEqual([]);
    expect(floor.lock.open).toBe(false);
    expect(floor.noise).toBeGreaterThan(CONFIG.library.wrongStory);
    for (const title of floor.story) pull(h, floor, title);
    expect(floor.lock.open).toBe(true);
  });

  it("stand in the Librarian's way, too", () => {
    const { h, floor } = start<Library & { librarian: Stalker }>(quietPlease);
    const stands = h.scene.meshes.filter((mesh) => mesh.name === "lectern").map((mesh) => mesh.position);
    expect(stands.length).toBe(3);
    for (const stand of stands) {
      floor.librarian.place(stand.x, stand.z + 1.5);
      // On the other side, so the straight way is through it.
      h.player.place(stand.x, 0, stand.z - 1.5, 0);
      for (let i = 0; i < 120; i++) {
        floor.librarian.chase(1 / 60);
        const inside = Math.abs(floor.librarian.x - stand.x) < 0.35 && Math.abs(floor.librarian.z - stand.z) < 0.3;
        expect(inside, `${stand.x}`).toBe(false);
      }
    }
  });

  it("go back after a hit if the story wasn't finished", () => {
    const { h, floor } = start<Library>(quietPlease);
    pull(h, floor, floor.story[0]!);
    h.run(CONFIG.floor.safeStart);
    h.game.hit();
    expect(floor.pulled).toEqual([]);
  });
});

describe("the buttons in Copycat", () => {
  type Office = { lock: { open: boolean }; copy: { at: object | null } };
  const [a, b] = BUTTONS;
  const walk = (h: Game, x: number, z: number, sprint = false): void => {
    for (let i = 0; i < 600 && Math.hypot(h.player.pos.x - x, h.player.pos.z - z) > 0.15; i++) {
      h.player.yaw = Math.atan2(x - h.player.pos.x, z - h.player.pos.z);
      h.run(1 / 60, { forward: 1, sprint });
    }
  };

  it.each([[a, b], [b, a]])("open the case with one person and their copy, whichever comes first", (first, second) => {
    const { h, floor } = start<Office>(copycat);
    h.player.place(first.x, 0, 8, 0);
    walk(h, first.x, first.z);
    walk(h, second.x, second.z);
    expect(floor.lock.open).toBe(false);
    expect(h.game.instance.clue).toBeTruthy();
    h.run(CONFIG.copycat.delay - 1);
    expect(floor.lock.open).toBe(true);
    // Nobody had to be touched, and there is still time to step away.
    expect(h.pops).toEqual([]);
    expect(h.game.instance.clue).toBeUndefined();
    walk(h, second.x, second.z - 2.5);
    h.run(2);
    expect(h.pops).toEqual([]);
  });

  it("never open for one person alone, however fast", () => {
    const { h, floor } = start<Office>(copycat);
    // Without a copy to help.
    const { update } = h.game.instance;
    h.game.instance.update = (dt) => {
      update(dt);
      (floor as unknown as { copy: { reset(): void } }).copy.reset();
    };
    h.player.place(a.x, 0, a.z, 0);
    for (let i = 0; i < 6; i++) walk(h, (i % 2 ? a : b).x, a.z, true);
    expect(floor.lock.open).toBe(false);
  });
});

describe("the paint in Motion Lights", () => {
  type Dark = { dark: boolean; paint: { isEnabled(): boolean }[][] };
  it("shows only while the lights are off", () => {
    const { h, floor } = start<Dark>(motionLights);
    const shown = () => floor.paint.flat().filter((copy) => copy.isEnabled()).length;
    expect(shown()).toBe(0);
    h.player.place(0, 0, 7.4, 0);
    h.run(1.2);
    expect(floor.dark).toBe(true);
    expect(shown()).toBe(floor.paint.length);
    h.player.place(0, 0, 4, 0);
    h.run(0.6, { strafe: 1 });
    expect(floor.dark).toBe(false);
    expect(shown()).toBe(0);
  });
});

describe("the fine print in Budget Cuts", () => {
  it("comes out right for every number, in good English", () => {
    const rng = makeRng("sums");
    for (let n = 2; n <= 9; n++) for (let i = 0; i < 40; i++) {
      const text = finePrint(n, rng);
      const [x, y, z] = text.match(/\d+/g)!.map(Number) as [number, number, number];
      expect(text.includes("cut in half") ? x / 2 + y : text.includes("chairs") ? x - y - z : x * y - z, text).toBe(n);
      for (const count of [x, y, z]) if (count !== undefined) expect(count).toBeGreaterThan(0);
    }
  });

  it("can't be seen at full size, and is clear to someone small", () => {
    const { h } = start(budgetCuts);
    const riding = makeGame([budgetCuts]);
    expect(riding.scene.meshes.filter((mesh) => mesh.name.startsWith("print-")).some((mesh) => mesh.isEnabled())).toBe(false);
    const panels = () => h.scene.meshes.filter((mesh) => mesh.name.startsWith("print-"));
    h.run(1 / 60);
    expect(panels().length).toBe(4);
    expect(panels().every((mesh) => !mesh.isEnabled())).toBe(true);
    h.run(CONFIG.budget.shrinkSeconds * 0.7);
    expect(h.player.size).toBeLessThan(CONFIG.budget.print.clear);
    expect(panels().every((mesh) => mesh.isEnabled() && mesh.material!.alpha === 1)).toBe(true);
  });
});
