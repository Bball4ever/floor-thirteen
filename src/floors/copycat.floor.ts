import { CreateCylinder } from "@babylonjs/core/Meshes/Builders/cylinderBuilder";
import { CONFIG } from "../config";
import type { Vec3 } from "../core/physics";
import { Copycat } from "../entities/copycat";
import { GlassCase } from "../puzzles/case";
import { buildShell } from "./kit";
import { sconces, shape } from "./shapes";
import type { FloorDef } from "./types";

const HEIGHT = 2.9;
/** Walls as minX, maxX, minZ, maxZ. */
const WALLS = [
  // Two ways past the first wall.
  [-5.6, 5.4, 6, 6.4],
  [-1.2, -0.8, 6.4, 10],
  // One narrow way past the second. Two people don't fit.
  [-8, -0.3, 13, 13.4],
  [0.8, 8, 13, 13.4],
  [-0.7, -0.3, 13.4, 15.4],
  [0.8, 1.2, 13.4, 15.4],
  // Room to step aside on the far side. Open at both ends, so nobody gets cornered.
  [-4.6, -4.2, 15.6, 18],
  [4.4, 4.8, 15.6, 18],
  [-2, 2.2, 19, 19.4],
  [-5.5, -5.1, 20, 23],
  [5.1, 5.5, 20, 23],
] as const;

const CARD_SPOTS = [
  [-6.8, 21.5],
  [-6.8, 17.5],
  [0.1, 22],
  [6.8, 17.5],
  [6.8, 21.5],
] as const;

/**
 * Two pairs of floor buttons, one on each side of the first room. Each is too far apart for one person and
 * close enough for one person and their copy. Both are before the narrow way, so the copy is never left behind.
 */
export const PAIRS = [
  [{ x: -6.6, z: 7.6 }, { x: -2.4, z: 11.2 }],
  [{ x: 2, z: 7.6 }, { x: 6.4, z: 11.2 }],
] as const;

const copycat: FloorDef = {
  id: "copycat",
  number: 9,
  name: "Copycat",
  riddle: "Your past is catching up with you.",
  accent: "#c2477f",
  allows: ["mannequins", "gravity-flip", "bad-lights"],
  timeBonus: CONFIG.copycat.timeBonus,
  build(ctx) {
    const { scope, player, sound } = ctx;
    const bounds = { minX: -8, maxX: 8, maxZ: 24 };
    buildShell(scope, bounds, HEIGHT, { floor: "#a8653f", wall: "#d9b36c", ceiling: "#efe3c6", accent: "#c2477f", ground: "carpet" });
    for (const [minX, maxX, minZ, maxZ] of WALLS) {
      sconces(scope, { minX, maxX, minY: 0, maxY: HEIGHT, minZ, maxZ }, 2.4);
      scope.box("wall", { minX, maxX, minY: 0, maxY: HEIGHT, minZ, maxZ }, "#d9b36c", { paint: { pattern: "wallpaper", accent: "#c2477f", height: HEIGHT } });
      scope.box("trim", { minX: minX - 0.02, maxX: maxX + 0.02, minY: 0.9, maxY: 1.05, minZ: minZ - 0.02, maxZ: maxZ + 0.02 }, "#8a4b2a", { solid: false });
    }
    const cardSpots = CARD_SPOTS.map(([x, z]) => {
      shape(scope, "stand", { minX: x - 0.3, maxX: x + 0.3, minY: 0, maxY: 1.05, minZ: z - 0.3, maxZ: z + 0.3 }, "#8a4b2a");
      return { x, y: 1.3, z };
    });
    const copy = new Copycat(ctx, "#c2477f");
    const lock = new GlassCase(ctx);
    const [up, down] = [scope.material("#c2477f", 0.3), scope.material("#fff3d2", 0.9)];
    const pairs = PAIRS.map((pair) => ({ done: false, buttons: pair.map(({ x, z }) => {
      const mesh = scope.own(CreateCylinder("button", { diameter: CONFIG.copycat.button * 2, height: 0.08, tessellation: 24 }, scope.scene), "#c2477f", 0.3);
      mesh.position.set(x, 0.04, z);
      // Straight above counts too, for when an added rule puts people on the ceiling.
      const under = (at: { x: number; z: number } | null): boolean => !!at && Math.hypot(at.x - x, at.z - z) < CONFIG.copycat.button;
      return { x, z, mesh, under };
    }) }));
    const press = (): void => {
      for (const pair of pairs) {
        if (pair.done) continue;
        const pressed = pair.buttons.map(({ mesh, under }) => {
          const on = under(player.pos) || under(copy.at);
          mesh.material = on ? down : up;
          mesh.position.y = on ? 0.01 : 0.04;
          return on;
        });
        if (!pressed.every(Boolean)) continue;
        // A finished pair stays down and lit.
        pair.done = true;
        if (pairs.every(({ done }) => done)) lock.unlock();
        else sound.flip();
      }
    };
    const instance = {
      bounds,
      height: HEIGHT,
      cardSpots,
      copy,
      lock,
      pairs,
      get clue() {
        if (lock.open) return undefined;
        return pairs.some(({ done }) => done) ? "One more pair, on the other side." : "Two pairs of buttons. Press each pair together. You're not alone.";
      },
      get hints() {
        if (lock.open) return ["Your copy walks exactly where you walked. Go home another way."];
        const more = pairs.some(({ done }) => done) ? "One pair to go. " : "";
        return [`${more}One person can't be in two places. There are two of you.`, "Stand on one button, then walk to the other and wait.", "Your copy gets there five seconds after you. Step aside before it reaches you."];
      },
      cardPlaced: (spot: Vec3) => lock.place(spot),
      outOfReach: () => lock.outOfReach(),
      update(dt: number) {
        copy.update(dt);
        press();
      },
      onHit: () => copy.reset(),
    };
    return instance;
  },
};

export default copycat;
