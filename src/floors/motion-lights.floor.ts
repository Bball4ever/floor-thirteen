import type { Box } from "../core/physics";
import { CONFIG } from "../config";
import { buildFigure } from "../entities/figure";
import { Stalker } from "../entities/stalker";
import { buildShell } from "./kit";
import type { FloorDef } from "./types";

const HEIGHT = 3;
/** Shelving as minX, maxX, minZ, maxZ. */
const SHELVES = [
  [-6.5, -5.5, 2.5, 6.5],
  [-2.5, -1.5, 4, 7],
  [2, 3, 3, 6.5],
  [6, 7, 2.5, 6],
  [-7.5, -3, 11.5, 12.5],
  [-0.5, 0.5, 10.5, 14],
  [3.5, 7.5, 12, 13],
  [-7, -6, 19, 23],
  [-3, 1, 20, 21],
  [4, 5, 18.5, 22.5],
] as const;

/** Two walls across the room. Each has two doors that only open for stillness. */
const WALLS = [
  { z: 8.5, doors: [-4.75, 4.75] },
  { z: 16, doors: [-7.25, 1.75] },
] as const;
const DOOR_HALF = 0.9;

const CARD_SPOTS = [
  [-8.5, 21],
  [-4.5, 24.5],
  [0.5, 23.5],
  [7.5, 23.5],
  [7.5, 18.5],
] as const;

const HOMES = [
  { x: 9, z: 15 },
  { x: 9.3, z: 25.3 },
];

const motionLights: FloorDef = {
  id: "motion-lights",
  number: 5,
  name: "Motion Lights",
  riddle: "Rest, and you'll be in the dark.",
  accent: "#e5c44c",
  allows: ["mannequins", "copycat"],
  build(ctx) {
    const { scope, player, sound } = ctx;
    const { world } = scope;
    const c = CONFIG.motionLights;
    const bounds = { minX: -10, maxX: 10, maxZ: 26 };
    buildShell(scope, bounds, HEIGHT, { floor: "#6d675d", wall: "#a89878", ceiling: "#8e8674" });
    const slab = (name: string, minX: number, maxX: number, minZ: number, maxZ: number, maxY: number, color: string) =>
      scope.box(name, { minX, maxX, minY: 0, maxY, minZ, maxZ }, color);
    for (const [minX, maxX, minZ, maxZ] of SHELVES) slab("shelf", minX, maxX, minZ, maxZ, 2.3, "#7c5a3c");

    const doors = WALLS.flatMap(({ z, doors: places }) => {
      let from: number = bounds.minX;
      for (const x of places) {
        slab("wall", from, x - DOOR_HALF, z - 0.15, z + 0.15, HEIGHT, "#a89878");
        from = x + DOOR_HALF;
      }
      slab("wall", from, bounds.maxX, z - 0.15, z + 0.15, HEIGHT, "#a89878");
      return places.map((x) => {
        const box: Box = { minX: x - DOOR_HALF, maxX: x + DOOR_HALF, minY: 0, maxY: HEIGHT, minZ: z - 0.08, maxZ: z + 0.08 };
        const mesh = scope.box("shutter", box, "#5b6670", { solid: false, moves: true });
        world.solids.add(box);
        scope.onDispose(() => world.solids.delete(box));
        // The lamp shows which doors are listening: red while shut, green while open.
        const lamps = [-0.22, 0.22].map((dz) =>
          scope.box("lamp", { minX: x - 0.12, maxX: x + 0.12, minY: 2.55, maxY: 2.7, minZ: z + dz - 0.03, maxZ: z + dz + 0.03 }, "#e0483a", {
            solid: false, glow: 1,
          }),
        );
        return { x, z, box, mesh, lamps, open: false, lift: 0 };
      });
    });
    const red = scope.material("#e0483a", 1);
    const green = scope.material("#5fc26a", 1);

    const cardSpots = CARD_SPOTS.map(([x, z]) => {
      slab("crate", x - 0.35, x + 0.35, z - 0.35, z + 0.35, 1.05, "#8a6a48");
      return { x, y: 1.3, z };
    });

    const shapes = HOMES.map((home) => {
      const mesh = buildFigure(scope, "shape", "#1a1714", { eyes: "#d8d2a0" });
      const stalker = new Stalker(ctx, bounds, mesh, { ...c, ignores: doors.map((door) => door.box) });
      stalker.place(home.x, home.z);
      return { stalker, home };
    });

    const trail: { time: number; x: number; z: number }[] = [];
    let time = 0;
    let light = 1;
    let still = 0;
    const setDoor = (door: (typeof doors)[number], open: boolean): void => {
      door.open = open;
      if (open) world.solids.delete(door.box);
      else world.solids.add(door.box);
      for (const lamp of door.lamps) lamp.material = open ? green : red;
      sound.thud();
    };
    const state = {
      bounds,
      height: HEIGHT,
      cardSpots,
      gates: doors.map((door) => door.box),
      doors,
      shapes,
      /** True while the lights are off. */
      dark: false,
      update(dt: number) {
        time += dt;
        const { x, z } = player.pos;
        trail.push({ time, x, z });
        while (trail[1] && trail[1].time <= time - c.window) trail.shift();
        // Everyone arrives moving, so the lights start on.
        const moving = time < c.window || trail.some((at) => Math.hypot(x - at.x, z - at.z) > c.distance);
        state.dark = !moving;
        still = moving ? 0 : still + dt;
        light = Math.max(c.dark, Math.min(1, light + (moving ? dt : -dt) / c.fadeSeconds));
        ctx.setLight(light, true);

        for (const door of doors) {
          const away = Math.hypot(x - door.x, z - door.z);
          if (!door.open && still >= c.doorWait && away < c.doorRange) setDoor(door, true);
          else if (door.open && away > c.doorRange) setDoor(door, false);
          const goal = door.open ? 1 : 0;
          door.lift += Math.max(-dt * c.doorSpeed, Math.min(dt * c.doorSpeed, goal - door.lift));
          door.mesh.position.y = HEIGHT / 2 + door.lift * (HEIGHT - 0.1);
        }

        if (!ctx.canBeHit()) return;
        // They only walk in the dark, but walking into one hurts either way.
        for (const { stalker } of shapes) {
          if (state.dark) stalker.chase(dt);
          stalker.warn();
          if (stalker.touching() && ctx.hit()) return;
        }
      },
      onHit() {
        trail.length = 0;
        time = still = 0;
        for (const { stalker, home } of shapes) stalker.place(home.x, home.z);
      },
    };
    return state;
  },
};

export default motionLights;
