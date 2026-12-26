import { describe, expect, it } from "vitest";
import { SILENT } from "../../src/audio/sound";
import { CONFIG } from "../../src/config";
import { FLOORS } from "../../src/floors";
import floor13 from "../../src/floors/floor-13.floor";
import { LOBBY } from "../../src/floors/lobby";
import testRoom from "../../src/floors/test-room.floor";
import { planRun } from "../../src/game/run";
import { makeGame } from "./harness";
import { play, type Instance } from "./players/floor-13";

const C = CONFIG.finale;

function start(seed = "test", sound = SILENT) {
  const h = makeGame([floor13], { seed, sound });
  h.open();
  h.game.timer.frozen = true;
  return { h, floor: h.game.instance as unknown as Instance };
}

/** The rules in the order they came up, while waiting safely in the elevator. */
function rulesOf(seed: string, count: number): string[] {
  const { h, floor } = start(seed);
  h.run(0.1);
  const seen: string[] = [];
  for (let i = 0; i < count; i++) {
    seen.push(floor.now!.line);
    h.run(C.every, {}, false, 20);
  }
  return seen;
}

describe("Floor 13's place in a run", () => {
  it("is always last, after 12 other floors, with 120 seconds and no stacked rules", () => {
    for (let i = 0; i < 50; i++) {
      const run = planRun(`last-${i}`, FLOORS);
      expect(run.length).toBe(13);
      expect(run.findIndex((stop) => stop.floor.final)).toBe(12);
      expect(run[12]).toMatchObject({ seconds: 120, rules: [] });
    }
  });

  it("sends you back to the floor before it when you lose", () => {
    const h = makeGame([testRoom, floor13].map((floor) => ({ ...floor, debugOnly: false })));
    h.open();
    h.game.takeCard();
    h.run(1.2);
    h.open();
    expect(h.game.floor.id).toBe("floor-13");
    h.game.timer.reset(0.01);
    h.run(2);
    h.game.retry();
    expect(h.game.floor.id).toBe("test-room");
  });
});

describe("Floor 13's keycards", () => {
  it("are three, one in each part of the building, and all are needed", () => {
    const { h, floor } = start();
    expect(h.game.cards.length).toBe(3);
    h.game.cards.forEach((card, i) => expect(floor.cardGroups![i]).toContain(card.spot));
    for (let found = 0; found < 3; found++) {
      expect(h.game.hasCard).toBe(false);
      h.run(0.05);
      expect(h.hud().cards).toEqual({ found, needed: 3 });
      // Standing in the elevator without all of them does nothing.
      expect(h.game.phase).toBe("floor");
      h.game.takeCard();
    }
    h.run(0.05);
    expect(h.game.phase).toBe("closing");
  });

  it("stay found after a hit", () => {
    const { h } = start();
    h.run(CONFIG.floor.safeStart + 0.1);
    h.game.takeCard();
    h.player.place(0, 0, 5, 0);
    h.game.hit();
    expect(h.game.cards.filter((card) => card.taken).length).toBe(1);
  });
});

