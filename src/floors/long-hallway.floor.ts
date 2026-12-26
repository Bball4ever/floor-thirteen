import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import { CONFIG } from "../config";
import type { Paint } from "../core/paint";
import { TextPanel } from "../core/text-panel";
import { ELEVATOR_FRONT } from "./kit";
import type { FloorDef } from "./types";

const LAMP = "#f2dc9b";
const HALF = 1.75;
const HEIGHT = 2.8;
/** Where the hallway opens into the last room. */
const END = 32;
const ROOM = { halfWidth: 4, to: 38 };
/** The pattern on the walls repeats this often, so it can slide by without anyone noticing. */
const REPEAT = 4;

const SIGNS = ["ALMOST THERE", "KEEP YOUR EYES\nON THE ELEVATOR", "YOU'VE COME SO FAR.\nLOOK HOW FAR.", "THE END IS\nBEHIND YOU"] as const;

const longHallway: FloorDef = {
  id: "long-hallway",
  number: 10,
  name: "The Long Hallway",
  riddle: "To get ahead, look where you've been.",
  accent: "#8c3f4f",
  allows: ["mannequins", "bad-lights"],
  build(ctx) {
    const { scope, player } = ctx;
    const c = CONFIG.hallway;
    const bounds = { minX: -ROOM.halfWidth, maxX: ROOM.halfWidth, maxZ: ROOM.to };
    const colors = { floor: "#7a3b3f", wall: "#d8c39a", ceiling: "#e9dfc6", trim: "#5b2e2a" };
    const T = 0.2;
    // The carpet and ceiling stay plain. A pattern on them would show that the hallway is sliding.
    const paint: Paint = { pattern: "paneling", accent: "#8c3f4f", height: HEIGHT };
    const wall = (minX: number, maxX: number, minZ: number, maxZ: number, minY = 0, maxY = HEIGHT, color = colors.wall) =>
      scope.box("shell", { minX, maxX, minY, maxY, minZ, maxZ }, color, color === colors.wall ? { paint } : {});
    wall(-ROOM.halfWidth, ROOM.halfWidth, 0, ROOM.to, -T, 0, colors.floor);
    wall(-ROOM.halfWidth, ROOM.halfWidth, 0, ROOM.to, HEIGHT, HEIGHT + T, colors.ceiling);
    for (const side of [-1, 1]) {
      const along = (from: number, to: number, minZ: number, maxZ: number, minY = 0): void =>
        void wall(Math.min(from * side, to * side), Math.max(from * side, to * side), minZ, maxZ, minY);
      // Thick enough to fill the space beside the hallway.
      along(HALF, ROOM.halfWidth, -T, END);
      along(ROOM.halfWidth, ROOM.halfWidth + T, END, ROOM.to);
      if (HALF > ELEVATOR_FRONT.halfWidth) along(ELEVATOR_FRONT.halfWidth, HALF, -T, 0);
    }
    wall(-ELEVATOR_FRONT.halfWidth, ELEVATOR_FRONT.halfWidth, -T, 0, ELEVATOR_FRONT.height);
    wall(-ROOM.halfWidth, ROOM.halfWidth, ROOM.to, ROOM.to + T);

    // Everything that slides: hotel doors, lamps and stripes on the carpet.
    const sliding: { mesh: Mesh; z: number }[] = [];
    const slide = (name: string, minX: number, maxX: number, minY: number, maxY: number, z: number, depth: number, color: string, glow = 0): void => {
      const mesh = scope.box(name, { minX, maxX, minY, maxY, minZ: z - depth / 2, maxZ: z + depth / 2 }, color, { solid: false, glow, moves: true });
      sliding.push({ mesh, z });
    };
    // One extra at the far end, so there is never a gap.
    for (let z = c.from; z < c.to; z += REPEAT) {
      for (const side of [-1, 1]) {
        const face = side * HALF;
        const near = (depth: number): [number, number] => (side < 0 ? [face, face + depth] : [face - depth, face]);
        slide("hall-door", ...near(0.04), 0, 2.1, z + 1, 1, "#6e3a2a");
        slide("knob", ...near(0.1), 0.95, 1.05, z + 1.35, 0.08, "#d9a441");
        slide("lamp", ...near(0.14), 1.75, 2.05, z + 3, 0.2, LAMP, 0.8);
      }
      slide("stripe", -HALF, HALF, 0, 0.01, z + 2, 0.5, "#a35a4c");
    }
    scope.dimWithRoom(LAMP, 0.8);
    // Plain frames at both ends hide where the sliding part meets the rest.
    for (const z of [c.from, c.to]) {
      for (const side of [-1, 1]) {
        const x = side * (HALF - 0.08);
        scope.box("frame", { minX: x - 0.08, maxX: x + 0.08, minY: 0, maxY: HEIGHT, minZ: z - 0.55, maxZ: z + 0.55 }, colors.trim, { solid: false });
      }
      scope.box("frame", { minX: -HALF, maxX: HALF, minY: HEIGHT - 0.2, maxY: HEIGHT, minZ: z - 0.55, maxZ: z + 0.55 }, colors.trim, { solid: false });
    }
    const span = Math.ceil((c.to - c.from) / REPEAT) * REPEAT;

    // Signs stand still at both ends of the stretch, where they can be read.
    const signs: [number, number, number, string][] = [
      [-1, 3.2, 0, SIGNS[0]],
      [1, 5, 0, SIGNS[1]],
      [-1, 28.5, 0, SIGNS[2]],
      [1, 30, 0, SIGNS[3]],
    ];
    signs.forEach(([side, z, , text], i) => {
      new TextPanel(scope, `sign-${i}`, {
        width: 1.5, height: 0.7, at: { x: side * (HALF - 0.02), y: 1.6, z }, facing: (side * Math.PI) / 2, size: 0.17, background: "#f2ead2",
      }).set(text, "#4a2a2a");
    });

    const cardSpots = [[-2.8, 36.5], [0, 37], [2.8, 36.5], [2.8, 33.5]].map(([x, z]) => {
      scope.box("table", { minX: x! - 0.35, maxX: x! + 0.35, minY: 0, maxY: 1.05, minZ: z! - 0.35, maxZ: z! + 0.35 }, "#6e3a2a");
      return { x: x!, y: 1.3, z: z! };
    });

    let lastZ = player.pos.z;
    let slid = 0;
    return {
      bounds,
      height: HEIGHT,
      cardSpots,
      // Only in the far room. In the hall you can't look where you're going.
      roam: (_x: number, z: number) => z > c.to + 3,
      update() {
        const { pos, yaw } = player;
        const moved = pos.z - lastZ;
        const inside = (z: number): boolean => z > c.from && z < c.to;
        if (moved !== 0 && Math.abs(moved) < 1 && inside(pos.z) && inside(lastZ)) {
          // How much of this step went the way they're looking.
          const facing = Math.cos(yaw) * Math.sign(moved);
          const leaving = moved > 0 ? pos.z > c.to - c.edge : pos.z < c.from + c.edge;
          if (facing > -c.backward && !leaving) {
            pos.z = lastZ;
            slid = (((slid - moved) % REPEAT) + REPEAT) % REPEAT;
            for (const { mesh, z } of sliding) {
              const at = z + slid;
              mesh.position.z = at >= c.from + span ? at - span : at;
            }
          }
        }
        lastZ = pos.z;
      },
      onHit() {
        lastZ = player.pos.z;
      },
    };
  },
};

export default longHallway;
