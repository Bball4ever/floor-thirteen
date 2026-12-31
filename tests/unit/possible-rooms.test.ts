import { describe, expect, it } from "vitest";
import type { Armor } from "../../src/entities/armor";
import { mimic, type Mime, type Spot } from "../../src/entities/mime";
import { CONFIG } from "../../src/config";
import { IDLE } from "../../src/core/player";
import { FLOORS } from "../../src/floors";
import type { Chamber } from "../../src/floors/chambers";
import { LOBBY } from "../../src/floors/lobby";
import type { FloorDef, Usable } from "../../src/floors/types";
import { POSSIBLE } from "../../src/possible";
import { NOT_THE_GAME } from "../../src/possible/parts";
import { makeGame, turnTo, type Harness } from "./harness";

const visit = (floor: FloorDef, seed: string) => {
  const h = makeGame(FLOORS, { seed, lobby: LOBBY });
  h.game.visit(floor, seed);
  return h;
};
type Rooms = { rooms: readonly Chamber[]; at: number };
const roomsOf = (h: Harness): Rooms => h.game.instance as unknown as Rooms;
/** Everything the notebook and the riddle would say right now. */
const written = (h: Harness): string[] => {
  const { clue, notebook } = h.game.instance;
  return [clue!, notebook!.title!, notebook!.heading, ...notebook!.lines];
};

/** Walks the armor over its plates: always stands just past the next one, on the far side of it. */
function lure(h: Harness, room: { armor: Armor; spots: readonly Spot[]; pressed: number; done: boolean }): void {
  const { player } = h;
  for (let i = 0; !room.done; i++) {
    if (i > 60 * 120) throw new Error(`The armor never got to plate ${room.pressed}`);
    const { armor, spots } = room;
    const plate = spots[room.pressed]!;
    const [dx, dz] = [plate.x - armor.x, plate.z - armor.z];
    const far = Math.hypot(dx, dz) || 1;
    let to = { x: plate.x + (dx / far) * 1.5, z: plate.z + (dz / far) * 1.5 };
    // Around it, not through it.
    const [px, pz] = [player.pos.x - armor.x, player.pos.z - armor.z];
    const [goal, now] = [Math.atan2(to.x - armor.x, to.z - armor.z), Math.atan2(px, pz)];
    const turn = Math.atan2(Math.sin(goal - now), Math.cos(goal - now));
    if (Math.abs(turn) > 0.5) {
      const angle = now + Math.sign(turn) * 0.6;
      const wide = Math.max(2.2, Math.min(3, Math.hypot(px, pz)));
      const minZ = armor.z < 9 ? 2.6 : 9.6;
      to = { x: Math.max(-4.6, Math.min(4.6, armor.x + Math.sin(angle) * wide)), z: Math.max(minZ, Math.min(minZ < 9 ? 8.6 : 17.6, armor.z + Math.cos(angle) * wide)) };
    }
    turnTo(player, to.x, 1.6, to.z);
    const there = Math.hypot(to.x - player.pos.x, to.z - player.pos.z) < 0.1;
    h.run(1 / 60, there ? {} : { forward: 1 });
  }
}

/** Finds a way to both marks by trying every step, then walks it. */
function perform(h: Harness, room: { mime: Mime; marks: { you: Spot; mime: Spot }; done: boolean }, stall: readonly { minX: number; maxX: number; minY: number; maxY: number; minZ: number; maxZ: number }[], middle: number): void {
  const { mime, marks } = room;
  const { player } = h;
  const { mark, wide, reach } = CONFIG.possible.mime;
  const deep = 9;
  const yard = { minX: -5, maxX: 5, minZ: middle < deep ? 1.6 : middle - deep / 2 + 0.2, maxZ: middle + deep / 2 - 0.2 };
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
      const you = mimic(now.you, dx, dz, yard, stall, 0.3);
      const it = mimic(now.it, you.x - now.you.x, now.you.z - you.z, yard, stall, wide);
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
  expect(room.done).toBe(true);
}

