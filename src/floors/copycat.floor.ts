import { CreateCylinder } from "@babylonjs/core/Meshes/Builders/cylinderBuilder";
import { CONFIG } from "../config";
import type { Vec3 } from "../core/physics";
import { Copycat } from "../entities/copycat";
import { TextPanel } from "../core/text-panel";
import { Motions } from "../core/motions";
import type { Picture } from "../puzzles/art";
import { shuffled } from "../puzzles/card-choice";
import { GlassCase } from "../puzzles/case";
import { pickQuartets } from "../puzzles/couples";
import { PictureSheet } from "../puzzles/pictures";
import { nameOf } from "../puzzles/things";
import { follow, PickOne, Trail } from "../puzzles/trail";
import { buildShell, hangPosters } from "./kit";
import { sconces, shape } from "./shapes";
import { beside, fixed, hangPictures, onFar, onLeft, onRight } from "./fixtures";
import { pennant } from "./decor";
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

/** Four pictures and their copies, facing each other. The copy stays away until they are solved. */
const HUNG_AT = [1.1, 2.3, 3.5, 4.7];
/** Pictures that are plainly different the other way around. */
export const ONE_SIDED: readonly Picture[] = ["shoe", "key", "mug", "giraffe", "fish", "ostrich", "hammer", "saw"];

const CARD_SPOTS = [
  [-6.8, 21.5],
  [-6.8, 17.5],
  [0.1, 22],
  [6.8, 17.5],
  [6.8, 21.5],
] as const;

/**
 * Four floor buttons on each side of the first room, and two of them belong together. Any two are too far apart for one
 * person and close enough for one person and their copy. All are before the narrow way, so the copy is never left behind.
 */
export const SIDES = [
  [{ x: -6.6, z: 7.6 }, { x: -2.4, z: 7.6 }, { x: -6.6, z: 11.2 }, { x: -2.4, z: 11.2 }],
  [{ x: 2, z: 7.6 }, { x: 6.4, z: 7.6 }, { x: 2, z: 11.2 }, { x: 6.4, z: 11.2 }],
] as const;

