import { overlaps, type Box } from "../core/physics";
import { buildShell } from "./kit";
import { shape } from "./shapes";
import type { FloorDef } from "./types";

/** Somewhere to win, lose and get hit. It leaves the live game once a real floor exists. */
const testRoom: FloorDef = {
  id: "test-room",
  number: 0,
  name: "Test Room",
  riddle: "Red is rude. Yellow is just annoying.",
  accent: "#d94f30",
  allows: [],
  debugOnly: true,
  build(ctx) {
    const { scope, player } = ctx;
    const bounds = { minX: -6, maxX: 6, maxZ: 14 };
    buildShell(scope, bounds, 3.2, { floor: "#7a5c50", wall: "#cdbfa6", ceiling: "#e9e2d3", accent: "#d94f30", ground: "tiles" });

    const red: Box = { minX: -2.5, maxX: -1, minY: 0, maxY: 2, minZ: 5, maxZ: 6.5 };
    const yellow: Box = { minX: 1, maxX: 2.5, minY: 0, maxY: 0.05, minZ: 5, maxZ: 6.5 };
    scope.box("red", red, "#d94f30", { solid: false });
    scope.box("yellow", yellow, "#e8b04a", { solid: false });

    const cardSpots = [
      { x: -4.5, z: 11 },
      { x: 0, z: 12.5 },
      { x: 4.5, z: 9 },
    ].map(({ x, z }) => {
      shape(scope, "stand", { minX: x - 0.3, maxX: x + 0.3, minY: 0, maxY: 1.1, minZ: z - 0.3, maxZ: z + 0.3 }, "#8a8178");
      return { x, y: 1.3, z };
    });

    let onYellow = false;
    return {
      bounds,
      height: 3.2,
      cardSpots,
      update() {
        if (overlaps(player.box(), red)) ctx.hit();
        const nowOnYellow = overlaps(player.box(), yellow);
        if (nowOnYellow && !onYellow) ctx.mistake();
        onYellow = nowOnYellow;
      },
    };
  },
};

export default testRoom;
