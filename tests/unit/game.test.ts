import { describe, expect, it } from "vitest";
import { SILENT } from "../../src/audio/sound";
import { CONFIG } from "../../src/config";
import testRoom from "../../src/floors/test-room.floor";
import { FloorTimer } from "../../src/game/timer";
import { makeGame, turnTo } from "./harness";

const F = CONFIG.floor;
const SECONDS = CONFIG.run.tiers[0]!.seconds;
/** Two floors, so clearing one leads to another. */
const twin = { ...testRoom, id: "twin", number: 99 };
const make = (options = {}) => makeGame([testRoom, twin], options);

describe("timer", () => {
  it("never goes below zero and ticks once per second at the end", () => {
    const timer = new FloorTimer();
    timer.reset(12);
    let ticks = 0;
    for (let i = 0; i < 60 * 13; i++) if (timer.tick(1 / 60)) ticks++;
    expect(timer.left).toBe(0);
    // Ticks as the display changes to 10, 9, ... 1.
    expect(ticks).toBe(10);
  });
});

describe("floor flow", () => {
  it("rides, opens, then starts the clock with the riddle showing", () => {
    const h = make();
    expect(h.game.phase).toBe("ride");
    h.run(CONFIG.elevator.rideSeconds - 0.1);
    expect(h.game.timer.left).toBe(SECONDS);
    expect(h.hud().riddle).toBe("");
    h.open();
    expect(h.hud().riddle).toBe(testRoom.riddle);
    expect(h.game.elevator.sign.text).toBe(testRoom.riddle);
    expect(h.game.timer.left).toBeCloseTo(SECONDS, 1);
    h.run(3);
    expect(h.game.timer.left).toBeCloseTo(SECONDS - 3, 1);
    expect(h.hud().time).toBe(h.game.elevator.displays[0]!.text);
  });

  it("keeps the player in until the doors are fully open", () => {
    const h = make();
    h.run(CONFIG.elevator.rideSeconds + 0.9, { forward: 1, sprint: true });
    expect(h.player.pos.z).toBeLessThan(-0.2 - CONFIG.player.halfWidth + 0.01);
  });

  it("clears only with the card and fully inside", () => {
    const h = make();
    h.open();
    h.run(1);
    expect(h.game.phase).toBe("floor");
    h.game.takeCard();
    h.player.place(0, 0, -0.1, 0);
    h.run(0.1);
    expect(h.game.phase).toBe("floor");
    h.run(0.5, { forward: -1 });
    expect(h.game.phase).toBe("closing");
    h.run(1);
    expect(h.game.cleared).toBe(1);
    expect(h.game.hasCard).toBe(false);
    expect(h.game.timer.left).toBe(SECONDS);
  });

  it("ends the run after the last planned floor, once", () => {
    const h = make();
    for (let i = 0; i < 2; i++) {
      h.open();
      h.game.takeCard();
      h.run(CONFIG.elevator.doorSeconds + 0.1);
    }
    expect(h.game.phase).toBe("won");
    h.run(10, { forward: 1 });
    expect(h.won()).toBe(1);
    expect(h.lost).toEqual([]);
    h.game.startRun("again");
    expect(h.game.phase).toBe("ride");
    expect(h.game.cleared).toBe(0);
  });

  it("shows which floor is next during the ride, then the time", () => {
    const h = make();
    h.run(0.1);
    expect(h.hud().place).toBe("Floor 1");
    expect(h.game.elevator.displays[0]!.text).toBe("▲ 1");
    h.open();
    expect(h.hud().place).toBe("");
    expect(h.game.elevator.displays[0]!.text).toBe("90");
  });

  it("puts a debug jump before the planned floor, without piling up", () => {
    const h = make();
    const planned = h.game.floor.id;
    for (let i = 0; i < 3; i++) h.game.jumpTo("twin");
    expect(h.game.run.length).toBe(3);
    h.open();
    h.game.takeCard();
    h.run(CONFIG.elevator.doorSeconds + 0.1);
    expect(h.game.floor.id).toBe(planned);
  });

  it("on Hard, goes back one floor for every loss, in the same run, and can climb again", () => {
    const five = [testRoom, ...[1, 2, 3, 4].map((i) => ({ ...testRoom, id: `copy-${i}`, number: 90 + i }))];
    const h = makeGame(five, { difficulty: "hard" });
    const order = h.game.run.map((stop) => stop.floor.id);
    const clear = (): void => {
      h.open();
      h.game.takeCard();
      h.run(CONFIG.elevator.doorSeconds + 0.1);
    };
    const lose = (): void => {
      h.open();
      h.game.takeCard();
      h.player.pos.z = 5;
      h.game.timer.reset(0.05);
      h.run(CONFIG.elevator.doorSeconds + 0.5);
      expect(h.game.phase).toBe("lost");
      h.game.retry();
    };
    for (let i = 0; i < 3; i++) clear();
    expect(h.game.cleared).toBe(3);
    for (const back of [2, 1, 0, 0]) {
      lose();
      expect(h.game.cleared).toBe(back);
      expect(h.game.floor.id).toBe(order[back]);
      expect(h.game.run.map((stop) => stop.floor.id)).toEqual(order);
      // A fresh start on that floor: full clock, no card, inside the elevator.
      expect(h.game.phase).toBe("ride");
      expect(h.game.hasCard).toBe(false);
      expect(h.game.timer.left).toBe(h.game.run[back]!.seconds);
      expect(h.player.pos.z).toBeLessThan(0);
    }
    clear();
    expect(h.game.floor.id).toBe(order[1]);
    // Only a lost floor can be retried.
    h.game.retry();
    expect(h.game.cleared).toBe(1);
    // The same ride in a new game, since some rides have lights to work on.
    const fresh = makeGame(five);
    fresh.game.cleared = 1;
    (fresh.game as unknown as { board(): void }).board();
    expect(h.census()).toEqual(fresh.census());
    h.game.startRun("new");
    expect([h.game.cleared, h.game.losses]).toEqual([0, 0]);
  });

  it("charges more for every wrong card on a floor, and starts over on the next", () => {
    const fake = { spot: { x: 0, y: 1.3, z: 4 }, taken: false };
    const room: typeof testRoom = { ...testRoom, build: (ctx) => ({ ...testRoom.build(ctx), decoys: [fake] }) };
    const strict = { ...room, fakeCosts: CONFIG.keycard.strictCosts };
    for (const [floor, costs] of [[room, ["-10", "-20", "-30", "-30"]], [strict, ["-20", "-30", "-40", "-40"]]] as const) {
      const h = makeGame([floor]);
      for (let round = 0; round < 2; round++) {
        h.open();
        h.game.timer.give(500);
        h.pops.length = 0;
        for (let i = 0; i < 4; i++) {
          fake.taken = false;
          h.player.place(0, 0, 3, 0);
          h.run(CONFIG.keycard.fakeWait + 0.1);
          h.run(1 / 60, {}, true);
        }
        expect(h.pops).toEqual(costs);
        h.game.startRun(`again-${round}`);
      }
    }
  });

  it("moves the keycard when a floor comes around again", () => {
    const spots = new Set<string>();
    const h = make();
    for (let i = 0; i < 12; i++) {
      spots.add(JSON.stringify(h.game.cardSpot));
      h.open();
      h.game.timer.reset(0.05);
      h.run(CONFIG.elevator.doorSeconds + 0.5);
      h.game.retry();
    }
    expect(spots.size).toBeGreaterThan(1);
  });

  it("loses once when time runs out, and starts over", () => {
    const h = make();
    h.open();
    h.run(SECONDS + 5);
    expect(h.lost).toEqual([h.game.floor.id]);
    h.game.startRun("again");
    expect(h.game.phase).toBe("ride");
    expect(h.game.cleared).toBe(0);
    h.open();
    h.run(1);
    expect(h.game.phase).toBe("floor");
  });

  it("lets a win on the last instant count", () => {
    const h = make();
    h.open();
    h.game.takeCard();
    h.game.timer.reset(0.001);
    h.run(1 / 60);
    expect(h.game.phase).toBe("closing");
  });

  it("is the same length at 5 and 60 frames a second", () => {
    for (const fps of [5, 60]) {
      const h = make();
      h.open();
      const before = h.game.timer.left;
      h.run(10, {}, false, fps);
      expect(before - h.game.timer.left).toBeCloseTo(10, 3);
    }
  });
});

