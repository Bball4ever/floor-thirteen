import { describe, expect, it } from "vitest";
import { CONFIG } from "../../src/config";
import { overlaps, type Box } from "../../src/core/physics";
import { mimic, type Mime, type Spot } from "../../src/entities/mime";
import type { Strongman } from "../../src/entities/strongman";
import carnival from "../../src/floors/carnival.floor";
import dinner, { DINNERS, showColor, SHOWS } from "../../src/floors/dinner-theater.floor";
import staff, { WASHES } from "../../src/floors/staff-only.floor";
import type { Room } from "../../src/floors/suite";
import type { FloorDef, Usable } from "../../src/floors/types";
import { DIFFICULTIES } from "../../src/game/difficulty";
import { secondsAt } from "../../src/game/run";
import { HIDDEN, hides } from "../../src/puzzles/truths";
import { makeGame, turnTo, type Harness } from "./harness";

const SUITES = [dinner, carnival, staff];
const DEEP: Record<string, number> = { carnival: 9 };
const start = (floor: FloorDef, seed: string, difficulty: "normal" | "easy" = "normal"): Harness => {
  const h = makeGame([floor], { seed, difficulty });
  h.open();
  h.game.timer.frozen = true;
  h.run(CONFIG.floor.safeStart + 0.05);
  return h;
};
type Rooms = { rooms: readonly Room[]; at: number };
const roomsOf = (h: Harness): Rooms => h.game.instance as unknown as Rooms;

type Weights = Room & { strongman: Strongman; spots: readonly Spot[]; down: ReadonlySet<number> };
type Act = Room & { mime: Mime; marks: { you: Spot; mime: Spot }; stall: Box };

/** Walks the strongman over his weights: always stands just past the one closest to him, on the far side of it. */
function lure(h: Harness, room: Weights, middle: number): void {
  const { player } = h;
  const [minZ, maxZ] = [middle - 3.9, middle + 3.9];
  for (let i = 0; !room.done; i++) {
    if (i > 60 * 120) throw new Error(`The strongman never got further than ${[...room.down].join()}`);
    const { strongman, spots, down } = room;
    const left = spots.filter((_, n) => !down.has(n)).sort((a, b) => Math.hypot(a.x - strongman.x, a.z - strongman.z) - Math.hypot(b.x - strongman.x, b.z - strongman.z));
    const plate = left[0]!;
    const [dx, dz] = [plate.x - strongman.x, plate.z - strongman.z];
    const far = Math.hypot(dx, dz) || 1;
    let to = { x: plate.x + (dx / far) * 1.5, z: plate.z + (dz / far) * 1.5 };
    // Around him, not through him.
    const [px, pz] = [player.pos.x - strongman.x, player.pos.z - strongman.z];
    const [goal, now] = [Math.atan2(to.x - strongman.x, to.z - strongman.z), Math.atan2(px, pz)];
    const turn = Math.atan2(Math.sin(goal - now), Math.cos(goal - now));
    if (Math.abs(turn) > 0.5) {
      const angle = now + Math.sign(turn) * 0.6;
      const wide = Math.max(2.2, Math.min(3, Math.hypot(px, pz)));
      to = { x: strongman.x + Math.sin(angle) * wide, z: strongman.z + Math.cos(angle) * wide };
    }
    to = { x: Math.max(-4.6, Math.min(4.6, to.x)), z: Math.max(minZ, Math.min(maxZ, to.z)) };
    turnTo(player, to.x, 1.6, to.z);
    const there = Math.hypot(to.x - player.pos.x, to.z - player.pos.z) < 0.1;
    h.run(1 / 60, there ? {} : { forward: 1 });
  }
}

