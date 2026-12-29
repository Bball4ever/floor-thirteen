import { expect, it } from "vitest";
import { SILENT, type Air } from "../../src/audio/sound";
import { CONFIG } from "../../src/config";
import { FLOORS } from "../../src/floors";
import { makeGame } from "./harness";

const real = FLOORS.filter(({ debugOnly }) => !debugOnly);

it("every floor has a tune of its own", () => {
  const tunes = real.map(({ air }) => JSON.stringify(air?.notes));
  expect(tunes).not.toContain(undefined);
  expect(new Set(tunes).size).toBe(real.length);
  for (const { id, air } of real) {
    // Short enough to be made on the way up, and long enough not to nag.
    const seconds = air!.beat * air!.beats;
    expect(seconds, id).toBeGreaterThan(6);
    expect(seconds, id).toBeLessThan(16);
    for (const [beat, note, beats] of air!.notes) {
      expect(beat, id).toBeLessThan(air!.beats);
      expect(beats, id).toBeGreaterThan(0);
      // Nothing too low for a laptop, or shrill.
      expect(Math.abs(note), id).toBeLessThan(30);
    }
  }
});

it("plays the floor's own tune, and stops it for the next one", () => {
  const heard: (Air | null)[] = [];
  const [first, second] = [real[0]!, real[1]!];
  const h = makeGame([first, second], { sound: { ...SILENT, air: (air) => void heard.push(air) } });
  h.game.jumpTo(first.id);
  expect(heard.at(-1)).toBe(first.air);
  h.game.jumpTo(second.id);
  expect(heard.at(-1)).toBe(second.air);
});

it("keeps the tunes under every sound that means something", () => {
  expect(CONFIG.audio.air).toBeLessThan(CONFIG.audio.music);
});
