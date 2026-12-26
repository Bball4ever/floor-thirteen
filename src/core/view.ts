import { CONFIG } from "../config";
import { sightBlocked, type Box, type Vec3, type World } from "./physics";
import type { Player } from "./player";

const ACROSS = 5;
const UP = 8;

/**
 * Can the player really see any part of this box right now?
 * Points are checked across its whole outline, close enough together that the view can't
 * fall between them. Only walls and furniture hide things. Other movers never do.
 */
export function canSee(player: Player, box: Box, aspect: number, world: World): boolean {
  const eye = player.eye();
  const tanUp = Math.tan(CONFIG.camera.fov / 2);
  const tanAcross = tanUp * aspect;
  const [sy, cy, sp, cp] = [Math.sin(player.yaw), Math.cos(player.yaw), Math.sin(player.pitch), Math.cos(player.pitch)];

  // A line through the middle of the box, side-on to the player.
  const mx = (box.minX + box.maxX) / 2;
  const mz = (box.minZ + box.maxZ) / 2;
  const away = Math.hypot(mx - eye.x, mz - eye.z) || 1;
  const half = (box.maxX - box.minX) / 2;
  const sideX = ((mz - eye.z) / away) * half;
  const sideZ = (-(mx - eye.x) / away) * half;

  const point: Vec3 = { x: 0, y: 0, z: 0 };
  for (let u = 0; u < UP; u++) {
    point.y = box.minY + ((box.maxY - box.minY) * (u + 0.5)) / UP;
    for (let a = 0; a < ACROSS; a++) {
      const across = (a / (ACROSS - 1)) * 2 - 1;
      point.x = mx + sideX * across;
      point.z = mz + sideZ * across;
      const dx = point.x - eye.x;
      const dy = point.y - eye.y;
      const dz = point.z - eye.z;
      const flat = dx * sy + dz * cy;
      const depth = flat * cp - dy * sp;
      if (depth <= 0.01) continue;
      if (Math.abs(dx * cy - dz * sy) > depth * tanAcross) continue;
      if (Math.abs(flat * sp + dy * cp) > depth * tanUp) continue;
      if (!sightBlocked(eye, point, world)) return true;
    }
  }
  return false;
}