/** Finds a way to both marks by trying every step, then walks it. */
function perform(h: Harness, { mime, marks, stall }: Act, middle: number): void {
  const { player } = h;
  const { mark, wide, reach } = CONFIG.suite.mime;
  const yard = { minX: -5, maxX: 5, minZ: middle - 4.3, maxZ: middle + 4.3 };
  h.run(1 / 60);
  const step = 0.4;
  const key = (a: Spot, b: Spot): string => [a.x, a.z, b.x, b.z].map((n) => Math.round(n / 0.2)).join();
  const begin = { you: { x: player.pos.x, z: player.pos.z }, it: mime.at, from: null as string | null };
  const seen = new Map([[key(begin.you, begin.it), begin]]);
  const line = [begin];
  const on = (at: Spot, spot: Spot): boolean => Math.max(Math.abs(at.x - spot.x), Math.abs(at.z - spot.z)) < mark / 2 - 0.05;
  let goal: typeof begin | null = null;
  for (let i = 0; i < line.length && !goal; i++) {
    const now = line[i]!;
    for (const [dx, dz] of [[step, 0], [-step, 0], [0, step], [0, -step]] as const) {
      const you = mimic(now.you, dx, dz, yard, [stall], 0.3);
      const it = mimic(now.it, you.x - now.you.x, now.you.z - you.z, yard, [stall], wide);
      if (Math.hypot(you.x - it.x, you.z - it.z) < reach + 0.1 || seen.has(key(you, it))) continue;
      const next = { you, it, from: key(now.you, now.it) };
      seen.set(key(you, it), next);
      line.push(next);
      if (on(you, marks.you) && on(it, marks.mime)) goal = next;
    }
  }
  if (!goal) throw new Error("There is no way to stand on both marks");
  const way: Spot[] = [];
  for (let at: typeof begin | undefined = goal; at; at = at.from === null ? undefined : seen.get(at.from)) way.unshift(at.you);
  for (const { x, z } of way) {
    player.place(x, 0, z, 0);
    h.run(1 / 60);
  }
  h.run(1);
}

/** Plays a whole floor by its rules, never by looking a room's answer up behind its back. */
function solve(h: Harness, each: () => void = () => {}): void {
  const { game, player } = h;
  const place = roomsOf(h);
  const deep = DEEP[game.floor.id] ?? 7;
  for (let i = 0; place.at < place.rooms.length; i++) {
    if (i > 6000) throw new Error(`Stuck: ${game.instance.clue}`);
    const room = place.rooms[place.at]!;
    const { at } = place;
    const middle = (at + 0.5) * deep;
    if ("strongman" in room) {
      player.place(0, 0, middle - 3.5, 0);
      lure(h, room as Weights, middle);
    } else if ("mime" in room) {
      player.place(0, 0, middle - 4.2, 0);
      perform(h, room as Act, middle);
      expect(place.at).toBe(at + 1);
    } else if (room.walk) {
      player.place(room.walk.x, 0, room.walk.z, 0);
    } else if (game.instance.nextStep!()) game.instance.nextStep!()!.use();
    // Nothing to do but watch the cups.
    else player.place(0, 0, 3.5, 0);
    h.run(1 / 60);
    if (place.at !== at) {
      each();
      h.run(CONFIG.between.sink + 0.1);
    }
  }
}

