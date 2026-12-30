import { describe, expect, it } from "vitest";
import { CONFIG } from "../../src/config";
import { makeRng } from "../../src/core/rng";
import { FLOORS } from "../../src/floors";
import { ROOF } from "../../src/floors/roof";
import { CODE_LENGTH, makeHatches } from "../../src/puzzles/hatches";
import { makeKeepsakes } from "../../src/puzzles/keepsakes";
import { makeGame, turnTo } from "./harness";

const words = (text: string): number => text.split(/\s+/).length;
const real = FLOORS.filter(({ debugOnly, final }) => !debugOnly && !final);

/** Works the code out from what is written on the hatch, the way a player would. */
function solve(rule: readonly string[], backs: readonly number[]): number[] {
  const places = rule[0]!.match(/\d+/g)!.map(Number);
  let numbers = places.map((place) => backs[place - 1]!);
  const says = (text: string): boolean => rule.some((line) => line.startsWith(text));
  if (says("Add neighbors")) return numbers.map((n, i) => (n + numbers[(i + 1) % numbers.length]!) % 10);
  if (says("Last one first")) numbers = numbers.reverse();
  if (says("Smallest first")) numbers = numbers.sort((a, b) => a - b);
  if (says("Largest first")) numbers = numbers.sort((a, b) => b - a);
  return numbers.map((n) => n + (says("Every number is one more") ? 1 : says("Every number is one less") ? -1 : 0));
}

describe("the hatches in the elevator", () => {
  it("can always be worked out from the backs of the keepsakes they name", () => {
    const rules = new Set<string>();
    for (let i = 0; i < 300; i++) {
      const keepsakes = makeKeepsakes(makeRng(`k-${i}`), real);
      const hatches = makeHatches(makeRng(`h-${i}`), keepsakes);
      expect(hatches.length).toBe(3);
      for (const { rule, code } of hatches) {
        expect(solve(rule, keepsakes.map(({ number }) => number))).toEqual(code);
        expect(code.length).toBe(CODE_LENGTH);
        expect(code.every((digit) => Number.isInteger(digit) && digit >= 0 && digit <= 9)).toBe(true);
        for (const line of rule) {
          expect(words(line), line).toBeLessThan(15);
          rules.add(line);
        }
      }
    }
    expect(rules.size).toBe(3 + 4 + 2 + 2);
  });

  const ride = (cleared: number, seed = "hatch") => {
    const h = makeGame(FLOORS, { seed, ending: ROOF });
    h.game.cleared = cleared;
    (h.game as unknown as { board(): void }).board();
    /** Looks at something from the middle of the elevator and presses the key. */
    const press = (label: string): void => {
      const usable = h.game.cabin.usables.find((one) => one.label === label);
      if (!usable) throw new Error(`Nothing says "${label}"`);
      for (const [x, z] of [[0, -1.6], [-0.4, -1.9], [0.4, -1.7], [-0.5, -1.4]] as const) {
        h.player.place(x, 0, z, 0);
        turnTo(h.player, usable.spot.x, usable.spot.y, usable.spot.z);
        h.run(1 / 60);
        if (h.hud().prompt === label) return h.run(1 / 60, {}, true);
      }
      throw new Error(`Nobody can reach "${label}"`);
    };
    return { h, press, cabin: h.game.cabin };
  };

  it("every key says its own number, even on the way to a floor full of fake cards", () => {
    let fakes = 0;
    for (let cleared = 1; cleared < 13; cleared++) {
      const { h, cabin } = ride(cleared);
      if (h.game.instance.decoys) fakes++;
      for (const key of cabin.usables.filter(({ label }) => label.startsWith("Press "))) {
        for (const [x, z] of [[0, -1.6], [-0.6, -1.6], [-0.6, -1.4]] as const) {
          h.player.place(x, 0, z, 0);
          turnTo(h.player, key.spot.x, key.spot.y, key.spot.z);
          expect(h.game.canUse(key), `${h.game.floor.name}, ${key.label} from ${x}, ${z}`).toBe(true);
        }
      }
    }
    expect(fakes).toBeGreaterThan(2);
  });

  it("are solved on the way up, one after another, and the elevator waits", () => {
    const { h, press, cabin } = ride(9);
    const { keepsakes } = h.game;
    for (let which = 0; which < 3; which++) {
      const { from, code, rule } = cabin.next!;
      for (const i of from) {
        press(`Turn over the ${keepsakes[i]!.name}`);
        expect(h.hud().line).toContain(String(keepsakes[i]!.number));
      }
      h.player.place(-0.5, 0, -1.6, -Math.PI / 2);
      h.run(1 / 60);
      expect(h.hud().notebook!.lines).toEqual(rule);
      for (const digit of code) press(`Press ${digit}`);
      expect(cabin.opened).toBe(which + 1);
      expect(words(h.hud().line)).toBeLessThan(15);
      expect(h.game.phase).toBe("ride");
    }
    expect([cabin.flashlight, cabin.screwdriver, cabin.button]).toEqual([true, true, true]);
    // Only the button. The hatches kept all nine keepsakes, and the keypad has done its job.
    expect(cabin.usables.length).toBe(1);
    h.run(CONFIG.elevator.patience + CONFIG.elevator.doorSeconds + 0.5);
    expect(h.game.phase).not.toBe("ride");
  });

  it("say no to a wrong code, and later backs can't be read without the tools", () => {
    const { h, press, cabin } = ride(9);
    const { keepsakes } = h.game;
    const wrong = [...cabin.next!.code];
    wrong[2] = (wrong[2]! + 1) % 10;
    for (const digit of wrong) press(`Press ${digit}`);
    expect(cabin.opened).toBe(0);
    for (const i of [3, 8]) {
      press(`Turn over the ${keepsakes[i]!.name}`);
      expect(h.hud().line).not.toMatch(/\d/);
      expect(words(h.hud().line)).toBeLessThan(15);
    }
    for (const digit of cabin.next!.code) press(`Press ${digit}`);
    expect(cabin.opened).toBe(1);
    // It kept the three it asked for, and nothing else.
    expect(cabin.kept).toEqual(keepsakes.slice(3, 9));
  });

  it("don't open for a lucky guess before you have what they keep", () => {
    const { h, press, cabin } = ride(2);
    for (const digit of cabin.next!.code) press(`Press ${digit}`);
    expect(cabin.opened).toBe(0);
    expect(h.hud().line).toContain("don't have yet");
    expect(words(h.hud().line)).toBeLessThan(15);
    expect(cabin.kept.length).toBe(2);
  });

  it("every keepsake and every key can be reached, and only what you have can be turned over", () => {
    const { press, cabin } = ride(12);
    for (const { label } of cabin.usables) press(label);
    expect(ride(2).cabin.usables.filter(({ label }) => label.startsWith("Turn")).length).toBe(2);
  });

  it("start over with a new run, and survive a saved one", () => {
    const { h, cabin } = ride(4);
    for (const digit of cabin.next!.code) cabin.usables.find(({ label }) => label === `Press ${digit}`)!.use();
    // Kept right away, so closing the page on this floor loses nothing.
    const saved = h.saves.at(-1)!;
    expect(saved.opened).toBe(1);
    h.game.startRun("again");
    expect(h.game.cabin.opened).toBe(0);
    h.game.resume(saved);
    expect(h.game.cabin.opened).toBe(1);
    expect(h.game.cleared).toBe(4);
  });
});
