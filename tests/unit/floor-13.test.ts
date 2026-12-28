import { describe, expect, it } from "vitest";
import { SILENT } from "../../src/audio/sound";
import { CONFIG } from "../../src/config";
import { FLOORS } from "../../src/floors";
import floor13 from "../../src/floors/floor-13.floor";
import { LOBBY } from "../../src/floors/lobby";
import testRoom from "../../src/floors/test-room.floor";
import { overlaps } from "../../src/core/physics";
import { planRun } from "../../src/game/run";
import { OBJECT_NAMES, OBJECTS } from "../../src/puzzles/riddles";
import type { CardChoice } from "../../src/puzzles/card-choice";
import type { Picture } from "../../src/puzzles/art";
import { makeGame, turnTo } from "./harness";
import type { Instance as Building } from "./players/floor-13";

type Instance = Building & { choices: CardChoice<Picture>[] };

const C = CONFIG.finale;

function start(seed = "test", sound = SILENT) {
  const h = makeGame([floor13], { seed, sound });
  h.open();
  h.game.timer.frozen = true;
  return { h, floor: h.game.instance as unknown as Instance };
}

const LOCKED = ["locked+quiet", "locked+gravity", "locked+shrinking", "locked+copy", "locked+lights"];
const PAIRS = ["staff+quiet", "staff+gravity", "staff+shrinking", "staff+copy", "copy+gravity", "copy+lights", ...LOCKED];
/** Pairs in the order this seed gives them. They are settled before the doors open, so there is no need to ride there. */
const order = (seed: string): string[] => (makeGame([floor13], { seed }).game.instance as unknown as Instance).pairs.map((pair) => pair.name);
/** Three calm seconds, and the step in which the next pair begins. */
const CALM = C.warning + 0.05;

/** Out on the floor, just as this pair begins. */
const firsts: string[] = [];
function during(name: string, sound = SILENT) {
  // Building a whole visit just to see its first pair is slow, so each seed is only ever tried once.
  while (!firsts.includes(name)) firsts.push(order(`turn-${firsts.length}`)[0]!);
  const seed = `turn-${firsts.indexOf(name)}`;
  const started = start(seed, sound);
  started.h.run(0.05);
  expect(started.floor.now!.name).toBe(name);
  started.h.player.place(0, 0, 10, 0);
  return started;
}