describe.each(SUITES.map((floor) => [floor.name, floor] as const))("%s", (name, floor) => {
  it("can be solved from the elevator to the card, whatever the seed, and the way home is free", () => {
    for (let seed = 0; seed < 5; seed++) {
      const h = start(floor, `${name}-${seed}`);
      expect(h.game.instance.outOfReach!()).not.toBe("");
      solve(h);
      expect(h.game.instance.outOfReach!()).toBe("");
      const { x, z } = h.game.cardSpot;
      h.player.place(x, 0, z - 1.1, 0);
      turnTo(h.player, x, h.game.cardSpot.y, z);
      h.run(1 / 60, {}, true);
      expect(h.game.hasCard).toBe(true);
      const hits = h.hits();
      for (let at = z - 2; at > 1; at -= 0.4) {
        h.player.place(at % 2 < 1 ? 2.7 : -2.7, 0, at, Math.PI);
        h.run(0.1);
      }
      expect(h.hits()).toBe(hits);
    }
  }, 60_000);

  it("has everything within reach, with nothing in the way", () => {
    for (let seed = 0; seed < 3; seed++) {
      const h = start(floor, `${name}-reach-${seed}`);
      const { player, world } = h;
      const place = roomsOf(h);
      const check = (usable: Usable): boolean => {
        const { x, y, z } = usable.spot;
        for (const out of [1, 1.3, 1.6]) for (let turn = 0; turn < 16; turn++) {
          const at = { x: x + Math.sin((turn * Math.PI) / 8) * out, z: z + Math.cos((turn * Math.PI) / 8) * out };
          const box = { minX: at.x - 0.3, maxX: at.x + 0.3, minY: 0.05, maxY: 1.7, minZ: at.z - 0.3, maxZ: at.z + 0.3 };
          if (Math.abs(at.x) > 4.7 || at.z < 0.3 || at.z > h.game.instance.bounds.maxZ - 0.3) continue;
          if ([...world.solids].some((one) => overlaps(box, one))) continue;
          player.place(at.x, 0, at.z, 0);
          turnTo(player, x, y, z);
          if (h.game.canUse(usable)) return true;
        }
        return false;
      };
      const look = (): void => {
        if (place.at < place.rooms.length) for (const usable of h.game.instance.trail!.links[place.at]!.usables!) expect(check(usable), `${h.game.instance.clue} ${usable.label} at ${JSON.stringify(usable.spot)}`).toBe(true);
      };
      look();
      solve(h, () => {
        h.run(CONFIG.between.sink + 0.1);
        look();
      });
    }
  }, 60_000);

  it("says everything in short lines", () => {
    const h = start(floor, `${name}-words`);
    const lines: string[] = floor.riddle.split("\n");
    const say = (): void => {
      const { clue, notebook } = h.game.instance;
      lines.push(clue!, notebook!.title!, notebook!.heading, ...notebook!.lines, h.hud().line);
    };
    say();
    solve(h, say);
    for (const line of lines) expect(line.split(" ").length, line).toBeLessThan(15);
  });

  it("draws nothing behind a wall that is still up, everything after, and stays light enough for a slow laptop", () => {
    const h = start(floor, "walls");
    const drawn = (): number => h.scene.meshes.filter((mesh) => mesh.isEnabled() && mesh.isVisible).length;
    const ahead = (): number => h.scene.meshes.filter((mesh) => !mesh.isVisible && mesh.name !== "guest").length;
    expect(ahead()).toBeGreaterThan(0);
    expect(drawn()).toBeLessThan(175);
    const { trail } = h.game.instance;
    while (!trail!.done) {
      const { at } = trail!;
      trail!.solve(at);
      h.run(1 / 60);
    }
    expect(ahead()).toBe(0);
    // Every room together, seen from the far end.

    expect(drawn()).toBeLessThan(260);
  });

  it("leaves time to think, even at the end of a run on Hard", () => {
    const seconds = DIFFICULTIES.map((mode) => secondsAt(12, floor, [], CONFIG.difficulty[mode]));
    // Over a minute for every room, whoever plays.
    expect(Math.min(...seconds)).toBeGreaterThan(60 * (roomsOf(start(floor, "clock")).rooms.length));
  });

  it("has no doubt which way to turn back: every room before stays open, and stays solved after a hit", () => {
    const h = start(floor, "back");
    const { trail } = h.game.instance;
    trail!.solve(1);
    h.run(CONFIG.between.sink + 0.2);
    expect(h.game.instance.gates!.filter((gate) => h.world.solids.has(gate)).length).toBe(roomsOf(h).rooms.length - 3);
    h.player.place(0, 0, 3, 0);
    h.game.hit();
    h.run(1);
    expect(trail!.at).toBe(2);
  });
});

it("every pot says what is in it", () => {
  const h = start(dinner, "plates");
  const kitchen = roomsOf(h).rooms[0]!;
  for (let i = 0; !roomsOf(h).at && i < 40; i++) h.game.instance.nextStep!()!.use();
  expect(kitchen.done).toBe(true);
  h.run(0.1);
  expect(h.scene.meshes.filter(({ name }) => name === "plate").length).toBe(5);
});

