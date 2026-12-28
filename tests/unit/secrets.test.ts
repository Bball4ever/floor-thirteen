import { describe, expect, it } from "vitest";
import { CONFIG } from "../../src/config";
import { FLOORS } from "../../src/floors";
import { ROOF } from "../../src/floors/roof";
import type { Secrets } from "../../src/floors/secrets";
import type { Usable } from "../../src/floors/types";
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
const face = (h: ReturnType<typeof makeGame>, one: Secrets["all"][number], key = 0): void => {
  const { spot, usables } = one;
  h.player.place(spot.x - Math.sin(spot.facing) * CONFIG.secrets.stand, 0, spot.z - Math.cos(spot.facing) * CONFIG.secrets.stand, 0);
  const at = usables[key]!.spot;
  turnTo(h.player, at.x, at.y, at.z);
};
/** Finds one, or answers a safe correctly. */
const solve = (secrets: Secrets, { kind, usables }: Secrets["all"][number]): void =>
  (kind === "safe" ? usables.find(({ label }) => label === `Answer ${secrets.teaser!.answer}`)! : usables[0]!).use();

describe("what the last guest hid", () => {
  it("is short, and starts once its tool can be had", () => {
    for (const line of [...INK, ...STASH.map(({ line }) => line)]) expect(words(line), line).toBeLessThan(15);
    const all = Array.from({ length: 13 }, (_, i) => hidingOn(i + 1));
    expect(all.flat().filter((kind) => kind === "ink" || kind === "panel").length).toBe(HIDDEN);
    expect(all.every((kinds) => kinds.includes("safe") && kinds.includes("cat"))).toBe(true);
    expect(all.slice(0, 3).flat()).not.toContain("ink");
    expect(all.slice(0, 6).flat()).not.toContain("panel");
  });

  it.each(["a", "b", "c", "d", "e", "f"])("can be reached and used on every floor of run %s", (seed) => {
    for (let cleared = 0; cleared < 13; cleared++) {
      const h = at(cleared, seed);
      const where = `${h.game.floor.name}, floor ${cleared + 1}`;
      const { all } = hidden(h.game)!;
      expect(all.map(({ kind }) => kind), where).toEqual(hidingOn(cleared + 1));
      for (const one of all) {
        one.usables.forEach((usable, key) => {
          face(h, one, key);
          expect(h.game.canUse(usable), `${where}: ${one.kind} at ${one.spot.x}, ${one.spot.z}, ${usable.label}`).toBe(true);
        });
        const before = h.game.timer.left;
        solve(hidden(h.game)!, one);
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
    for (const { spot, usables } of hidden(h.game)!.all) {
      const usable: Usable = usables[0]!;
      for (const far of [0.8, 1.2, 1.6]) {
        h.player.place(spot.x - Math.sin(spot.facing) * far, 0, spot.z - Math.cos(spot.facing) * far, 0);
        turnTo(h.player, usable.spot.x, usable.spot.y, usable.spot.z);
        expect(h.game.canUse(usable), `${far} away`).toBe(true);
      }
    }
  });

  it("a safe can be read while looking at it, takes one answer, and five of them earn something", () => {
    const h = at(0, "safe", 0);
    for (let cleared = 0; cleared < 6; cleared++) {
      h.game.cleared = cleared;
      (h.game as unknown as { board(): void }).board();
      h.open();
      const secrets = hidden(h.game)!;
      const safe = secrets.all.find(({ kind }) => kind === "safe")!;
      face(h, safe);
      h.run(1 / 60);
      expect(h.hud().notebook!.lines).toEqual([secrets.teaser!.question]);
      if (cleared === 2) safe.usables.find(({ label }) => label !== `Answer ${secrets.teaser!.answer}`)!.use();
      else solve(secrets, safe);
      expect(secrets.usables.filter(({ label }) => label.startsWith("Answer"))).toEqual([]);
      h.run(1 / 60);
      expect(words(h.hud().line)).toBeLessThan(15);
      expect(h.game.gifts).toEqual(cleared < 5 ? [] : ["door-stop"]);
    }
    expect(h.game.finds.safe).toBe(5);
    expect(h.pops.length).toBe(5);
  });

  it("everything hidden is cleaned up with its floor", () => {
    const h = at(9, "tidy", 3);
    const board = (): void => (h.game as unknown as { board(): void }).board();
    // Boarding shuts the doors, which are solid.
    board();
    const clean = h.census();
    for (let i = 0; i < 3; i++) board();
    expect(h.census()).toEqual(clean);
    for (const { usables } of hidden(h.game)!.all) usables[0]!.use();
    h.game.jumpTo(h.game.floor.id);
    const jumped = h.census();
    h.game.jumpTo(h.game.floor.id);
    expect(h.census()).toEqual(jumped);
    expect(jumped.meshes).toBeLessThan(clean.meshes);
  });

  it("needs the right tool", () => {
    const h = at(7, "tools", 0);
    for (const { kind, usables } of hidden(h.game)!.all) if (kind === "ink" || kind === "panel") usables[0]!.use();
    expect(h.pops).toEqual([]);
    expect(h.game.saved.found).toEqual([]);
    expect(hidden(h.game)!.usables.length).toBe(2 + 4 + 1);
  });

  it("counts once, even after losing the floor, and tells its story in order", () => {
    const h = at(5, "again");
    const again = (cleared: number) => {
      h.game.cleared = cleared;
      (h.game as unknown as { board(): void }).board();
    };
    hidden(h.game)!.all[0]!.usables[0]!.use();
    h.run(1 / 60);
    expect(h.hud().line).toBe(INK[0]);
    again(5);
    expect(hidden(h.game)!.all.map(({ kind }) => kind)).toEqual(["safe", "cat"]);
    again(9);
    hidden(h.game)!.all[0]!.usables[0]!.use();
    h.run(1 / 60);
    expect(h.hud().line).toBe(INK[1]);
    expect(h.game.finds).toEqual({ ink: 2, panel: 0, safe: 0, cat: 0 });
    const { saved } = h.game;
    h.game.startRun("new");
    expect(h.game.finds).toEqual({ ink: 0, panel: 0, safe: 0, cat: 0 });
    h.game.resume(saved);
    expect(h.game.finds.ink).toBe(2);
  });
});
