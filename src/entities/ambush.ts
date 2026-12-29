import { CONFIG } from "../config";
import type { NavGrid } from "../core/nav";
import { sightBlocked } from "../core/physics";
import type { FloorContext } from "../floors/types";

/**
 * Makes every place the player can see now longer to cross, so whoever is hunting them comes around behind.
 * With `reach`, it circles them at that distance instead, seen or not, until it is behind them.
 */
export function avoidTheirEyes({ player, scope, aspect }: FloorContext, nav: NavGrid, cost: Uint8Array, sneakCost: number, reach = 0): void {
  const eye = player.eye();
  const sin = Math.sin(player.yaw);
  const cos = Math.cos(player.yaw);
  const tan = Math.tan(CONFIG.camera.fov / 2) * aspect();
  for (let cell = 0; cell < cost.length; cell++) {
    cost[cell] = 1;
    if (!nav.free[cell]) continue;
    const { x, z } = nav.center(cell);
    const ahead = (x - eye.x) * sin + (z - eye.z) * cos;
    const across = Math.abs((x - eye.x) * cos - (z - eye.z) * sin);
    if (reach ? ahead > -across * 0.5 && Math.hypot(ahead, across) < reach : ahead > 0 && across < ahead * tan && !sightBlocked(eye, { x, y: eye.y, z }, scope.world)) cost[cell] = sneakCost;
  }
}
