import { describe, expect, it } from "vitest";
import { CONFIG } from "../../src/config";
import { FLOORS } from "../../src/floors";
import { LOBBY, NIGHT_LOBBY } from "../../src/floors/lobby";
import type { Lessons } from "../../src/floors/lobby-lessons";
import { IDLE } from "../../src/core/player";
import { makeGame, turnTo } from "./harness";

const press = (h: ReturnType<typeof makeGame>, keys: { master?: boolean; skip?: boolean }): void => h.game.tick(1 / 60, { intent: IDLE, interact: false, ...keys });

describe("the Master key", () => {
  const floors = FLOORS.filter(({ final, debugOnly }) => !final && !debugOnly);

  it.each(floors.map((floor) => [floor.name, floor] as const))("solves one part at a time on %s, right where anyone stands", (_, floor) => {
    const h = makeGame([floor], { seed: "key" });
    h.open();
    h.game.timer.frozen = true;
    const { trail } = h.game.instance;
    const { size, gravity, pos } = h.player;
    const before = { ...pos };
    for (let at = 0; at < trail!.links.length - 1; at++) {
      h.game.masterKey = 3;
      expect(h.game.canUnlock).toBe(true);
      press(h, { master: true });
      expect(trail!.at).toBe(at + 1);
      expect(h.game.masterKey).toBe(2);
      expect(h.hud().line.split(" ").length).toBeLessThan(15);
    }
    // It costs nothing, changes nobody, and is never wasted on the walk home.
    expect(h.pops).toEqual([]);
    // Budget Cuts goes on shrinking people by itself.
    expect(h.player.size).toBeCloseTo(size, 1);
    expect(h.player.gravity).toBe(gravity);
    expect(Math.hypot(h.player.pos.x - before.x, h.player.pos.z - before.z)).toBeLessThan(0.1);
    press(h, { master: true });
    expect(h.game.masterKey).toBe(2);
    expect(h.game.hasCard).toBe(false);
  });

  it("does nothing without one, or on the last floor", () => {
    const h = makeGame(FLOORS.filter(({ final }) => final));
    h.open();
    press(h, { master: true });
    expect(h.hud().line).toBe("");
    h.game.masterKey = 3;
    press(h, { master: true });
    expect(h.game.masterKey).toBe(3);
    expect(h.game.canUnlock).toBe(false);
  });

  it("is kept with the run, and starts over with the next one", () => {
    const h = makeGame(FLOORS, { seed: "kept" });
    h.game.cleared = 9;
    h.game.masterKey = 2;
    const { saved } = h.game;
    h.game.startRun("other");
    expect(h.game.masterKey).toBe(0);
    h.game.resume(saved);
    expect(h.game.masterKey).toBe(2);
  });
});

describe("the lights in the elevator", () => {
  const ride = (cleared: number, seed = "lift") => {
    const h = makeGame(FLOORS, { seed });
    h.game.cleared = cleared;
    (h.game as unknown as { board(): void }).board();
    return h;
  };

  it("are there on every third ride, and pay for the floor ahead", () => {
    for (let cleared = 0; cleared < 12; cleared++) {
      const h = ride(cleared);
      expect(!!h.game.lift, `ride ${cleared}`).toBe((CONFIG.lift.rides as readonly number[]).includes(cleared));
      if (!h.game.lift) continue;
      const { left } = h.game.timer;
      h.player.place(0.3, 0, -1.6, 0);
      for (let i = 0; h.game.lift.step; i++) {
        expect(i).toBeLessThan(10);
        const { spot } = h.game.lift.step;
        turnTo(h.player, spot.x, spot.y, spot.z);
        expect(h.game.canUse(h.game.lift.step)).toBe(true);
        h.run(1 / 60, {}, true);
      }
      expect(h.game.timer.left).toBe(left + CONFIG.lift.seconds);
      expect(h.pops).toEqual([`+${CONFIG.lift.seconds}`]);
      // Once is all it pays.
      expect(h.game.lift.usables).toEqual([]);
    }
  });

  it("wait for anyone who is busy, but not for long, and leave nothing behind", () => {
    const h = ride(1);
    const [first] = h.game.lift!.usables;
    h.run(CONFIG.elevator.rideSeconds - 0.2);
    first!.use();
    h.run(0.5);
    expect(h.game.phase).toBe("ride");
    h.run(CONFIG.elevator.patience);
    expect(h.game.phase).not.toBe("ride");
    const counts: number[] = [];
    for (let i = 0; i < 3; i++) {
      h.game.cleared = 1;
      (h.game as unknown as { board(): void }).board();
      counts.push(h.census().meshes + h.census().materials + h.census().solids);
    }
    expect(new Set(counts).size).toBe(1);
  });
});

describe("the lessons in the lobby", () => {
  const arrive = (lobby = LOBBY) => {
    const h = makeGame(FLOORS, { seed: "lesson", lobby });
    h.game.startRun("lesson", true);
    h.run(1 / 60);
    return { h, lessons: (h.game.instance as unknown as { lessons: Lessons | null }).lessons! };
  };

  it("go on as each thing is done, in short lines, up in the corner with everything else", () => {
    const { h, lessons } = arrive();
    const seen: string[] = [];
    const next = (): void => {
      const { title, lines } = h.hud().notebook!;
      for (const line of lines) expect(line.split(" ").length, line).toBeLessThan(15);
      expect(seen).not.toContain(title);
      seen.push(title!);
    };
    const { least, read } = CONFIG.lobby.lessons;
    next();
    h.run(4);
    expect(lessons.at).toBe(0);
    h.run(1.5, { forward: 1 });
    expect(lessons.at).toBe(1);
    next();
    h.run(1, { forward: 1, sprint: true });
    h.run(least);
    expect(lessons.at).toBe(2);
    next();
    h.run(1 / 60, { jump: true });
    h.run(least + 1);
    expect(lessons.at).toBe(3);
    next();
    h.player.place(0, 0, 6, 0);
    h.game.instance.usables!.find(({ label }) => label === "Read the guest book")!.use();
    h.run(least);
    expect(lessons.at).toBe(4);
    next();
    h.run(read + 0.1);
    expect(lessons.at).toBe(5);
  });

  it("never hold anyone up, and are over for anyone who has left before", () => {
    const { h, lessons } = arrive();
    h.game.takeCard();
    h.run(0.1);
    expect(lessons.notebook).toBe(null);
    expect(h.hud().notebook).toBe(null);
    expect(arrive(NIGHT_LOBBY).lessons).toBe(null);
  });
});
