import { describe, expect, it } from "vitest";
import { FLOORS } from "../../src/floors";
import type { Usable } from "../../src/floors/types";
import { makeGame, turnTo } from "./harness";

describe("the kitchen in Dinner Theater", () => {
  it("lets you take something back out of a pot, and not from the empty table", () => {
    const h = makeGame(FLOORS.filter(({ id }) => id === "dinner-theater"), { seed: "pots" });
    h.open();
    const named = (start: string): Usable => h.game.instance.usables!.find(({ label }) => label.startsWith(start))!;
    /** Stands in front of a place, looks at it, and says what the key would do. */
    const facing = ({ x, y, z }: Usable["spot"]): string => {
      h.player.place(x - Math.sign(x), 0, z, 0);
      turnTo(h.player, x, y, z);
      h.run(1 / 60);
      return h.hud().prompt;
    };
    const first = named("Pick up");
    const { label, spot: table } = first;
    expect(facing(table)).toContain(label);
    h.run(1 / 60, {}, true);
    const pot = named("Put the").spot;
    expect(facing(pot)).toContain("Put the");
    h.run(1 / 60, {}, true);
    expect(facing(table)).toBe("");
    expect(facing(pot)).toContain(label);
    h.run(1 / 60, {}, true);
    expect(h.game.instance.carrying).not.toBe(null);
    expect(facing(pot)).toContain("Put the");
  });
});