describe("Floor 13's place in a run", () => {
  it("is always last, after 12 other floors, with 175 seconds and no stacked rules", () => {
    for (let i = 0; i < 50; i++) {
      const run = planRun(`last-${i}`, FLOORS);
      expect(run.length).toBe(13);
      expect(run.findIndex((stop) => stop.floor.final)).toBe(12);
      expect(run[12]).toMatchObject({ seconds: 175, rules: [] });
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

  it("go back one at a time when you are hit, newest first", () => {
    const { h } = start();
    const hit = (): void => {
      h.run(CONFIG.floor.safeStart + 0.1);
      h.player.place(0, 0, 5, 0);
      expect(h.game.hit()).toBe(true);
    };
    const [first, second, third] = h.game.cards;
    h.game.takeCard(third);
    h.game.takeCard(first);
    hit();
    expect([first, second, third].map((card) => card!.taken)).toEqual([false, false, true]);
    hit();
    expect(h.game.cards.some((card) => card.taken)).toBe(false);
    hit();
    expect(h.game.cards.length).toBe(3);
  });
});

describe("Floor 13's riddles", () => {
  const answers = (riddle: string) => OBJECT_NAMES.filter((name) => OBJECTS[name]!.includes(riddle));

  it("fit one stand in the whole building, and that one has a real keycard, on every seed", () => {
    for (let i = 0; i < 60; i++) {
      // Everything is on its stand before the doors open.
      const h = makeGame([floor13], { seed: `riddle-${i}` });
      const floor = h.game.instance as unknown as Instance;
      const stands = floor.choices.flatMap((choice) => choice.items.map((picture, at) => ({ picture, choice, at })));
      expect(stands.length).toBe(11);
      expect(new Set(stands.map(({ picture }) => picture)).size).toBe(11);
      expect(floor.decoys!.length).toBe(8);
      [5, 20, 35].forEach((z, area) => {
        h.player.place(0, 0, z, 0);
        const [answer, ...others] = answers(floor.clue!);
        expect(others).toEqual([]);
        const stand = stands.find(({ picture }) => picture === answer)!;
        expect(stand.choice).toBe(floor.choices[area]);
        expect(floor.cardGroups![area]![stand.at]).toBe(h.game.cards[area]!.spot);
      });
    }
  }, 20_000);

  it("ask about a card that is still out there, wherever you go and whatever you drop", () => {
    const { h, floor } = start();
    const asks = (z: number): string => {
      // The padlock's own riddle goes first, so have it solved.
      floor.padlock.remove();
      h.player.place(0, 0, z, 0);
      return floor.clue!;
    };
    const [first, second, third] = [5, 20, 35].map(asks);
    expect(new Set([first, second, third]).size).toBe(3);
    h.game.takeCard(h.game.cards[1]);
    expect([5, 20, 35].map(asks)).toEqual([first, first, third]);
    h.game.takeCard(h.game.cards[0]);
    expect([5, 20, 35].map(asks)).toEqual([third, third, third]);
    h.run(CONFIG.floor.safeStart + 0.1);
    h.player.place(0, 0, 5, 0);
    expect(h.game.hit()).toBe(true);
    expect([5, 20, 35].map(asks)).toEqual([first, first, third]);
    while (!h.game.hasCard) h.game.takeCard();
    expect(floor.clue).toBeUndefined();
  });

  it("cost 5 seconds for a fake, and never a real card", () => {
    const { h, floor } = start();
    const fake = floor.decoys![0]!;
    h.player.place(fake.spot.x, 0, fake.spot.z - 1.1, 0);
    turnTo(h.player, fake.spot.x, fake.spot.y, fake.spot.z);
    h.run(1 / 60, {}, true);
    expect(h.pops).toEqual(["-5"]);
    expect(h.game.cards.some((card) => card.taken)).toBe(false);
  });
});

describe("Floor 13's padlock", () => {
  const hold = (h: ReturnType<typeof start>["h"], spot: { x: number; y: number; z: number }): void => {
    h.player.place(spot.x, 0, spot.z - 1.1, 0);
    turnTo(h.player, spot.x, spot.y, spot.z);
    h.run(1 / 60);
  };

  it("keeps every stand shut, real or fake, until the right thing is brought to it", () => {
    const { h, floor } = during("locked+quiet");
    const { padlock } = floor;
    for (const { spot } of [...h.game.cards, ...floor.decoys!]) {
      hold(h, spot);
      expect(h.hud().prompt).toBe("Locked");
      h.run(1 / 60, {}, true);
    }
    expect([h.pops, h.game.cards.some((card) => card.taken)]).toEqual([[], false]);

    const wrong = padlock.things.all.find((thing) => thing.picture !== padlock.wish)!;
    hold(h, wrong.home);
    h.run(1 / 60, {}, true);
    h.run(1 / 60);
    expect(h.hud().carrying).toBe(wrong.picture);
    hold(h, padlock.usable.spot);
    expect(h.hud().prompt).toContain("Try the");
    h.run(1 / 60, {}, true);
    h.run(1 / 60);
    expect(h.pops).toEqual(["-5"]);
    expect([h.hud().carrying, padlock.shut, wrong.at]).toEqual([null, true, wrong.home]);

    for (const press of [0, 1]) {
      expect(padlock.shut, `${press}`).toBe(true);
      hold(h, floor.nextStep!()!.spot);
      h.run(1 / 60, {}, true);
    }
    expect(padlock.shut).toBe(false);
    expect(floor.nextStep!()).toBeNull();
    h.run(1 / 60);
    expect(h.hud().carrying).toBeNull();
    // Open for good, even after a hit.
    h.run(CONFIG.floor.safeStart);
    h.player.place(0, 0, 10, 0);
    h.game.hit();
    expect(floor.outOfReach!()).toBe("");
    hold(h, h.game.cardSpot);
    h.run(1 / 60, {}, true);
    expect(h.game.cards.filter((card) => card.taken).length).toBe(1);
  }, 20_000);

  it("has its riddle on screen until it is open, and then the cards have theirs", () => {
    const { h, floor } = during("locked+quiet");
    expect(h.game.riddle).toContain(floor.now!.rules[0]!.line);
    expect(floor.clue).toBe(floor.padlock.clue);
    floor.nextStep!()!.use();
    floor.nextStep!()!.use();
    expect(floor.clue).not.toContain("padlock");
    // Its own line stops being true, and the Librarian's doesn't.
    expect(h.game.riddle).not.toContain(floor.now!.rules[0]!.line);
    expect(h.game.riddle).toContain(floor.now!.rules[1]!.line);
    expect(floor.clue).toBeTruthy();
  });

  it("can't be worked from the ceiling", () => {
    const { h, floor } = during("locked+gravity");
    const seen = new Set<string>();
    for (let i = 0; i < 40; i++) {
      h.player.place(0, 0, 10, 0);
      h.run(0.5);
      expect(floor.usables!.length).toBe(h.player.gravity < 0 ? 0 : 5);
      seen.add(`${h.player.gravity}`);
    }
    expect(seen.size).toBe(2);
  });

  it("can't be skipped by grabbing two cards in a row", () => {
    const { h, floor } = start("quick");
    floor.padlock.remove();
    h.run(0.05);
    h.game.takeCard();
    h.run(0.05);
    expect(floor.outOfReach!()).toBe("Not yet");
    const { spot } = h.game.cards.find((card) => !card.taken)!;
    hold(h, spot);
    h.run(1 / 60, {}, true);
    expect(h.game.cards.filter((card) => card.taken).length).toBe(1);
    h.run(C.warning);
    expect(floor.outOfReach!()).not.toBe("Not yet");
  });

  it("asks for one of the five things around, and none of those is ever on a stand", () => {
    const wishes = new Set<string>();
    for (let i = 0; i < 60; i++) {
      const { padlock, choices } = makeGame([floor13], { seed: `lock-${i}` }).game.instance as unknown as Instance;
      const riddle = padlock.clue.replace("For the padlock: ", "");
      expect(padlock.clue.split(" ").length, padlock.clue).toBeLessThan(15);
      expect(OBJECT_NAMES.filter((name) => OBJECTS[name]!.includes(riddle))).toEqual([padlock.wish]);
      const around = padlock.things.all.map((thing) => thing.picture);
      expect(new Set(around).size).toBe(5);
      expect(around).toContain(padlock.wish);
      for (const choice of choices) for (const picture of choice.items) expect(around).not.toContain(picture);
      wishes.add(padlock.wish);
    }
    expect(wishes.size).toBe(5);
  }, 20_000);

  it("puts what you carry back when you are hit, and when the pair is over", () => {
    const { h, floor } = during("locked+quiet");
    const { things } = floor.padlock;
    h.run(CONFIG.floor.safeStart);
    things.take(things.all[0]!);
    h.player.place(0, 0, 10, 0);
    expect(h.game.hit()).toBe(true);
    expect([things.held, things.all[0]!.at]).toEqual([null, things.all[0]!.home]);
    things.take(things.all[1]!);
    h.game.takeCard();
    expect([floor.carrying, floor.usables, floor.padlock.shut]).toEqual([null, [], false]);
  });

  it("can be reached with both feet on the floor from every side people come from", () => {
    const { h, floor } = during("locked+quiet");
    const w = CONFIG.player.halfWidth;
    for (const { x, z } of [floor.padlock.usable.spot, ...floor.padlock.things.all.map((thing) => thing.home)]) {
      const open = [[0, -1.2], [0, 1.2]].filter(([dx, dz]) => {
        const body = { minX: x + dx! - w, maxX: x + dx! + w, minY: 0.1, maxY: 1.7, minZ: z + dz! - w, maxZ: z + dz! + w };
        return ![...h.world.solids].some((solid) => overlaps(body, solid));
      });
      expect(open.length, `${x},${z}`).toBe(2);
    }
  });
});

describe("Floor 13's pairs of rules", () => {
  it("come from the plan's lists, four a visit, never one twice, one of them locked but never the last", () => {
    const seen = new Set<string>();
    const orders = new Set<string>();
    for (let i = 0; i < 40; i++) {
      const pairs = order(`pairs-${i}`);
      expect(pairs.filter((name) => LOCKED.includes(name)).length).toBe(1);
      expect(LOCKED).not.toContain(pairs[3]);
      expect(pairs.length).toBe(4);
      expect(new Set(pairs).size).toBe(4);
      for (const pair of pairs) seen.add(pair);
      orders.add(pairs.join());
    }
    expect([...seen].sort()).toEqual([...PAIRS].sort());
    expect(orders.size).toBeGreaterThan(30);
    expect(order("a")).toEqual(order("a"));
  }, 20_000);

  it("start with one, and each keycard brings the next after three calm seconds, with both riddle lines under the clue", () => {
    expect(C.warning).toBe(3);
    let warnings = 0;
    const { h, floor } = start("steps", { ...SILENT, warning: () => warnings++ });
    h.run(0.05);
    for (let stage = 0; stage < 4; stage++) {
      expect(floor.now).toBe(floor.pairs[stage]);
      const lines = floor.now!.rules.map((rule) => rule.line);
      // The keycard riddle takes the place of the floor's own while there is a card left.
      expect(h.hud().riddle.split("\n")).toEqual([stage === 3 ? floor13.riddle : floor.clue, ...lines]);
      if (stage === 3) break;
      const before = warnings;
      h.game.takeCard();
      expect(warnings).toBe(before + 1);
      expect(floor.now).toBeUndefined();
      h.run(0.05);
      // The new lines are up already, so there is time to read them.
      expect(h.hud().riddle).toContain(floor.pairs[stage + 1]!.rules[1]!.line);
      // Back out of the doorway, so having every card doesn't end the floor.
      h.player.place(0, 0, 2, 0);
      h.run(C.warning - 0.1);
      expect(floor.now).toBeUndefined();
      expect(h.hud().alert).toBeGreaterThan(0);
      h.run(0.1);
    }
  });

  it("stay until the next card, however long that takes", () => {
    const { h, floor } = start("long");
    h.run(0.05);
    const first = floor.now;
    h.run(100, {}, false, 20);
    expect(floor.now).toBe(first);
  }, 20_000);

  it("don't go back when a hit takes a card, and don't restart when it's found again", () => {
    const { h, floor } = start("dropped");
    h.game.takeCard();
    h.run(CONFIG.floor.safeStart + CALM);
    expect(floor.now).toBe(floor.pairs[1]);
    h.player.place(0, 0, 5, 0);
    expect(h.game.hit()).toBe(true);
    expect(floor.now).toBe(floor.pairs[1]);
    h.game.takeCard();
    expect(floor.now).toBe(floor.pairs[1]);
    h.game.takeCard();
    h.run(CALM);
    expect(floor.now).toBe(floor.pairs[2]);
  });

  it("have only their own two things going on, and nothing at all in the calm between", () => {
    const seen = new Set<string>();
    for (let i = 0; seen.size < PAIRS.length; i++) {
      const { h, floor } = start(`tidy-${i}`);
      const check = (name: string): void => {
        const has = (rule: string): boolean => name.split("+").includes(rule);
        expect(floor.crowd.here, name).toBe(has("staff"));
        expect(h.world.movers.size, name).toBe(has("staff") ? C.mannequins : 0);
        expect(floor.shapes.every((shape) => shape.mesh.isEnabled()), name).toBe(has("lights"));
        expect(floor.shapes.some((shape) => shape.mesh.isEnabled()), name).toBe(has("lights"));
        expect(floor.padlock.shut, name).toBe(has("locked"));
        expect(floor.padlock.things.all.some((thing) => thing.mesh.isEnabled()), name).toBe(has("locked"));
        expect(h.scene.meshes.some((mesh) => mesh.name === "padlock" && mesh.isEnabled()), name).toBe(has("locked"));
        expect(h.hud().meter !== null, name).toBe(has("quiet"));
        expect(floor.shrinking.cups.some((cup) => cup.mesh.isEnabled()), name).toBe(has("shrinking"));
        if (!has("copy")) expect(floor.copy.visible, name).toBe(false);
        if (!has("gravity")) expect([floor.flip.direction, h.player.gravity], name).toEqual([1, 1]);
        if (!has("quiet")) expect(floor.librarian.stalker.mesh.isEnabled(), name).toBe(false);
        if (!has("lights")) {
          expect(h.game.light, name).toBe(1);
          expect(floor.doors.every((door) => door.open), name).toBe(true);
        }
      };
      for (let stage = 0; stage < 4; stage++) {
        h.run(0.05);
        seen.add(floor.now!.name);
        for (let step = 0; step < 24; step++) {
          h.player.place(0, 0, 10, step);
          h.run(0.5, { forward: 1, sprint: true }, false, 30);
          check(floor.now!.name);
        }
        if (stage === 3) break;
        // A hit on the way may have cost some.
        while (floor.stage === stage) h.game.takeCard();
        h.player.place(0, 0, 10, 0);
        h.run(0.1);
        check("calm");
        // Long enough to grow back to full size, too.
        h.run(CALM - 0.1);
        if (!floor.now!.name.includes("shrinking")) expect(h.player.size).toBe(1);
      }
    }
  }, 60_000);

  it("never include spikes, on the floor or the ceiling", () => {
    const { h } = during("staff+gravity");
    h.run(12, {}, false, 30);
    expect(h.scene.meshes.filter((mesh) => /spike/i.test(mesh.name))).toEqual([]);
  });

  it("bring mannequins in well away from the player", () => {
    for (let i = 0; i < 20; i++) {
      const { h, floor } = start(`near-${i}`);
      h.player.place(-7, 0, 20 + (i % 3), 0);
      floor.crowd.vanish();
      floor.crowd.appear();
      for (const one of floor.crowd.all) expect(Math.hypot(one.x - h.player.pos.x, one.z - h.player.pos.z)).toBeGreaterThanOrEqual(CONFIG.stacked.fromPlayer - 0.01);
    }
  }, 20_000);

  it("can't touch anyone in the elevator", () => {
    for (const name of PAIRS) {
      const { h } = during(name);
      h.player.place(0, 0, -1.6, 0);
      h.run(60, {}, false, 20);
      expect(h.pops, name).toEqual([]);
    }
  }, 60_000);

  it("never depend on where the player stands", () => {
    const from = (x: number, z: number): string[] => {
      const { h, floor } = start("b");
      return Array.from({ length: 3 }, () => {
        h.player.place(x, 0, z, 0);
        h.run(CALM);
        h.game.takeCard();
        return floor.pairs[floor.stage]!.name;
      });
    };
    expect(from(-7, 20)).toEqual(from(0, 5));
  });
});

describe("each pair on Floor 13 really does something", () => {
  it("gravity turns you over at once, and again on the beat", () => {
    let flips = 0;
    const { h } = during("copy+gravity", { ...SILENT, flip: () => flips++ });
    h.run(0.1);
    expect(h.player.gravity).toBe(-1);
    h.run(CONFIG.gravityFlip.every);
    expect(h.player.gravity).toBe(1);
    expect(flips).toBe(2);
  });

  it("the copy catches someone who waits too long, sooner than on its own floor", () => {
    for (const [name, delay] of [["copy+gravity", C.copyDelay], ["copy+lights", CONFIG.copycat.delay]] as const) {
      const { h, floor } = during(name);
      for (const shape of floor.shapes) shape.place(-13.5, 28);
      h.run(Math.max(delay, CONFIG.floor.safeStart) - 0.3);
      expect(h.pops, name).toEqual([]);
      h.run(0.8);
      expect(h.pops, name).toEqual(["-10"]);
      expect(floor.copy.visible).toBe(false);
    }
  });

  it("sprinting brings the Librarian, and she leaves with the pair", () => {
    const { h, floor } = during("staff+quiet");
    h.run(CONFIG.floor.safeStart);
    floor.crowd.vanish();
    floor.crowd.update = () => {};
    floor.librarian.noise = 0.99;
    h.run(0.2, { forward: 1, sprint: true });
    expect(floor.librarian.chasing).toBe(true);
    const { stalker } = floor.librarian;
    expect(stalker.distanceFrom(stalker.x, stalker.z)).toBeGreaterThan(CONFIG.library.startsAway - 2);
    h.game.takeCard();
    h.run(0.05);
    expect(floor.librarian.chasing).toBe(false);
    expect(h.hud().meter).toBeNull();
  });

  it("you shrink until coffee, can't reach a card while tiny, and the mannequins don't slow down with you", () => {
    const { h, floor } = during("staff+shrinking");
    h.player.place(0, 0, -1.6, 0);
    h.run(CONFIG.budget.shrinkSeconds + 1);
    expect(h.player.size).toBeCloseTo(CONFIG.budget.smallest, 2);
    expect(floor.outOfReach!()).toBe("Too high up");
    const [cup] = floor.shrinking.cups;
    Object.assign(h.player.pos, { x: cup!.x, z: cup!.z });
    h.run(0.5);
    expect(h.player.size).toBeGreaterThan(CONFIG.budget.cardSize);
    expect(floor.outOfReach!()).toBe("");

    h.player.size = CONFIG.budget.smallest;
    h.player.place(0, 0, 10, 0);
    const one = floor.crowd.all[0]!;
    floor.shrinking.update = () => void (h.player.size = CONFIG.budget.smallest);
    let fastest = 0;
    for (let i = 0; i < 120; i++) {
      const { x, z } = one;
      h.player.pos.x = 0;
      h.player.pos.z = 10;
      h.run(1 / 60);
      fastest = Math.max(fastest, Math.hypot(one.x - x, one.z - z) * 60);
      if (h.pops.length) break;
    }
    expect(fastest).toBeGreaterThan(CONFIG.mannequins.speed * 0.95);
  });

  it("coffee always stands where someone can walk", () => {
    const { h, floor } = start();
    const w = CONFIG.player.halfWidth;
    for (const { x, z } of floor.shrinking.cups) {
      const body = { minX: x - w, maxX: x + w, minY: 0.1, maxY: 1.7, minZ: z - w, maxZ: z + w };
      expect([...h.world.solids].some((solid) => overlaps(body, solid)), `${x},${z}`).toBe(false);
    }
  });

  it("the lights go out when you stop, shapes come for you, and a hit sends them away", () => {
    const { h, floor } = during("copy+lights");
    floor.copy.update = () => {};
    h.run(CONFIG.floor.safeStart);
    expect(floor.sensor.dark).toBe(true);
    const near = (): number => Math.min(...floor.shapes.map((shape) => Math.hypot(shape.x - h.player.pos.x, shape.z - h.player.pos.z)));
    const before = near();
    h.run(1);
    expect(near()).toBeLessThan(before - 1);
    const shape = floor.shapes[0]!;
    shape.place(h.player.pos.x + 0.8, h.player.pos.z);
    h.run(0.5);
    expect(h.pops).toEqual(["-10"]);
    expect(near()).toBeGreaterThan(8);
  });

  it("the shutters shut behind you, and open in the dark before the copy arrives", () => {
    const { h, floor } = during("copy+lights");
    const door = floor.doors[0]!;
    h.run(0.1);
    expect(floor.doors.every((one) => !one.open)).toBe(true);
    h.player.place(door.x, 0, door.z - 1, 0);
    h.run(0.5);
    expect(door.open).toBe(false);
    h.run(2);
    expect(door.open).toBe(true);
    expect(h.pops).toEqual([]);
  });

  it("mannequins go home after a hit", () => {
    const { h, floor } = during("staff+quiet");
    h.run(CONFIG.floor.safeStart);
    const homes = floor.crowd.all.map((one) => one.home);
    h.player.place(0, 0, 10, Math.PI);
    h.run(1.5);
    h.game.hit();
    floor.crowd.all.forEach((one, i) => expect([one.x, one.z]).toEqual([homes[i]!.x, homes[i]!.z]));
  });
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