const copycat: FloorDef = {
  id: "copycat",
  number: 9,
  name: "Copycat",
  riddle: "Your past is catching up with you.",
  accent: "#c2477f",
  keepsake: { picture: "shoe" },
  /** One phrase, and then the same one again, late. */
  air: { beat: 0.5, beats: 20, voice: "box", notes: [[0, 7, 1], [1, 10, 1], [2, 12, 1], [3, 15, 2], [10, 7, 1], [11, 10, 1], [12, 12, 1], [13, 15, 2]] },
  allows: ["mannequins", "gravity-flip", "bad-lights"],
  stage: 3,
  timeBonus: CONFIG.copycat.timeBonus,
  build(ctx) {
    const { scope, player, sound, riddleRng } = ctx;
    const c = CONFIG.copycat;
    const bounds = { minX: -8, maxX: 8, maxZ: 24 };
    buildShell(scope, bounds, HEIGHT, { floor: "#a8653f", wall: "#d9b36c", ceiling: "#efe3c6", accent: "#c2477f", ground: "carpet" });
    hangPosters(scope, bounds, "#c2477f", [
      { wall: "left", along: 19.2, text: "Be yourself.\nSomebody else\nalready is." },
      { wall: "right", along: 15.2, text: "Originals only.\nOriginals only." },
    ]);
    // Everything on the left, and a slightly pinker version of it on the right.
    for (const z of [8.5, 11.5, 17, 21]) {
      pennant(scope, onLeft(bounds.minX, z, 2.7), "#8a4b2a", "#e8c25a", 0.9);
      pennant(scope, onRight(bounds.maxX, z, 2.7), "#c2477f", "#e8c25a", 0.9);
    }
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
    const quartets = pickQuartets(riddleRng);
    const sheet = new PictureSheet(scope, quartets.flatMap(({ shown }) => shown.map((picture) => ({ picture }))), "#c2477f");
    const pairs = SIDES.map((side, at) => {
      const { both, shown, riddle, hint } = quartets[at]!;
      const all = side.map(({ x, z }, i) => {
        const mesh = scope.own(CreateCylinder("button", { diameter: c.button * 2, height: 0.08, tessellation: 24 }, scope.scene), "#c2477f", 0.3);
        mesh.position.set(x, 0.04, z);
        sheet.cube(at * side.length + i, { x, y: c.picture.y, z }, c.picture.size);
        // Straight above counts too, for when an added rule puts people on the ceiling.
        const under = (at: { x: number; z: number } | null): boolean => !!at && Math.hypot(at.x - x, at.z - z) < c.button;
        return { x, z, mesh, under, picture: shown[i]!, right: both.includes(shown[i]!) };
      });
      return { done: false, riddle, hint, all, /** The two that belong together. */ buttons: all.filter(({ right }) => right), /** How long two wrong ones have been down. */ wrong: 0 };
    });
    const press = (dt: number): void => {
      // Only the side being asked about listens.
      const pair = pairs[trail.at - 1];
      if (pair && !pair.done) {
        const pressed = pair.all.filter(({ mesh, under }) => {
          const on = under(player.pos) || under(copy.at);
          mesh.material = on ? down : up;
          mesh.position.y = on ? 0.01 : 0.04;
          return on;
        });
        const before = pair.wrong;
        if (pressed.length < 2) pair.wrong = 0;
        else if (pressed.every(({ right }) => right)) {
          // A finished pair stays down and lit.
          finish(trail.at - 1);
        } else if ((pair.wrong += dt) >= c.wrongAfter && before < c.wrongAfter) {
          ctx.mistake();
          ctx.say("Those two have never met.");
        }
      }
    };
    const finish = (i: number): void => {
      pairs[i]!.done = true;
      for (const { mesh } of pairs[i]!.buttons) [mesh.material, mesh.position.y] = [down, 0.01];
      if (pairs.every(({ done }) => done)) lock.unlock();
      else sound.flip();
      trail.solve(i + 1);
    };

    // The copy tried its hand at painting first.
    const motions = new Motions();
    const painted = shuffled(riddleRng, ONE_SIDED).slice(0, HUNG_AT.length);
    const wrong = Math.floor(riddleRng() * painted.length);
    hangPictures(scope, motions, painted.map((picture) => ({ picture })), painted.map((_, i) => onLeft(-8, HUNG_AT[i]!)), "#8a4b2a", () => ({ size: c.painting }));
    const copies = hangPictures(scope, motions, painted.map((picture) => ({ picture })), painted.map((_, i) => onRight(8, HUNG_AT[i]!)), "#c2477f", (i) => ({ size: c.painting, mirrored: i === wrong, name: `the copy of the ${nameOf(painted[i]!)}` }));
    for (const [at, color] of [[onLeft(-8, 2.9, 2.35), "#8a4b2a"], [onRight(8, 2.9, 2.35), "#c2477f"]] as const) {
      fixed(scope, at, [-0.7, 0.7, -0.14, 0.14, 0, 0.02], color);
      new TextPanel(scope, "title", { width: 1.3, height: 0.24, size: 0.62, background: "#fbf3dc", at: beside(at, 0, 0, 0.03), facing: at.facing }).set(color === "#8a4b2a" ? "ORIGINALS" : "COPIES", "#3a2a1c");
    }
    // What to do with the buttons, for everyone, for free.
    const rules = onFar(0, WALLS[0]![2], 2.42);
    new TextPanel(scope, "rules", { width: 3.6, height: 0.62, size: 0.34, background: "#fbf3dc", frame: "#c2477f", at: beside(rules, 0, 0, 0.02), facing: rules.facing }).set("TWO BELONG TOGETHER\nBoth buttons down at once, please.", "#3a2a1c");
    const spotted = new PickOne(ctx, copies, wrong, () => {
      copies[wrong]!.open(quartets[0]!.riddle);
      sound.ding();
      trail.solve(0);
    }, "That one is copied perfectly.");
    const sideLink = (i: number) => {
      const { buttons, riddle, hint } = pairs[i]!;
      const which = `${i ? "Right" : "Left"} side: ${riddle}`;
      const [one, other] = buttons.map(({ picture }) => nameOf(picture));
      return {
        where: `Past the first wall, ${i ? "right" : "left"} side. Find both pictures in the riddle. Step on one, then wait on the other for your copy.`,
        clue: which, note: i ? which : `Find the two that belong together. Both buttons down at once.\n${which}`,
        look: { spot: { x: buttons[1]!.x, y: 0.04, z: buttons[1]!.z }, see: () => finish(i) },
        hints: [hint, "Press both at once. Somebody walks wherever you walked, five seconds later.", `Stand on the ${one}, then on the ${other}, and wait there.`],
      };
    };
    const trail: Trail = new Trail([
      {
        where: "The paintings on both walls. Compare each pair, and look behind the copy that's different.",
        clue: "Originals on the left, copies on the right. One was copied wrong.",
        get usables() { return spotted.usables; },
        get step() { return spotted.step; },
        hints: ["Stay in the doorway and look from wall to wall.", "One of the copies faces the other way.", `It's the copy of the ${nameOf(painted[wrong]!)}.`],
      },
      sideLink(0),
      sideLink(1),
      {
        where: "Past the narrow gap. Take the card, step aside until your copy has come through, then go back.",
        clue: "Take the card. Somebody is still on the way in.",
        hints: ["Your copy walks exactly where you walked.", "Two people don't fit in the narrow way.", "Let it come through first, step aside, then go."],
      },
    ]);
    return follow(trail, {
      bounds,
      height: HEIGHT,
      cardSpots,
      copy,
      lock,
      pairs,
      painted,
      wrong,
      cardPlaced: (spot: Vec3) => lock.place(spot),
      outOfReach: () => lock.outOfReach(),
      update(dt: number) {
        motions.update(dt);
        // It only gets up once somebody has seen through its paintings.
        if (trail.at > 0) copy.update(dt);
        press(dt);
      },
      onHit: () => copy.reset(),
    });
  },
};

export default copycat;
