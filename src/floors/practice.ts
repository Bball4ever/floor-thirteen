import { CONFIG } from "../config";
import { TextPanel } from "../core/text-panel";
import { buildShell, hangPosters } from "./kit";
import { shape } from "./shapes";
import type { FloorDef } from "./types";

const HEIGHT = 3;
const T = 0.1;

/**
 * Where new guests learn the ropes. Not one of the 12 floors: it is never shuffled in, never
 * counts, and nothing on it can hurt you. Only the clock is real.
 */
export const PRACTICE: FloorDef = {
  id: "practice",
  number: 0,
  name: "the Practice Floor",
  riddle: "A keycard is waiting to be found.\nThe elevator is waiting for you both.",
  accent: "#5fa36a",
  allows: [],
  build(ctx) {
    const { scope } = ctx;
    const { planter, corner } = CONFIG.practice;
    const bounds = { minX: -5, maxX: 5, maxZ: 17 };
    buildShell(scope, bounds, HEIGHT, { floor: "#8a7a5e", wall: "#e3d8bd", ceiling: "#efe9da", accent: "#5fa36a", ground: "carpet" });

    // Low enough to hop over. Anyone who doesn't know how yet can walk around the end.
    scope.box("planter", { minX: bounds.minX, maxX: 3.4, minY: 0, maxY: planter.height, minZ: planter.z - 0.2, maxZ: planter.z + 0.2 }, "#8a5a3c");
    scope.box("leaves", { minX: bounds.minX, maxX: 3.3, minY: planter.height, maxY: planter.height + 0.04, minZ: planter.z - 0.15, maxZ: planter.z + 0.15 }, "#4f9a4a", { solid: false });

    // Then a wall with one way past, so finding the card takes some looking around.
    scope.box("corner", { minX: -2.6, maxX: bounds.maxX, minY: 0, maxY: HEIGHT, minZ: corner - T, maxZ: corner + T }, "#e3d8bd", { paint: { pattern: "wallpaper", accent: "#5fa36a", height: HEIGHT } });
    const signs = [
      { x: 0.6, z: corner - T - 0.02, text: "← Keycards this way.\nWe have no reason to lie." },
      { x: -3.4, z: bounds.maxZ - 0.02, text: "The elevator is behind you.\nIt always will be." },
    ];
    signs.forEach(({ x, z, text }, i) => {
      const { width, height, size } = CONFIG.practice.sign;
      new TextPanel(scope, `practice-sign-${i}`, { width, height, size, background: "#f7efd8", frame: "#5fa36a", at: { x, y: CONFIG.look.poster.eyeLine, z }, facing: 0 }).set(text, "#3a2a1c");
    });
    hangPosters(scope, bounds, "#5fa36a", [
      { wall: "left", along: 3, text: "Low things can be jumped.\nPlease mind the plants." },
      { wall: "right", along: 3, text: "Guests may run.\nLater, guests will want to." },
      { wall: "left", along: 9, text: "Nothing on this floor bites.\nEnjoy it." },
    ]);

    const cardSpots = [{ x: 3.8, z: 12.8 }, { x: 0.5, z: 15.6 }, { x: 3.6, z: 15.6 }].map(({ x, z }) => {
      shape(scope, "stand", { minX: x - 0.3, maxX: x + 0.3, minY: 0, maxY: 1.1, minZ: z - 0.3, maxZ: z + 0.3 }, "#8a5a3c");
      return { x, y: 1.3, z };
    });

    let had = false;
    return {
      bounds,
      height: HEIGHT,
      cardSpots,
      update() {
        if (ctx.hasCard() && !had) ctx.say("Lovely. Now bring it back before the doors close.");
        had = ctx.hasCard();
      },
    };
  },
};
