import { expect, it } from "vitest";
import { airLoudness, SILENT, type Air } from "../../src/audio/sound";
import { CONFIG } from "../../src/config";
import { FLOORS } from "../../src/floors";
import { LOBBY } from "../../src/floors/lobby";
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

it("has no tune in the lobby", () => {
  const heard: (Air | null)[] = [];
  const h = makeGame([real[0]!], { lobby: LOBBY, sound: { ...SILENT, air: (air) => void heard.push(air) } });
  h.game.jumpTo(real[0]!.id);
  expect(heard.at(-1)).toBe(real[0]!.air);
  h.game.startRun("quiet", true);
  expect(heard.at(-1)).toBe(null);
});

it("makes way for a warning, long before anything is close", () => {
  const { hum, air, airGoneBy } = CONFIG.audio;
  expect(airLoudness(hum, 0)).toBe(air);
  expect(airLoudness(hum, airGoneBy / 2)).toBeCloseTo(air / 2);
  expect(airLoudness(hum, airGoneBy)).toBe(0);
  expect(airLoudness(hum, 1)).toBe(0);
  // Warnings run from 0 to 1.
  expect(airGoneBy).toBeLessThanOrEqual(0.3);
  // And never inside the elevator, where the hum stops.
  expect(airLoudness(0, 0)).toBe(0);
});
