import { expect, it } from "vitest";
import store from "../../src/floors/department-store.floor";
import type { FloorDef } from "../../src/floors/types";
import { Things } from "../../src/puzzles/things";
import { makeGame, turnTo } from "./harness";

const AT = [{ x: -2, y: 1, z: 5 }, { x: 0, y: 1, z: 5 }, { x: 2, y: 1, z: 5 }];
const SLOTS = [{ x: -1, y: 1, z: 8 }, { x: 1, y: 1, z: 8 }];

/** An empty room with three things and two places to put them. */
function room() {
  let things!: Things;
  const floor: FloorDef = {
    ...store, id: "room",
    build(ctx) {
      ctx.scope.solid({ minX: -10, maxX: 10, minY: -1, maxY: 0, minZ: 0, maxZ: 12 });
      things = new Things(ctx, (["egg", "comb", "teddy"] as const).map((picture, i) => ({ picture, home: AT[i]! })), SLOTS);
      return {
        bounds: { minX: -10, maxX: 10, maxZ: 12 }, height: 3, cardSpots: [{ x: 9, y: 1.3, z: 11 }], update() {},
        get usables() { return things.usables; },
        get carrying() { return things.carrying; },
      };
    },
  };
  const h = makeGame([floor]);
  h.open();
  const press = (spot: { x: number; y: number; z: number }): string => {
    h.player.place(spot.x, 0, spot.z - 1.1, 0);
    h.run(1 / 60);
    turnTo(h.player, spot.x, spot.y, spot.z);
    h.run(1 / 60);
    const { prompt } = h.hud();
    h.run(1 / 60, {}, true);
    return prompt;
  };
  return { h, press, things: () => things };
}

it("carries one thing at a time, and nothing is ever lost", () => {
  const { h, press, things } = room();
  expect(h.hud().carrying).toBe(null);
  expect(press(AT[0]!)).toBe("Pick up the egg");
  expect(h.hud().carrying).toBe("egg");
  expect(things().find("egg").mesh.isEnabled()).toBe(false);
  // Swapping sends the first one home.
  expect(press(AT[1]!)).toBe("Pick up the comb");
  expect(h.hud().carrying).toBe("comb");
  expect(things().find("egg").at).toEqual(AT[0]);
  expect(press(SLOTS[0]!)).toBe("Put the comb here");
  expect(h.hud().carrying).toBe(null);
  // A full place swaps too.
  press(AT[2]!);
  expect(press(SLOTS[0]!)).toBe("Put the teddy bear here");
  expect(things().find("comb").at).toEqual(AT[1]);
  expect(things().holds(["teddy", "egg"])).toBe(false);
  // And what was put down can be taken back.
  expect(press(SLOTS[0]!)).toBe("Pick up the teddy bear");
  expect(things().slots[0]!.thing).toBe(null);
  things().letGo();
  while (things().stepToward(["egg", "teddy"])) press(things().stepToward(["egg", "teddy"])!.spot);
  expect(things().holds(["egg", "teddy"])).toBe(true);
  things().clear();
  expect(things().all.map(({ at }) => at)).toEqual(AT);
  // Another visit starts with empty hands.
  press(AT[0]!);
  h.game.jumpTo("room");
  h.open();
  h.run(1 / 60);
  expect(h.hud().carrying).toBe(null);
});
