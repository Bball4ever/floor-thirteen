import { expect, it } from "vitest";
import { FLOORS } from "../../src/floors";
import type { FloorInstance, Usable } from "../../src/floors/types";
import type { ClueHunt } from "../../src/puzzles/clue-hunt";
import { makeGame } from "./harness";

const real = FLOORS.filter(({ debugOnly }) => !debugOnly);
type Room = FloorInstance & Record<string, unknown>;

/** Every hunt for notes in a room, whatever it is called there. */
const hunts = (room: Room): ClueHunt[] =>
  [room.hunt, room.timeHunt, ...((room.hunts as unknown[]) ?? [])].filter((one): one is ClueHunt => !!one && typeof one === "object" && "places" in one);

/** Everything on offer that isn't a hiding place. */
const offered = (room: Room): string[] => {
  const hiding = new Set<Usable>(hunts(room).flatMap(({ places }) => places.map(({ usable }) => usable)));
  return (room.usables ?? []).filter((usable) => !hiding.has(usable)).map(({ label }) => label).sort();
};

it.each(real.map((floor) => [floor.name, floor] as const))("%s offers the same things before and after its notes are found", (_name, floor) => {
  for (let i = 0; i < 6; i++) {
    const h = makeGame([floor], { seed: `gate-${i}` });
    const room = h.game.instance as Room;
    const before = offered(room);
    const out = room.outOfReach?.();
    for (const hunt of hunts(room)) for (const { usable } of hunt.places) usable.use();
    expect(hunts(room).every(({ done }) => done)).toBe(true);
    expect(offered(room)).toEqual(before);
    // The puzzle itself still keeps the card locked up.
    expect(room.outOfReach?.()).toBe(out);
  }
});
