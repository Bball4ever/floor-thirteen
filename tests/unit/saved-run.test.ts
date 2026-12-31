import { describe, expect, it, vi } from "vitest";
import { CONFIG } from "../../src/config";
import { FLOORS } from "../../src/floors";
import { ROOF } from "../../src/floors/roof";
import { LOBBY } from "../../src/floors/lobby";
import { parseRun, RunStore, type SavedRun } from "../../src/game/saved-run";
import { makeGame, openGate, type Harness } from "./harness";

const clear = (h: Harness): void => {
  h.open();
  while (!h.game.hasCard) h.game.takeCard();
  h.run(1.5);
};
/** What is built: floor, clock, keycard, order and mystery. */
const look = ({ game }: Harness) => [game.floor.id, game.timer.left, game.cardSpot, game.riddle, game.run.map((stop) => [stop.floor.id, stop.seconds, !!stop.skipped]), game.mystery, game.cleared, game.losses, game.mode];
const latest = (h: Harness): SavedRun => parseRun(JSON.stringify(h.saves.at(-1)))!;

describe("a saved run", () => {
  it("comes back exactly as it was left, floor, clock and all", () => {
    const h = makeGame(FLOORS, { seed: "keep", difficulty: "hard", ending: ROOF });
    for (let i = 0; i < 3; i++) clear(h);
    // Whatever difficulty is picked on the title now, an old run keeps its own.
    const other = makeGame(FLOORS, { seed: "other", ending: ROOF });
    expect(other.game.resume(latest(h))).toBe(true);
    expect(look(other)).toEqual(look(h));
    expect(other.game.cleared).toBe(3);
  });

  it("remembers a loss, so closing the page is no way out of one", () => {
    const h = makeGame(FLOORS, { seed: "keep", difficulty: "hard", ending: ROOF });
    for (let i = 0; i < 3; i++) clear(h);
    h.open();
    h.game.timer.reset(0.05);
    h.run(0.2);
    expect(h.game.phase).toBe("lost");
    const other = makeGame(FLOORS, { seed: "other", ending: ROOF });
    other.game.resume(latest(h));
    h.run(2);
    h.game.retry();
    expect(look(other)).toEqual(look(h));
    expect([other.game.cleared, other.game.losses]).toEqual([2, 1]);
  });

  it("remembers perks that are used up, and floors that were skipped", () => {
    const perks = ["wrong-floor", "door-stop"] as const;
    const h = makeGame(FLOORS, { seed: "perks", perks, difficulty: "hard", ending: ROOF });
    clear(h);
    h.open();
    h.run(1 / 60, {}, false, 60, true);
    h.run(1.5);
    h.open();
    h.game.timer.reset(0.05);
    h.run(0.2);
    expect(h.game.phase).toBe("floor");
    const save = latest(h);
    expect([save.cleared, save.skipped, [...save.spent].sort()]).toEqual([2, [1], ["door-stop", "wrong-floor"]]);
    const other = makeGame(FLOORS, { seed: "other", perks, ending: ROOF });
    other.game.resume(save);
    expect(other.game.done).toBe(1);
    other.open();
    expect(other.game.canSkip()).toBe(false);
    other.game.timer.reset(0.05);
    other.run(0.2);
    expect(other.game.phase).toBe("lost");
    // Losing goes back past the floor that was skipped.
    expect(other.game.retryAt).toBe(0);
  });

  it("survives losing on the floor right after a skipped one", () => {
    const h = makeGame(FLOORS, { seed: "perks", perks: ["wrong-floor"], difficulty: "normal", ending: ROOF });
    for (let i = 0; i < 2; i++) clear(h);
    h.open();
    h.run(1 / 60, {}, false, 60, true);
    h.run(1.5);
    h.open();
    h.game.timer.reset(0.05);
    h.run(0.2);
    expect(h.game.phase).toBe("lost");
    // Back past the skipped third floor, to the second.
    expect(latest(h)).toMatchObject({ cleared: 1, skipped: [2], losses: 1 });
    const other = makeGame(FLOORS, { seed: "other", ending: ROOF });
    expect(other.game.resume(latest(h))).toBe(true);
    clear(other);
    expect(other.game.cleared).toBe(3);
  });

  it("only uses up Wrong Floor once the floor is really skipped", () => {
    const h = makeGame(FLOORS, { seed: "perks", perks: ["wrong-floor"], ending: ROOF });
    clear(h);
    h.open();
    h.run(1 / 60, {}, false, 60, true);
    expect(h.game.phase).toBe("closing");
    expect(h.game.canSkip()).toBe(false);
    expect(latest(h)).toMatchObject({ cleared: 1, skipped: [], spent: [] });
    h.run(1.5);
    expect(latest(h)).toMatchObject({ cleared: 2, skipped: [1], spent: ["wrong-floor"] });
  });

  it("keeps the clock where it was, however often it is put away", () => {
    const h = makeGame(FLOORS, { seed: "keep", ending: ROOF });
    clear(h);
    h.open();
    h.run(5);
    const { left } = h.game.timer;
    h.game.remember();
    expect(latest(h).clock).toBeCloseTo(left);
    const other = makeGame(FLOORS, { seed: "other", ending: ROOF });
    other.game.resume(latest(h));
    expect(other.game.timer.left).toBeCloseTo(left);
    // Put away again before the doors open.
    other.run(1);
    other.game.remember();
    expect(latest(other).clock).toBeCloseTo(left);
    // A look at the floor between doesn't fill it up either.
    const inside = other.game as unknown as { detour: boolean; board(): void; leave(phase: string): void };
    inside.detour = true;
    inside.board();
    other.open();
    expect(latest(other).clock).toBeCloseTo(left);
    inside.leave("closing");
    other.run(1.5);
    expect(other.game.timer.left).toBeCloseTo(left);
    other.open();
    other.run(1);
    expect(other.game.timer.left).toBeLessThan(left);
    // The next floor starts with a clock of its own.
    clear(other);
    expect(latest(other).clock).toBeUndefined();
    expect(other.game.timer.left).toBe(other.game.run[2]!.seconds);
  });

  it("offers no second go at the elevator's puzzle after the floor has begun", () => {
    const at = CONFIG.lift.rides[0];
    const h = makeGame(FLOORS, { seed: "keep", ending: ROOF });
    while (h.game.cleared < at) clear(h);
    const lift = (one: Harness) => (one.game as unknown as { lift: unknown }).lift;
    expect(lift(h)).not.toBe(null);
    h.open();
    h.game.remember();
    const other = makeGame(FLOORS, { seed: "other", ending: ROOF });
    other.game.resume(latest(h));
    expect(lift(other)).toBe(null);
  });

  it("never pays the same bonus seconds twice", () => {
    const floors = FLOORS.filter(({ id }) => id === "dinner-theater");
    const h = makeGame(floors, { seed: "keep", ending: ROOF });
    // A room of a suite, solved the way the Master key does it.
    const room = (one: Harness): number => {
      const before = one.game.timer.left;
      const { trail } = one.game.instance;
      const at = trail!.at;
      while (trail!.at === at) {
        trail!.unlock(one.player);
        one.run(1 / 60);
      }
      return Math.round(one.game.timer.left - before) + 0;
    };
    h.open();
    expect(room(h)).toBe(CONFIG.suite.reward);
    // A save from the first floor is never kept, but it holds the same things.
    const other = makeGame(floors, { seed: "other", ending: ROOF });
    other.game.resume(h.game.saved);
    other.open();
    expect(room(other)).toBe(0);
    expect(other.game.saved.bonuses).toBe(1);
    expect(room(other)).toBe(CONFIG.suite.reward);
    expect(other.game.saved.bonuses).toBe(2);
  });

  it("gives Wrong Floor back when it is put away mid-skip", () => {
    const h = makeGame(FLOORS, { seed: "perks", perks: ["wrong-floor"], ending: ROOF });
    clear(h);
    h.open();
    h.run(1 / 60, {}, false, 60, true);
    h.game.remember();
    expect(latest(h)).toMatchObject({ cleared: 1, skipped: [], spent: [] });
  });

  it("is not made again once the run is won", () => {
    const h = makeGame(FLOORS, { seed: "keep", ending: ROOF });
    h.game.cleared = h.game.run.length;
    (h.game as unknown as { board(): void }).board();
    h.open();
    openGate(h);
    h.player.place(0, 0, (h.game.instance.exit ?? CONFIG.roof.edge) + 0.1, 0);
    h.run(1 / 60);
    expect(h.game.phase).toBe("won");
    const { length } = h.saves;
    h.game.remember();
    expect(h.saves.length).toBe(length);
  });

  it("can wait on the roof", () => {
    const h = makeGame(FLOORS, { seed: "keep", ending: ROOF });
    const save = { ...latest(h) ?? h.saves[0]!, cleared: h.game.run.length };
    expect(h.game.resume(parseRun(JSON.stringify(save))!)).toBe(true);
    expect(h.game.floor.id).toBe("roof");
  });

  it("starts over when a new version would plan another run", () => {
    const h = makeGame(FLOORS, { seed: "keep", ending: ROOF });
    clear(h);
    const save = latest(h);
    expect(h.game.resume({ ...save, floors: [...save.floors].reverse() })).toBe(false);
    expect(h.game.cleared).toBe(0);
  });

  it("is never made in the lobby, or after the debug menu added floors", () => {
    const h = makeGame(FLOORS, { lobby: LOBBY, ending: ROOF });
    const before = h.saves.length;
    h.game.startRun("new", true);
    expect(h.saves.length).toBe(before);
    h.player.place(0, 0, -1.6, 0);
    clear(h);
    expect(h.saves.length).toBe(before + 1);
    expect(h.saves.at(-1)!.cleared).toBe(0);
    clear(h);
    expect(h.saves.length).toBe(before + 2);
    h.game.jumpTo("copycat");
    clear(h);
    expect(h.saves.length).toBe(before + 2);
  });

  it("is ignored when it's broken or makes no sense", () => {
    const good: SavedRun = { seed: "a", difficulty: "easy", cleared: 2, losses: 1, skipped: [0], spent: ["coffee"], gifts: ["good-shoes"], opened: 2, found: ["ink-4"], metGuest: true, masterKey: 0, floors: ["x", "y", "z"] };
    expect(parseRun(JSON.stringify(good))).toEqual(good);
    expect(parseRun(JSON.stringify({ ...good, spent: ["coffee", "wings"] }))!.spent).toEqual(["coffee"]);
    // Saved before the lobby gave anything away.
    expect(parseRun(JSON.stringify({ ...good, gifts: undefined, opened: undefined, found: undefined, metGuest: undefined }))!).toMatchObject({ gifts: [], opened: 0, found: [], metGuest: false });
    expect(parseRun(JSON.stringify({ ...good, found: ["ink-4", "ink-4", "ink-1", "panel-7", 3, "junk"] }))!.found).toEqual(["ink-4", "panel-7"]);
    for (const clock of [0, -3, "9", null]) expect(parseRun(JSON.stringify({ ...good, clock }))).toEqual(good);
    expect(parseRun(JSON.stringify({ ...good, clock: 12.5 }))!.clock).toBe(12.5);
    const bad = [{ seed: "" }, { seed: 4 }, { difficulty: "brutal" }, { cleared: 0 }, { cleared: 4 }, { cleared: 1.5 }, { losses: -1 }, { skipped: [2] }, { skipped: [3] }, { skipped: [-1] }, { skipped: null }, { spent: 3 }, { floors: "xyz" }, { floors: [1, 2, 3] }];
    for (const wrong of bad) expect(parseRun(JSON.stringify({ ...good, ...wrong })), JSON.stringify(wrong)).toBe(null);
    for (const text of [null, "", "{", "[]", "7", "null"]) expect(parseRun(text)).toBe(null);
  });

  it("is only replaced once a new run has cleared a floor", () => {
    const kept = new Map<string, string>();
    vi.stubGlobal("localStorage", { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => kept.set(key, value), removeItem: (key: string) => kept.delete(key) });
    const store = new RunStore();
    const old: SavedRun = { seed: "old", difficulty: "easy", cleared: 2, losses: 0, skipped: [], spent: [], gifts: [], opened: 0, found: [], metGuest: false, masterKey: 0, floors: ["x", "y", "z"] };
    store.keep(old);
    store.keep({ ...old, seed: "new", cleared: 0 });
    expect(new RunStore().value).toEqual(old);
    store.keep({ ...old, seed: "new", cleared: 1 });
    expect(new RunStore().value!.seed).toBe("new");
    store.keep({ ...old, seed: "new", cleared: 0, losses: 1 });
    expect(new RunStore().value).toBe(null);
    vi.unstubAllGlobals();
  });
});
