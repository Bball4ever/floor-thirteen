import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import { CONFIG } from "../config";
import type { Box } from "../core/physics";
import type { FloorContext } from "../floors/types";
import type { MotionSensor } from "./motion-sensor";

export interface Shutter {
  x: number;
  z: number;
  box: Box;
  mesh: Mesh;
  lamps: Mesh[];
  open: boolean;
  lift: number;
}

/** Doors that only open once it has been dark for a moment, and shut again when you leave. */
export class Shutters {
  readonly all: Shutter[];

  constructor(
    private readonly ctx: FloorContext,
    places: readonly { x: number; z: number; halfWidth: number }[],
    private readonly height: number,
  ) {
    const { scope } = ctx;
    this.all = places.map(({ x, z, halfWidth }) => {
      const box: Box = { minX: x - halfWidth, maxX: x + halfWidth, minY: 0, maxY: height, minZ: z - 0.08, maxZ: z + 0.08 };
      const mesh = scope.box("shutter", box, "#5b6670", { solid: false, moves: true });
      scope.world.solids.add(box);
      scope.onDispose(() => scope.world.solids.delete(box));
      // The lamp shows which doors are listening: red while shut, green while open.
      const lamps = [-0.22, 0.22].map((dz) =>
        scope.box("lamp", { minX: x - 0.12, maxX: x + 0.12, minY: 2.55, maxY: 2.7, minZ: z + dz - 0.03, maxZ: z + dz + 0.03 }, "#e0483a", {
          solid: false, glow: 1,
        }),
      );
      return { x, z, box, mesh, lamps, open: false, lift: 0 };
    });
  }

  /** Opens and shuts them by how still it is. A door never shuts on someone standing near it. */
  listen(sensor: MotionSensor): void {
    const c = CONFIG.motionLights;
    const { x, z } = this.ctx.player.pos;
    for (const door of this.all) {
      const away = Math.hypot(x - door.x, z - door.z);
      if (!door.open && sensor.still >= c.doorWait && away < c.doorRange) this.set(door, true);
      else if (door.open && away > c.doorRange) this.set(door, false);
    }
  }

  /** Moves the doors toward where they should be. */
  slide(dt: number): void {
    const { doorSpeed } = CONFIG.motionLights;
    for (const door of this.all) {
      const goal = door.open ? 1 : 0;
      if (door.lift === goal) continue;
      door.lift += Math.max(-dt * doorSpeed, Math.min(dt * doorSpeed, goal - door.lift));
      door.mesh.position.y = this.height / 2 + door.lift * (this.height - 0.1);
    }
  }

  /** Quietly, all at once. */
  openAll(): void {
    for (const door of this.all) if (!door.open) this.set(door, true, false);
  }

  private set(door: Shutter, open: boolean, sounds = true): void {
    const { scope, sound } = this.ctx;
    door.open = open;
    if (open) scope.world.solids.delete(door.box);
    else scope.world.solids.add(door.box);
    const paint = scope.material(open ? "#5fc26a" : "#e0483a", 1);
    for (const lamp of door.lamps) lamp.material = paint;
    if (sounds) sound.thud();
  }
}
