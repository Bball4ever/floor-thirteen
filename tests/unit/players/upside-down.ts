import { CONFIG } from "../../../src/config";
import type { GravityFlip } from "../../../src/entities/gravity-flip";
import type { FloorInstance } from "../../../src/floors/types";
import upsideDown, { LAYOUT } from "../../../src/floors/upside-down.floor";
import { secondsAt } from "../../../src/game/run";
import { drive, type Extra, type Plan } from "../drive";

export type Instance = FloorInstance & { flip: GravityFlip };
export const G = CONFIG.gravityFlip;
/** The tightest clock this floor can get on its own. */
export const SECONDS = secondsAt(12, upsideDown);

export const mark = (x: number, z: number): string =>
  LAYOUT[Math.max(0, Math.min(LAYOUT.length - 1, Math.floor(z / 2)))]![Math.max(0, Math.min(6, Math.floor(x / 2 + 3.5)))]!;
export const nearMark = (x: number, z: number, spikes: string): boolean =>
  [-0.35, 0.35].some((dx) => [-0.35, 0.35].some((dz) => mark(x + dx, z + dz) === spikes));

/** `heeds` is the chance it takes a flip warning seriously. */
export const play = (heeds: number) => (seed: string, spot: number, extra: Extra = {}) =>
  drive<Instance>(upsideDown, { seed, spot, seconds: secondsAt(12, upsideDown, extra.rules), ...extra }, ({ h, floor, rng }) => {
    let heeding = true;
    let lastLeft = 0;
    return (): Plan => {
      const { flip } = floor;
      const { x, z } = h.player.pos;
      if (flip.left > lastLeft) heeding = rng() < heeds;
      lastLeft = flip.left;
      const onFloor = flip.direction > 0;
      const deadly = onFloor ? "F" : "C";
      const through = onFloor ? [] : floor.gates!;
      const avoid = (cx: number, cz: number): boolean => cz > G.flippedAboveZ && nearMark(cx, cz, deadly);
      const step = floor.nextStep!();
      const target = h.game.hasCard ? { x: 0, z: 0.25 } : (step?.spot ?? h.game.cardSpot);
      // Wait for the ceiling. Everything at eye level can be reached from both sides.
      const otherSide = !!step && step.spot.y > 2.1 && onFloor;
      // Something has to be crossed on the other surface first: wait beside it.
      const beyond = (row: number): boolean => (z > row) !== (target.z > row);
      const blocked = otherSide || (onFloor ? beyond(14) : beyond(8));
      if ((heeding && flip.left < G.warning) || blocked) {
        // Someone who isn't listening just stands as close to the way on as they can.
        if (!heeding) return { goal: { x: target.x, z: 11 }, avoid, through, sprint: true };
        let best = target;
        let distance = Infinity;
        for (let row = 0; row < LAYOUT.length; row++) {
          for (let col = 0; col < 7; col++) {
            const pad = { x: (col - 3) * 2, z: row * 2 + 1 };
            if (LAYOUT[row]![col] !== "." || (blocked && onFloor && (pad.z > 14) !== (z > 14))) continue;
            const away = Math.hypot(pad.x - x, pad.z - z) + (blocked ? 3 * Math.abs(pad.z - 11) : 0);
            if (away < distance) [best, distance] = [{ ...pad, y: 0 }, away];
          }
        }
        return { goal: best, avoid, through, sprint: true };
      }
      return { avoid, through, sprint: true };
    };
  });