describe("hits", () => {
  const ready = () => {
    const h = make();
    h.open();
    h.player.place(0, 0, 9, 1);
    h.run(F.safeStart + 0.1);
    return h;
  };

  it("cost 5 seconds, return you to the doorway and put the card back where it was", () => {
    const h = ready();
    const spot = h.game.cardSpot;
    h.game.takeCard();
    expect(h.game.cards[0]!.mesh.isEnabled()).toBe(false);
    const before = h.game.timer.left;
    expect(h.game.hit()).toBe(true);
    expect(h.game.timer.left).toBeCloseTo(before - 5, 5);
    expect(h.player.pos).toEqual({ x: 0, y: 0, z: -0.1 });
    expect(h.game.hasCard).toBe(false);
    expect(h.game.cardSpot).toBe(spot);
    expect(h.game.cards[0]!.mesh.position.z).toBe(spot.z);
    expect(h.game.cards[0]!.mesh.isEnabled()).toBe(true);
    expect(h.pops).toEqual(["-5"]);
    h.run(0.05);
    expect(h.hud().line).toContain("dropped the keycard");
    // Without it the elevator won't leave. Finding it again works.
    h.player.place(0, 0, -1.6, 0);
    h.run(0.5);
    expect(h.game.phase).toBe("floor");
    h.game.takeCard();
    h.run(0.1);
    expect(h.game.phase).toBe("closing");
  });

  it("can't happen again for 2 seconds", () => {
    const h = ready();
    h.game.hit();
    h.player.place(0, 0, 9, 0);
    h.run(F.hitProtection - 0.1);
    expect(h.game.hit()).toBe(false);
    h.run(0.2);
    expect(h.game.hit()).toBe(true);
    expect(h.pops).toEqual(["-5", "-5"]);
  });

  it("can't happen in the safe start, in the elevator or on the ride", () => {
    const h = make();
    expect(h.game.hit()).toBe(false);
    h.open();
    h.player.place(0, 0, 9, 0);
    h.run(F.safeStart - 0.2);
    expect(h.game.hit()).toBe(false);
    h.player.place(0, 0, -1, 0);
    h.run(1);
    expect(h.game.hit()).toBe(false);
    expect(h.pops).toEqual([]);
  });

  it("end the run if they use up the time", () => {
    const h = ready();
    h.game.timer.reset(4);
    h.game.hit();
    h.run(0.1);
    expect(h.game.phase).toBe("lost");
  });

  it("mistakes cost 5 seconds once, without moving you", () => {
    const h = make();
    h.open();
    h.player.place(1.75, 0, 5.75, 0);
    h.run(2);
    expect(h.pops).toEqual(["-5"]);
    expect(h.player.pos.z).toBeCloseTo(5.75, 1);
  });
});