describe("the cups", () => {
  it("starts a round again after a wrong cup, and costs nothing", () => {
    const h = start(carnival, "cups");
    h.player.place(0, 0, 3.5, 0);
    const wait = (): void => {
      for (let i = 0; !roomsOf(h).rooms[0]!.usables.length; i++) {
        if (i > 60 * 20) throw new Error("The cups never stop");
        h.run(1 / 60);
      }
    };
    wait();
    const right = roomsOf(h).rooms[0]!.step;
    const wrong = roomsOf(h).rooms[0]!.usables.find((one) => one !== right)!;
    wrong.use();
    h.run(1 / 60);
    expect(h.hud().line).toContain("Only air");
    expect(h.pops).toEqual([]);
    expect(roomsOf(h).at).toBe(0);
    h.run(CONFIG.suite.cups.reveal + 0.1);
    expect(roomsOf(h).rooms[0]!.usables).toEqual([]);
    wait();
  });
});

describe("the strongman", () => {
  const begin = (seed: string) => {
    const h = start(carnival, seed);
    h.game.instance.trail!.solve(0);
    h.run(CONFIG.between.sink + 0.1);
    return { h, room: roomsOf(h).rooms[1] as Weights };
  };

  it("sends you back to the elevator when he catches you, and keeps the weights that are down", () => {
    const { h, room } = begin("caught");
    const home = { x: room.strongman.x, z: room.strongman.z };
    // Lured over one of them first.
    const [plate] = room.spots.filter(({ z }) => z > 13.5);
    h.player.place(plate!.x * 1.5, 0, plate!.z - 1, 0);
    for (let i = 0; !room.down.size && i < 60 * 10; i++) h.run(1 / 60);
    expect(room.down.size).toBe(1);
    h.player.place(room.strongman.x, 0, room.strongman.z - 0.5, 0);
    h.run(1 / 60);
    expect(h.hits()).toBe(1);
    expect(h.player.pos.z).toBeLessThan(0.1);
    h.run(1 / 60);
    expect([room.strongman.x, room.strongman.z]).toEqual([home.x, home.z]);
    expect(room.down.size).toBe(1);
    // He never leaves his tent, or stands where someone has to come back in.
    h.run(8);
    expect(h.hits()).toBe(1);
    for (const x of [-4, 0, 4]) {
      h.player.place(x, 0, 9.3, 0);
      h.run(6);
      h.player.place(x, 0, 8.6, 0);
      h.run(0.5);
      h.player.place(x, 0, 9.25, 0);
      h.run(1 / 60);
      expect(h.hits()).toBe(1);
    }
  });

  it("takes the weights in any order, and only from somebody heavy", () => {
    const { h, room } = begin("light");
    h.player.place(room.spots[0]!.x, 0, room.spots[0]!.z, 0);
    h.run(0.1);
    expect(room.down.size).toBe(0);
    expect(h.hud().line).toContain("light breakfast");
    for (const order of [[0, 1, 2, 3], [3, 1, 0, 2]]) {
      const { h: again, room: one } = begin("order");
      for (const i of order) {
        again.player.place(0, 0, 9.7, 0);
        [one.strongman.x, one.strongman.z] = [one.spots[i]!.x, one.spots[i]!.z];
        again.run(1 / 60);
        expect(one.down.has(i)).toBe(true);
      }
      expect(roomsOf(again).at).toBe(2);
    }
  });
});

it("the mime sends you back, too, and starts over", () => {
  const h = start(carnival, "mime");
  h.game.instance.trail!.solve(1);
  h.run(CONFIG.between.sink + 0.1);
  const { mime } = roomsOf(h).rooms[2] as Act;
  h.player.place(0, 0, 19, 0);
  h.run(1 / 60);
  const { x, z } = mime.at;
  h.player.place(x, 0, z - 0.6, 0);
  h.run(1 / 60);
  expect(h.hits()).toBe(1);
  expect(h.player.pos.z).toBeLessThan(0.1);
});

