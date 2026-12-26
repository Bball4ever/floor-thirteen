import { CONFIG } from "../../src/config";
import { overlaps } from "../../src/core/physics";
import type { Copycat } from "../../src/entities/copycat";
import type { Mannequins } from "../../src/entities/mannequins";
import type { Plan } from "./drive";
import type { Harness } from "./harness";

/** The added rules, or everything on Floor 13, which brings its own. */
function extras({ game }: Harness): readonly unknown[] {
  return game.floor.final ? [game.instance] : game.live;
}

/** What a sensible player does about stacked rules, on top of however they play the floor itself. */
export function withInstincts(h: Harness, plan: Plan): Plan {
  const copy = extras(h).map((rule) => (rule as { copy?: Copycat }).copy).find(Boolean);
  return copy ? makeWay(h, copy, plan) : plan;
}

/** Keeps out of the way of a copy that repeats your steps. */
function makeWay(h: Harness, copy: Copycat, plan: Plan): Plan {
  if (!copy.visible) return plan;
  const { player, world, game } = h;
  const { x, z } = player.pos;
  const now = copy.path[0]!.time;
  const soon = copy.path.filter((at, i) => i % 6 === 0 && at.time < now + 2.2);
  const near = (px: number, pz: number, gap: number): boolean => soon.some((at) => Math.hypot(at.x - px, at.z - pz) < gap);
  const avoid = (cx: number, cz: number): boolean => near(cx, cz, 0.95) || (plan.avoid?.(cx, cz) ?? false);
  if (!near(x, z, 1)) return { ...plan, avoid };
  let best = { x, z };
  let distance = Infinity;
  const { bounds } = game.instance;
  for (let dx = -3; dx <= 3; dx += 0.5) {
    for (let dz = -3; dz <= 3; dz += 0.5) {
      const [px, pz] = [x + dx, z + dz];
      const away = Math.hypot(dx, dz);
      if (away >= distance || near(px, pz, 1.1) || plan.avoid?.(px, pz)) continue;
      if (px < bounds.minX + 0.4 || px > bounds.maxX - 0.4 || pz < 0.4 || pz > bounds.maxZ - 0.4) continue;
      const box = player.box();
      const body = { ...box, minX: px - 0.35, maxX: px + 0.35, minZ: pz - 0.35, maxZ: pz + 0.35, minY: box.minY + 0.1 };
      if ([...world.solids].some((solid) => overlaps(body, solid))) continue;
      [best, distance] = [{ x: px, z: pz }, away];
    }
  }
  return { ...plan, goal: best, avoid: plan.avoid, wait: false };
}

/** Which way to look to hold back mannequins, or null when none is close enough to worry about. */
export function watchFor(h: Harness, heading: number): number | null {
  const crowd = extras(h).map((rule) => (rule as { crowd?: Mannequins }).crowd).find(Boolean);
  if (!crowd?.here) return null;
  const { x, z } = h.player.pos;
  if (Math.hypot(x, z) < CONFIG.mannequins.doorRadius) return null;
  const close = crowd.all
    .map((one) => ({ yaw: Math.atan2(one.x - x, one.z - z), distance: Math.hypot(one.x - x, one.z - z) }))
    .filter((one) => one.distance < 6)
    .sort((a, b) => a.distance - b.distance);
  if (!close.length) return null;
  // Looks between the closest one and wherever they're going, as far as the screen is wide.
  const first = close[0]!;
  const off = wrap(heading - first.yaw);
  return first.yaw + Math.max(-0.55, Math.min(0.55, off));
}

function wrap(angle: number): number {
  return Math.atan2(Math.sin(angle), Math.cos(angle));
}
