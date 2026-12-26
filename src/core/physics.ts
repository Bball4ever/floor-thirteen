/** Plain box physics with no engine code, so it runs the same in tests and in the game. */
export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface Box {
  minX: number;
  minY: number;
  minZ: number;
  maxX: number;
  maxY: number;
  maxZ: number;
}

const EPS = 1e-4;

export class World {
  /** Walls and furniture. These also block sight. */
  readonly solids = new Set<Box>();
  /** Things that move. They block walking but never sight. */
  readonly movers = new Set<Box>();
}

export function overlaps(a: Box, b: Box, grow = 0): boolean {
  return (
    a.minX - grow < b.maxX - EPS &&
    a.maxX + grow > b.minX + EPS &&
    a.minY < b.maxY - EPS &&
    a.maxY > b.minY + EPS &&
    a.minZ - grow < b.maxZ - EPS &&
    a.maxZ + grow > b.minZ + EPS
  );
}

const AXES = {
  x: ["minX", "maxX", "minY", "maxY", "minZ", "maxZ"],
  y: ["minY", "maxY", "minX", "maxX", "minZ", "maxZ"],
  z: ["minZ", "maxZ", "minX", "maxX", "minY", "maxY"],
} as const;

/**
 * How far `body` can really travel along one axis. The whole path is checked, so
 * speed can't tunnel through walls. A box already overlapping the body is ignored,
 * so nothing can ever hold the player in place.
 */
export function sweep(body: Box, axis: "x" | "y" | "z", delta: number, world: World): number {
  const [lo, hi, aLo, aHi, bLo, bHi] = AXES[axis];
  let allowed = delta;
  for (const group of [world.solids, world.movers]) {
    for (const box of group) {
      if (body[aLo] >= box[aHi] - EPS || body[aHi] <= box[aLo] + EPS) continue;
      if (body[bLo] >= box[bHi] - EPS || body[bHi] <= box[bLo] + EPS) continue;
      if (delta > 0 && box[lo] >= body[hi] - EPS) allowed = Math.min(allowed, Math.max(0, box[lo] - body[hi]));
      if (delta < 0 && box[hi] <= body[lo] + EPS) allowed = Math.max(allowed, Math.min(0, box[hi] - body[lo]));
    }
  }
  return allowed;
}

/** True if a wall or piece of furniture sits between two points. */
export function sightBlocked(from: Vec3, to: Vec3, world: World, ignore?: Box): boolean {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const dz = to.z - from.z;
  for (const box of world.solids) {
    if (box === ignore) continue;
    let near = 0;
    let far = 1;
    const slab = (origin: number, dir: number, min: number, max: number): boolean => {
      if (Math.abs(dir) < 1e-9) return origin > min && origin < max;
      const a = (min - origin) / dir;
      const b = (max - origin) / dir;
      near = Math.max(near, Math.min(a, b));
      far = Math.min(far, Math.max(a, b));
      return near < far;
    };
    if (
      slab(from.x, dx, box.minX, box.maxX) &&
      slab(from.y, dy, box.minY, box.maxY) &&
      slab(from.z, dz, box.minZ, box.maxZ)
    ) {
      return true;
    }
  }
  return false;
}