describe("keycard", () => {
  it("needs you close, aiming at it, and nothing in the way", () => {
    const h = make();
    h.open();
    const { cardSpot, instance } = h.game;
    h.player.place(cardSpot.x, 0, cardSpot.z - 1.2, 0);
    turnTo(h.player, cardSpot.x, cardSpot.y, cardSpot.z);
    expect(h.game.canTakeCard()).toBe(true);
    h.player.yaw += Math.PI / 2;
    expect(h.game.canTakeCard()).toBe(false);
    h.player.place(cardSpot.x, 0, cardSpot.z - 3, 0);
    expect(h.game.canTakeCard()).toBe(false);
    h.player.place(cardSpot.x, 0, cardSpot.z - 1.2, 0);
    h.world.solids.add({ minX: -6, maxX: 6, minY: 0, maxY: 3, minZ: cardSpot.z - 0.7, maxZ: cardSpot.z - 0.6 });
    expect(h.game.canTakeCard()).toBe(false);
    expect(instance.cardSpots).toContain(cardSpot);
  });

  it("is in the same place for the same seed, and moves between seeds", () => {
    const spot = (seed: string) => JSON.stringify(make({ seed }).game.cardSpot);
    expect(spot("abc")).toBe(spot("abc"));
    expect(new Set(["a", "b", "c", "d", "e", "f", "g", "h"].map(spot)).size).toBe(3);
  });
});

it("ticks out loud for the last 10 seconds only", () => {
  let ticks = 0;
  const h = make({ sound: { ...SILENT, tick: () => ticks++ } });
  h.open();
  h.run(SECONDS - 11);
  expect(ticks).toBe(0);
  h.run(12);
  expect(ticks).toBe(10);
});
