import { expect, it } from "vitest";
import { CONFIG } from "../../src/config";
import { NIGHT_ROOF, ROOF, sayGoodbye } from "../../src/floors/roof";
import { PLAQUES } from "../../src/game/game";
import { CAT, TOTALS, type Finds } from "../../src/puzzles/story";

const NONE: Finds = { ink: 0, panel: 0, safe: 0, cat: 0, half: 0 };
const words = (text: string): number => text.split(/\s+/).length;
const by = (floor: typeof ROOF, metGuest: boolean, finds: Partial<Finds> = {}, named = false) =>
  sayGoodbye({ guest: "NORMA", metGuest, finds: { ...NONE, ...finds } }, floor.farewell!, named);

it("a plain ending stays plain, by day and by night", () => {
  expect(by(ROOF, false)).toEqual(ROOF.farewell);
  expect(by(NIGHT_ROOF, false)).toEqual(NIGHT_ROOF.farewell);
});

it("everything the run found out changes the goodbye", () => {
  expect(by(ROOF, true).title).toBe("Two guests checked out");
  expect(by(ROOF, true).text).toContain("Norma");
  expect(by(ROOF, false, {}, true).text).toContain("The manager waves.");
  expect(by(ROOF, false, { cat: CONFIG.roof.catComes - 1 }).text).not.toContain("cat");
  expect(by(ROOF, false, { cat: CONFIG.roof.catComes }).text).toContain("The cat came too.");
});

it("only the whole story gets the best ending", () => {
  const all = { ink: TOTALS.ink, panel: TOTALS.panel };
  for (const floor of [ROOF, NIGHT_ROOF]) {
    expect(by(floor, true, all).title).toBe("Nobody left behind");
    expect(by(floor, false, all).title).toBe(floor.farewell!.title);
    expect(by(floor, true, { ...all, ink: TOTALS.ink - 1 }).title).not.toBe("Nobody left behind");
  }
});

it("finishing every half-done puzzle brings the last guest along, met or not", () => {
  for (const floor of [ROOF, NIGHT_ROOF]) {
    expect(by(floor, false, { half: TOTALS.half })).toEqual(by(floor, true));
    expect(by(floor, false, { half: TOTALS.half - 1 })).toEqual(floor.farewell);
  }
});

it("every cat line and every plaque is short, and no two are the same", () => {
  for (const lines of [CAT, PLAQUES]) {
    expect(new Set(lines).size).toBe(lines.length);
    for (const line of lines) expect(words(line), line).toBeLessThan(15);
  }
  expect(CAT.length).toBe(CONFIG.run.floors + 1);
});
