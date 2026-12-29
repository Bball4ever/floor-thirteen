import { CONFIG } from "../../../src/config";
import type { Box } from "../../../src/core/physics";
import type { Stalker } from "../../../src/entities/stalker";
import motionLights from "../../../src/floors/motion-lights.floor";
import type { FloorInstance } from "../../../src/floors/types";
import { secondsAt } from "../../../src/game/run";
import { drive, type Extra, type Plan } from "../drive";
import { makeGame } from "../harness";

export interface Door { x: number; z: number; box: Box; open: boolean }
export type Instance = FloorInstance & { doors: Door[]; shapes: { stalker: Stalker; home: { x: number; z: number } }[]; dark: boolean };
export const SECONDS = secondsAt(12, motionLights);
export const C = CONFIG.motionLights;

/** `lingers` is how long it stays put after a door has opened. */
export const play = (lingers: number) => (seed: string, spot: number, extra: Extra = {}) =>
  drive<Instance>(motionLights, { seed, spot, seconds: secondsAt(12, motionLights, extra.rules), ...extra }, (state) => {
    const { h, floor, rng } = state;
    let goAt = 0;
    return (): Plan => {
      const { x, z } = h.player.pos;
      // The board is straight ahead, and only says something to people who stop.
      const look = floor.trail!.look;
      if (look && !h.game.hasCard) return Math.hypot(look.spot.x - x, look.spot.z - z) < 5.5 ? { wait: true, turn: 0 } : { goal: { x: look.spot.x, z: look.spot.z - 4 }, avoid: undefined };
      const target = h.game.hasCard ? { x: 0, z: 0.25 } : (floor.nextStep!()?.spot ?? h.game.cardSpot);
      const avoid = (cx: number, cz: number): boolean => floor.shapes.some(({ stalker }) => Math.hypot(stalker.x - cx, stalker.z - cz) < 1);
      const wall = [8.5, 16].filter((at) => (z < at) !== (target.z < at)).sort((a, b) => Math.abs(a - z) - Math.abs(b - z))[0];
      if (wall === undefined) return { avoid };
      const door = floor.doors
        .filter((d) => d.z === wall)
        .sort((a, b) => Math.hypot(a.x - x, wall - z) + Math.hypot(a.x - target.x, wall - target.z) - Math.hypot(b.x - x, wall - z) - Math.hypot(b.x - target.x, wall - target.z))[0]!;
      const side = z < wall ? -1 : 1;
      if (door.open) {
        if (!goAt) goAt = state.time + lingers * (0.5 + rng());
        return state.time < goAt ? { wait: true } : { goal: { x: door.x, z: wall - side * 1.5 }, avoid };
      }
      goAt = 0;
      const waitAt = { x: door.x, z: wall + side * 1 };
      return Math.hypot(waitAt.x - x, waitAt.z - z) < 0.5 ? { wait: true } : { goal: waitAt, avoid };
    };
  });

export function start() {
  const h = makeGame([motionLights]);
  h.open();
  return { h, floor: h.game.instance as Instance };
}