/** Plays a whole room. Returns how many things were pressed. */
function solve(h: Harness, each: () => void = () => {}): number {
  const { game, player } = h;
  const place = roomsOf(h);
  let pressed = 0;
  for (let i = 0; place.at < place.rooms.length; i++) {
    if (i > 3000) throw new Error(`Stuck: ${game.instance.clue}`);
    const room = place.rooms[place.at]!;
    const { at } = place;
    if ("armor" in room) {
      player.place(0, 0, at * 9 + 1, 0);
      lure(h, room as never);
    } else if ("mime" in room) {
      player.place(0, 0, at ? 9.25 : 1.65, 0);
      h.run(1 / 60);
      const solids = [...h.world.solids].filter((box) => box.maxY > 1 && box.maxY < 1.2 && box.minZ > at * 9 && box.maxZ < at * 9 + 9);
      perform(h, room as never, solids, (at + 0.5) * 9);
    } else if (room.walk) {
      player.place(room.walk.x, 0, room.walk.z, 0);
      h.run(1 / 60);
    } else {
      game.instance.nextStep!()!.use();
      pressed++;
    }
    h.run(1 / 60);
    if (place.at !== at) {
      each();
      h.run(CONFIG.between.sink + 0.1);
    }
  }
  return pressed;
}

it("are eight rooms, and none of them is ever part of a run", () => {
  expect(POSSIBLE.map(({ name }) => name)).toEqual(["Kitchen", "Theater", "Greenhouse", "Mail Room", "Museum at Night", "Laundry Room", "Carnival", "Clock Tower"]);
  for (const { id } of POSSIBLE) expect(FLOORS.some((floor) => floor.id === id)).toBe(false);
  expect(NOT_THE_GAME.split(" ").length).toBeLessThan(15);
});

describe.each(POSSIBLE.map((room) => [room.name, room] as const))("%s", (name, room) => {
  it("can be solved from the elevator to the card, whatever the seed", () => {
    for (let seed = 0; seed < 5; seed++) {
      const h = visit(room, `${name}-${seed}`);
      expect(h.game.phase).toBe("floor");
      h.run(CONFIG.floor.safeStart);
      expect(h.game.instance.outOfReach!()).not.toBe("");
      solve(h);
      expect(h.game.instance.outOfReach!()).toBe("");
      const { x, z } = h.game.cardSpot;
      h.player.place(x, 0, z - 1.1, 0);
      turnTo(h.player, x, h.game.cardSpot.y, z);
      h.run(1 / 60, {}, true);
      expect(h.game.hasCard).toBe(true);
      // The walk home is free: the armor and the mime are done for the night.
      const hits = h.hits();
      h.player.place(0, 0, 1, Math.PI);
      h.run(3);
      expect(h.hits()).toBe(hits);
    }
  });

  it("has everything within reach, with nothing in the way", () => {
    const h = visit(room, `${name}-reach`);
    const { player, world } = h;
    const place = roomsOf(h);
    const check = (usable: Usable): boolean => {
      const { x, y, z } = usable.spot;
      for (const out of [1, 1.3, 1.6]) for (let turn = 0; turn < 16; turn++) {
        const at = { x: x + Math.sin((turn * Math.PI) / 8) * out, z: z + Math.cos((turn * Math.PI) / 8) * out };
        const box = { minX: at.x - 0.3, maxX: at.x + 0.3, minY: 0.05, maxY: 1.7, minZ: at.z - 0.3, maxZ: at.z + 0.3 };
        if (Math.abs(at.x) > 4.7 || at.z < 0.3 || at.z > h.game.instance.bounds.maxZ - 0.3) continue;
        if ([...world.solids].some((one) => box.minX < one.maxX && box.maxX > one.minX && box.minY < one.maxY && box.maxY > one.minY && box.minZ < one.maxZ && box.maxZ > one.minZ)) continue;
        player.place(at.x, 0, at.z, 0);
        turnTo(player, x, y, z);
        if (h.game.canUse(usable)) return true;
      }
      return false;
    };
    const look = (): void => {
      if (place.at < place.rooms.length) for (const usable of h.game.instance.usables!) expect(check(usable), `${h.game.instance.clue} ${usable.label} at ${JSON.stringify(usable.spot)}`).toBe(true);
    };
    look();
    solve(h, () => {
      h.run(CONFIG.between.sink + 0.1);
      look();
    });
  });

  it("says everything in short lines, and only what fits in the notebook", () => {
    const h = visit(room, `${name}-words`);
    const lines = [...written(h), ...room.riddle.split("\n")];
    const say = (): void => {
      if (roomsOf(h).at < roomsOf(h).rooms.length) lines.push(...written(h));
      lines.push(h.hud().line);
    };
    solve(h, say);
    lines.push(h.game.instance.clue!);
    for (const line of lines) expect(line.split(" ").length, line).toBeLessThan(15);
  });

  it("can be left at any time, counts for nothing, and leaves nothing behind", () => {
    const h = makeGame(FLOORS, { seed: "real", lobby: LOBBY });
    h.game.startRun("real", true);
    const before = h.census();
    const saves = h.saves.length;
    h.game.visit(room, "look");
    h.run(0.2);
    expect(h.hud().canLeave).toBe(true);
    expect(h.game.lift).toBe(null);
    const press = (skip: boolean): void => h.game.tick(1 / 60, { intent: IDLE, interact: false, skip });
    press(true);
    expect(h.game.phase).toBe("floor");
    press(true);
    expect(h.game.phase).toBe("closing");
    h.run(CONFIG.elevator.doorSeconds + 0.1);
    expect(h.game.phase).toBe("won");
    expect([h.saves.length, h.counted(), h.practiced(), h.won()]).toEqual([saves, 0, 0, 0]);
    h.game.startRun("real", true);
    expect(h.game.floor.id).toBe("lobby");
    expect(h.census()).toEqual(before);
  });
});