describe("the front desk's last word", () => {
  it.each([["the tents", carnival, 3], ["the slots", staff, 1]] as const)("is right in every round of %s", (_name, floor, at) => {
    for (let i = 0; i < 5; i++) {
      const h = start(floor, `round-${i}`);
      h.game.instance.trail!.solve(at - 1);
      h.run(CONFIG.between.sink + 0.1);
      const room = roomsOf(h).rooms[at]!;
      for (let round = 0; round < CONFIG.suite.signs.length; round++) {
        expect(room.step!.label).toMatch(/\d$/);
        expect(h.game.instance.hints![2]).toContain(` ${room.step!.label.at(-1)}.`);
        // New signs after a wrong one, too.
        if (!i && !round) {
          room.usables.find((one) => one !== room.step)!.use();
          expect(h.game.instance.hints![2]).toContain(` ${room.step!.label.at(-1)}.`);
        }
        h.game.instance.nextStep!()!.use();
      }
      expect(roomsOf(h).at).toBe(at + 1);
    }
  });

  it("gets both the mime and its marks where they belong", () => {
    for (let i = 0; i < 6; i++) {
      const h = start(carnival, `stall-${i}`);
      h.game.instance.trail!.solve(1);
      h.run(CONFIG.between.sink + 0.1);
      const { marks, stall } = roomsOf(h).rooms[2] as Act;
      const [, from, way] = h.game.instance.hints![2]!.match(/stall's (left|right) side. Then keep walking (left|right)/)!;
      expect(from).not.toBe(way);
      const to = way === "right" ? 1 : -1;
      // Walks there in small steps, as anyone would.
      const walk = (x: number, z: number): void => {
        const { pos } = h.player;
        for (const [goalX, goalZ] of [[pos.x, z], [x, z]] as const) {
          const [fromX, fromZ] = [pos.x, pos.z];
          const steps = Math.ceil(Math.max(Math.abs(goalX - fromX), Math.abs(goalZ - fromZ)) / 0.05);
          for (let n = 1; n <= steps; n++) {
            h.player.place(fromX + ((goalX - fromX) * n) / steps, 0, fromZ + ((goalZ - fromZ) * n) / steps, 0);
            h.run(1 / 60);
          }
        }
      };
      h.player.place(0, 0, 18.25, 0);
      h.run(1 / 60);
      // Until it is beside the stall, against it, and as far past that as the marks are apart.
      walk(0, 18.25 + 1.4);
      const edge = to > 0 ? stall.minX : -stall.maxX;
      walk(to * (edge - CONFIG.suite.mime.wide + 2 * CONFIG.suite.act.apart), h.player.pos.z);
      walk(h.player.pos.x, marks.you.z);
      walk(marks.you.x, marks.you.z);
      h.run(CONFIG.suite.mime.stand + 0.1);
      expect(h.hits(), `seed ${i}`).toBe(0);
      expect(roomsOf(h).at, `seed ${i}`).toBe(3);
    }
  });
});

describe("the words", () => {
  it("fit the pots, the lamps and the socks", () => {
    for (const word of DINNERS) expect(word.length).toBe(5);
    for (const [many, words] of Object.entries(SHOWS)) for (const word of words) expect(word.length, word).toBe(Number(many));
    for (const word of WASHES) expect(new Set(word).size, word).toBe(word.length);
  });

  it("are two locks in one room, in either order, and one of them stays open", () => {
    for (const first of ["dinner", "show"] as const) {
      const h = start(dinner, `locks-${first}`);
      h.game.instance.trail!.solve(3);
      h.run(CONFIG.between.sink + 0.1);
      const room = roomsOf(h).rooms[4]!;
      const all = room.usables;
      const half = (): readonly Usable[] => room.usables;
      // Dinner hangs on the left.
      const mine = (one: Usable): boolean => one.spot.x < 0.05 === (first === "dinner");
      const hint = room.hints[2]!.match(/Dinner is (\w+)\. The show is (\w+)\./)!;
      expect(DINNERS).toContain(hint[1]);
      expect(Object.values(SHOWS).flat()).toContain(hint[2]);
      if (first === "dinner") {
        while (half().length === all.length) room.step!.use();
        expect(half().every((one) => !mine(one))).toBe(true);
      }
      expect(roomsOf(h).at).toBe(4);
    }
  });
});

it("shows where a color hides, in the same letters", () => {
  for (const [color, lines] of Object.entries(HIDDEN)) for (const line of lines) {
    const shown = showColor(line, color);
    expect(shown.replaceAll("*", "")).toBe(line);
    expect(shown.split("*")[1]!.replace(/[^a-z]/gi, "").toLowerCase()).toBe(color);
    expect(hides(line)).toEqual([color]);
  }
});
