import { CreateCylinder } from "@babylonjs/core/Meshes/Builders/cylinderBuilder";
import { CONFIG } from "../config";
import { TextPanel } from "../core/text-panel";
import { buildShell } from "./kit";
import type { FloorDef } from "./types";

const HEIGHT = 4;
const DOOR = 1.4;

/** The way out. Not a floor: nothing here is broken, and it is never part of the shuffle. */
export const LOBBY: FloorDef = {
  id: "lobby",
  number: 0,
  name: "Lobby",
  riddle: "",
  accent: "#e8b04a",
  allows: [],
  peaceful: true,
  build(ctx) {
    const { scope } = ctx;
    const { exit } = CONFIG.lobby;
    const bounds = { minX: -7, maxX: 7, maxZ: exit + 12 };
    // The far wall stands well past the front, so the street outside is real space.
    buildShell(scope, { ...bounds, maxZ: bounds.maxZ }, 9, { floor: "#cfe0b0", wall: "#a9d8f0", ceiling: "#bfe6fa", accent: "#e8b04a", ground: "tiles", indoors: false });
    const slab = (name: string, minX: number, maxX: number, minY: number, maxY: number, minZ: number, maxZ: number, color: string, options = {}) =>
      scope.box(name, { minX, maxX, minY, maxY, minZ, maxZ }, color, options);
    const bright = { glow: 0.35 };
    slab("marble", -7, 7, 0, 0.01, 0, exit, "#f1e6cf", { solid: false, glow: 0.25 });
    slab("runner", -1.1, 1.1, 0.01, 0.02, 0.2, exit, "#b0413a", { solid: false });
    slab("lobby-ceiling", -7, 7, HEIGHT, HEIGHT + 0.2, 0, exit, "#fff6e0", bright);
    for (const side of [-1, 1]) {
      slab("side", side * 7 - 0.1, side * 7 + 0.1, 0, HEIGHT, 0, exit, "#f3e3c0", bright);
      // The front is mostly window. The doors in the middle stand open.
      const [near, far] = [DOOR, 7].map((x) => x * side).sort((a, b) => a - b) as [number, number];
      slab("sill", near, far, 0, 0.5, exit - 0.1, exit + 0.1, "#8a5a3c");
      const glass = slab("window", near, far, 0.5, 3.2, exit - 0.03, exit + 0.03, "#dff4ff", { glow: 0.5 });
      const pane = scope.material("#dff4ff", 0.5);
      pane.alpha = 0.25;
      glass.material = pane;
      slab("open-door", side * DOOR - 0.05, side * DOOR + 0.05, 0, 2.6, exit, exit + 1.2, "#c99a3f");
      slab("hedge", side * 4.5 - 2.4, side * 4.5 + 2.4, 0, 0.8, exit + 2, exit + 2.8, "#4f9a4a", bright);
      const pot = scope.own(CreateCylinder("pot", { diameterTop: 0.8, diameterBottom: 0.55, height: 0.7 }, scope.scene), "#b8573a");
      pot.position.set(side * 5.8, 0.35, 2);
      const bush = scope.own(CreateCylinder("bush", { diameterTop: 0.1, diameterBottom: 1.1, height: 1.7 }, scope.scene), "#4f9a4a", 0.2);
      bush.position.set(side * 5.8, 1.5, 2);
      scope.solid({ minX: side * 5.8 - 0.4, maxX: side * 5.8 + 0.4, minY: 0, maxY: 2.3, minZ: 1.6, maxZ: 2.4 });
    }
    slab("header", -7, 7, 3.2, HEIGHT, exit - 0.1, exit + 0.1, "#8a5a3c");
    slab("path", -1.4, 1.4, 0, 0.02, exit, bounds.maxZ, "#e6d9b8", { solid: false, glow: 0.3 });
    slab("desk", 3, 6, 0, 1.1, 7, 8, "#8a5a3c");
    slab("desk-top", 2.9, 6.1, 1.1, 1.18, 6.9, 8.1, "#f1e6cf", bright);
    const sun = scope.own(CreateCylinder("sun", { diameter: 3, height: 0.05, tessellation: 40 }, scope.scene), "#ffe27a", 1);
    sun.rotation.x = Math.PI / 2;
    sun.position.set(2.5, 6, bounds.maxZ - 0.05);
    const signs = [
      { x: -6.88, y: 1.9, z: 6, facing: -Math.PI / 2, text: "Thank you for staying.\nMost guests do." },
      { x: 4.5, y: 0.65, z: 6.98, facing: 0, text: "Please return\nall 15 keycards." },
    ];
    signs.forEach(({ text, facing, ...at }, i) => {
      new TextPanel(scope, `lobby-sign-${i}`, { width: 1.9, height: 0.8, size: 0.2, background: "#fff6e0", at, facing }).set(text, "#3a2a1c");
    });
    return { bounds, height: HEIGHT, cardSpots: [], update() {} };
  },
};