describe("behind the walls", () => {
  it.each(POSSIBLE.map((room) => [room.name, room] as const))("nothing in the %s is drawn before its wall goes down, and all of it after", (_, room) => {
    const h = visit(room, "walls");
    h.open();
    h.run(1 / 60);
    const { rooms } = roomsOf(h);
    const drawn = (): number => h.scene.meshes.filter((mesh) => mesh.isEnabled() && mesh.isVisible).length;
    const ahead = (): number => h.scene.meshes.filter((mesh) => !mesh.isVisible && mesh.name !== "guest").length;
    expect(ahead()).toBeGreaterThan(0);
    // No heavier than the floors of the real game.
    expect(drawn()).toBeLessThan(175);
    for (const one of rooms.slice(0, -1)) {
      Object.defineProperty(one, "done", { get: () => true });
      h.run(1 / 60);
    }
    expect(ahead()).toBe(0);
  });
});

describe("on paper", () => {
  it("names every stop of the tour, so nobody has to guess what a picture is", () => {
    for (let i = 0; i < 20; i++) {
      const [, tour, plaque] = roomsOf(visit(POSSIBLE.find((room) => room.name === "Museum at Night")!, `stops-${i}`)).rooms;
      const stops = tour!.notebook.lines[0]!;
      expect(stops.match(/the /g)!.length).toBe(4);
      expect(plaque!.notebook.lines).toContain(stops);
      for (const line of tour!.notebook.lines.slice(1)) for (const [, name] of line.matchAll(/the (\w+)(?=[.,]| and| sometime)/g)) if (name !== "other") expect(stops).toContain(name);
    }
  });

  it("lets the debug menu go to a real floor in the middle of a visit", () => {
    const h = visit(POSSIBLE[0]!, "jump");
    h.game.jumpTo("wet-floor");
    expect(h.game.floor.id).toBe("wet-floor");
  });
});

describe("what hunts you in there", () => {
  it.each(["Museum at Night", "Carnival"])("puts you back by the elevator in the %s, and takes nothing", (name) => {
    const h = visit(POSSIBLE.find((room) => room.name === name)!, "caught");
    h.run(CONFIG.floor.safeStart + 0.1);
    expect(h.hits()).toBe(0);
    const room = roomsOf(h).rooms[0] as unknown as { armor?: Armor; mime?: Mime };
    const where = (): Spot => room.armor ?? room.mime!.at;
    h.player.place(0, 0, 2.5, 0);
    h.run(1 / 60);
    const home = { x: where().x, z: where().z };
    h.player.place(home.x, 0, home.z - 0.6, 0);
    h.run(1 / 60);
    expect(h.hits()).toBe(1);
    expect(h.player.pos.z).toBeLessThan(0.1);
    expect(h.pops).toEqual([]);
    h.run(1 / 60);
    expect(where().z).toBeCloseTo(home.z, 0);
    // It never waits by the door.
    h.run(8);
    expect(h.hits()).toBe(1);
  });

  it("is too heavy for a guest to replace", () => {
    const h = visit(POSSIBLE.find((room) => room.name === "Museum at Night")!, "light");
    const room = roomsOf(h).rooms[0] as unknown as { spots: readonly Spot[]; pressed: number; armor: Armor };
    h.player.place(room.spots[0]!.x, 0, room.spots[0]!.z, 0);
    h.run(0.1);
    expect(room.pressed).toBe(0);
    expect(h.hud().line).toContain("light breakfast");
  });
});
