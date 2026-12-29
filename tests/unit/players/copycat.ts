import type { Copycat } from "../../../src/entities/copycat";
import copycat from "../../../src/floors/copycat.floor";
import type { FloorInstance } from "../../../src/floors/types";
import { secondsAt } from "../../../src/game/run";
import { drive, type Extra, type Plan } from "../drive";
import { makeGame } from "../harness";

export type Instance = FloorInstance & { copy: Copycat; lock: { open: boolean }; pairs: { done: boolean; buttons: { x: number; z: number }[] }[] };
export const SECONDS = secondsAt(12, copycat);

/** `minds` keeps clear of where the copy is about to walk. Otherwise it just goes. */
export const play = (minds: boolean, sprint = false) => (seed: string, spot: number, extra: Extra = {}) =>
  drive<Instance>(copycat, { seed, spot, seconds: SECONDS, ...extra }, ({ h, floor, rng }) => {
    const wait = rng() * 0.6;
    let since = 0;
    let part = 0;
    let read = 0;
    let pair = 0;
    let button = 0;
    let stoodFor = 0;
    return (): Plan => {
      since += 0.25;
      if (floor.trail!.at === 0) return { sprint };
      // Whoever knows the copy is coming reads the next clue back in the doorway.
      if (floor.trail!.at !== part) [part, read] = [floor.trail!.at, minds ? 4 : 0];
      if ((read -= 0.25) > 0) {
        // Not through whoever is just coming from there.
        const path = floor.copy.visible ? floor.copy.path.filter((at, i) => i % 6 === 0 && at.time < floor.copy.path[0]!.time + 2.2) : [];
        return { goal: { x: 0, z: 1.8 }, sprint, avoid: (cx, cz) => path.some((at) => Math.hypot(at.x - cx, at.z - cz) < 0.95) };
      }
      if (!floor.lock.open) {
        // On one button for a moment, then on the other until the copy catches up. If that fails, once more.
        const now = floor.pairs.findIndex(({ done }) => !done);
        if (now !== pair) [pair, button, stoodFor] = [now, 0, 0];
        const { buttons } = floor.pairs[now]!;
        const at = buttons[button]!;
        if (Math.hypot(at.x - h.player.pos.x, at.z - h.player.pos.z) > 0.45) return { goal: at, sprint };
        stoodFor += 0.25;
        if (stoodFor < (button ? 4.25 : 0.5 + wait)) return { wait: true };
        button = 1 - button;
        stoodFor = 0;
        return { goal: buttons[button]!, sprint };
      }
      if (!h.game.hasCard) since = 0;
      if (since > 0 && since < wait) return { wait: true };
      const { copy } = floor;
      if (!minds || !copy.visible || !h.game.hasCard) return { sprint };
      const { x, z } = h.player.pos;
      const now = copy.path[0]!.time;
      const soon = copy.path.filter((at, i) => i % 6 === 0 && at.time < now + 2.2);
      const near = (px: number, pz: number, gap: number): boolean => soon.some((at) => Math.hypot(at.x - px, at.z - pz) < gap);
      if (!near(x, z, 1)) return { avoid: (cx, cz) => near(cx, cz, 0.95), sprint };
      // In its way: step to the nearest spot it won't walk through.
      let best = { x, z };
      let distance = Infinity;
      for (let dx = -3; dx <= 3; dx += 0.5) {
        for (let dz = -3; dz <= 3; dz += 0.5) {
          const away = Math.hypot(dx, dz);
          if (away >= distance || near(x + dx, z + dz, 1.1)) continue;
          const body = { minX: x + dx - 0.35, maxX: x + dx + 0.35, minZ: z + dz - 0.35, maxZ: z + dz + 0.35 };
          const clear = Math.abs(x + dx) < 7.6 && z + dz < 23.6 &&
            ![...h.world.solids].some((s) => s.maxY > 0.1 && s.minY < 1.7 && s.minX < body.maxX && s.maxX > body.minX && s.minZ < body.maxZ && s.maxZ > body.minZ);
          if (clear) [best, distance] = [{ x: x + dx, z: z + dz }, away];
        }
      }
      return { goal: best, sprint: true };
    };
  });

export function start() {
  const h = makeGame([copycat]);
  h.open();
  // It only gets up after the paintings.
  h.game.instance.trail!.solve(0);
  return { h, copy: (h.game.instance as Instance).copy };
}
