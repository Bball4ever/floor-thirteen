import { describe, expect, it } from "vitest";
import { CONFIG } from "../../src/config";
import { FLOORS } from "../../src/floors";
import { ROOF } from "../../src/floors/roof";
import type { Secrets } from "../../src/floors/secrets";
import type { Game } from "../../src/game/game";
import { HIDDEN, hidingOn, INK, STASH } from "../../src/puzzles/story";
import { makeGame, turnTo } from "./harness";

const words = (text: string): number => text.split(/\s+/).length;
const hidden = (game: Game): Secrets | null => (game as unknown as { secrets: Secrets | null }).secrets;

const at = (cleared: number, seed: string, opened = 3) => {
  const h = makeGame(FLOORS, { seed, ending: ROOF });
  h.game.cabin.restore(opened);
  h.game.cleared = cleared;
  (h.game as unknown as { board(): void }).board();
  h.open();
  return h;
};
/** Stands in front of one and looks at it. */
const face = (h: ReturnType<typeof makeGame>, one: Secrets["all"][number]): void => {
  const { spot, usable } = one;
  h.player.place(spot.x - Math.sin(spot.facing) * CONFIG.secrets.stand, 0, spot.z - Math.cos(spot.facing) * CONFIG.secrets.stand, 0);
  turnTo(h.player, usable.spot.x, usable.spot.y, usable.spot.z);
};

describe("what the last guest hid", () => {
  it("is short, and starts once its tool can be had", () => {
    for (const line of [...INK, ...STASH.map(({ line }) => line)]) expect(words(line), line).toBeLessThan(15);
    const all = Array.from({ length: 13 }, (_, i) => hidingOn(i + 1));
    expect(all.flat().length).toBe(HIDDEN);
    expect(all.slice(0, 3).flat()).toEqual([]);
    expect(all.slice(0, 6).flat()).not.toContain("panel");
  });

  it.each(["a", "b", "c", "d", "e", "f"])("can be reached and used on every floor of run %s", (seed) => {
    for (let cleared = 3; cleared < 13; cleared++) {
      const h = at(cleared, seed);
      const where = `${h.game.floor.name}, floor ${cleared + 1}`;
      const { all } = hidden(h.game)!;
      expect(all.map(({ kind }) => kind), where).toEqual(hidingOn(cleared + 1));
      for (const one of all) {
        face(h, one);
        expect(h.game.canUse(one.usable), `${where}: ${one.kind} at ${one.spot.x}, ${one.spot.z}`).toBe(true);
        const before = h.game.timer.left;
        one.usable.use();
        expect(h.game.timer.left).toBe(before + CONFIG.secrets[one.kind]);
      }
      expect(hidden(h.game)!.usables).toEqual([]);
    }
  });

  it("wins over whatever else is ahead, from every square of a chessboard", () => {
    const h = at(8, "b");
    h.game.run[8] = { ...h.game.run[8]!, floor: FLOORS.find(({ id }) => id === "chess-club")!, rules: [] };
    (h.game as unknown as { board(): void }).board();
    h.open();
    for (const { spot, usable } of hidden(h.game)!.all) {
      for (const far of [0.8, 1.2, 1.6]) {
        h.player.place(spot.x - Math.sin(spot.facing) * far, 0, spot.z - Math.cos(spot.facing) * far, 0);
        turnTo(h.player, usable.spot.x, usable.spot.y, usable.spot.z);
        expect(h.game.canUse(usable), `${far} away`).toBe(true);
      }
    }
  });

  it("needs the right tool", () => {
    const h = at(7, "tools", 0);
    for (const { usable } of hidden(h.game)!.all) usable.use();
    expect(h.pops).toEqual([]);
    expect(h.game.saved.found).toEqual([]);
    expect(hidden(h.game)!.usables.length).toBe(2);
  });

  it("counts once, even after losing the floor, and tells its story in order", () => {
    const h = at(5, "again");
    const again = (cleared: number) => {
      h.game.cleared = cleared;
      (h.game as unknown as { board(): void }).board();
    };
    hidden(h.game)!.all[0]!.usable.use();
    h.run(1 / 60);
    expect(h.hud().line).toBe(INK[0]);
    again(5);
    expect(hidden(h.game)).toBeNull();
    again(9);
    hidden(h.game)!.all[0]!.usable.use();
    h.run(1 / 60);
    expect(h.hud().line).toBe(INK[1]);
    expect(h.game.finds).toEqual({ ink: 2, panel: 0 });
    const { saved } = h.game;
    h.game.startRun("new");
    expect(h.game.finds).toEqual({ ink: 0, panel: 0 });
    h.game.resume(saved);
    expect(h.game.finds.ink).toBe(2);
  });
});