describe("Floor 13's changing rules", () => {
  it("all four come up before any repeats, never twice in a row, and the seed decides", () => {
    const first = new Set<string>();
    for (const seed of ["a", "b", "c", "d", "e", "f"]) {
      const seen = rulesOf(seed, 9);
      expect(new Set(seen.slice(0, 4)).size).toBe(4);
      expect(new Set(seen.slice(4, 8)).size).toBe(4);
      seen.forEach((line, i) => expect(line).not.toBe(seen[i + 1]));
      first.add(seen.slice(0, 4).join());
    }
    expect(rulesOf("a", 5)).toEqual(rulesOf("a", 5));
    expect(first.size).toBeGreaterThan(2);
  });

  it("change every 20 seconds, with 3 seconds of sound, a pulsing border and the next riddle line", () => {
    expect([C.every, C.warning]).toEqual([20, 3]);
    let warnings = 0;
    const { h, floor } = start("warn", { ...SILENT, warning: () => warnings++ });
    // Gravity Flip has warnings of its own, so look at a turn without it.
    h.run(0.05);
    while (floor.now!.line.startsWith("Mind") || floor.left < 19.5) h.run(0.05);
    const now = floor.now!.line;
    const before = warnings;
    h.run(floor.left - 3.1);
    expect(warnings).toBe(before);
    expect(h.hud().alert).toBe(0);
    expect(h.hud().riddle).toContain(now);
    h.run(0.15);
    expect(warnings).toBe(before + 1);
    expect(h.hud().alert).toBeGreaterThan(0);
    const next = floor.next!.line;
    expect(h.hud().riddle).toBe(`${floor13.riddle}\n${next}`);
    h.run(3);
    expect(floor.now!.line).toBe(next);
  });

  it("leave nothing behind when they end", () => {
    const { h, floor } = start("tidy");
    const lines = new Set<string>();
    for (let i = 0; i < 20 * 90; i++) {
      h.run(0.05, {}, false, 20);
      const line = floor.now!.line;
      lines.add(line);
      expect(floor.crowd.here).toBe(line.startsWith("The staff"));
      expect(h.world.movers.size).toBe(floor.crowd.here ? C.mannequins : 0);
      expect(floor.shapes.every((shape) => shape.mesh.isEnabled())).toBe(line.startsWith("Rest"));
      if (!line.startsWith("Rest")) {
        expect(h.game.light).toBe(1);
        expect(floor.doors.every((door) => door.open)).toBe(true);
      }
      if (!line.startsWith("Mind")) expect(floor.flip.direction).toBe(1);
    }
    expect(lines.size).toBe(4);
  });

  it("bring mannequins in well away from the player", () => {
    for (let i = 0; i < 20; i++) {
      const { h, floor } = start(`near-${i}`);
      h.player.place(-7, 0, 20 + (i % 3), 0);
      h.run(CONFIG.floor.safeStart);
      floor.crowd.vanish();
      floor.crowd.appear();
      for (const one of floor.crowd.all) expect(Math.hypot(one.x - h.player.pos.x, one.z - h.player.pos.z)).toBeGreaterThanOrEqual(CONFIG.stacked.fromPlayer - 0.01);
    }
  });

  it("can't touch anyone in the elevator", () => {
    const { h } = start("safe");
    h.run(90, {}, false, 20);
    expect(h.pops).toEqual([]);
  });
});

describe("Floor 13's difficulty", () => {
  const RUNS = 20;
  const all = (style: Parameters<typeof play>[0]) => Array.from({ length: RUNS }, (_, i) => play(style)(`f-${i}`));

  it("someone who plays around each rule gets out", () => {
    const careful = all({ sprint: false, minds: true, sees: 9 });
    expect(careful.filter((r) => r.cleared).length / RUNS).toBeGreaterThanOrEqual(0.8);
    // Long enough to live through more than one rule.
    expect(careful.reduce((sum, r) => sum + r.took, 0) / RUNS).toBeGreaterThan(30);
  }, 60_000);

  it("someone who ignores the rules gets hurt", () => {
    const careless = all({ sprint: false, minds: false, sees: 9 });
    expect(careless.reduce((sum, r) => sum + r.hits, 0) / RUNS).toBeGreaterThan(0.6);
  }, 60_000);
});

describe("the ending", () => {
  function finish() {
    let dings = 0;
    const h = makeGame([floor13], { ending: LOBBY, sound: { ...SILENT, ding: () => dings++ } });
    h.open();
    while (!h.game.hasCard) h.game.takeCard();
    h.run(1.5);
    h.open();
    return { h, dings: () => dings };
  }

  it("opens on a lobby with no clock, no card and nothing that can hurt", () => {
    const { h } = finish();
    expect(h.game.floor.id).toBe("lobby");
    h.run(200, {}, false, 20);
    expect(h.game.phase).toBe("floor");
    expect(h.hud().time).toBe("");
    expect(h.hud().cards.needed).toBe(0);
    expect([h.pops, h.lost, h.won()]).toEqual([[], [], 0]);
  });

  it("is won by walking out the front door, and the elevator dings behind you", () => {
    const { h, dings } = finish();
    const before = dings();
    h.player.yaw = 0;
    for (let i = 0; i < 600 && h.game.phase === "floor"; i++) h.run(1 / 60, { forward: 1 });
    expect(h.game.phase).toBe("won");
    expect(dings()).toBe(before + 1);
    expect(h.won()).toBe(0);
    h.run(CONFIG.lobby.lastLook + 0.1);
    expect(h.won()).toBe(1);
    h.run(3);
    expect(h.won()).toBe(1);
  });

  it("leaves nothing behind for the next run", () => {
    const { h } = finish();
    h.game.startRun("next");
    const fresh = makeGame([floor13], { ending: LOBBY, seed: "next" });
    expect(h.census()).toEqual(fresh.census());
    expect(h.game.floor.id).toBe("floor-13");
  });
});
