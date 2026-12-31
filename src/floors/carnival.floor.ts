import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import { CONFIG } from "../config";
import type { Box } from "../core/physics";
import { Mime, type Spot } from "../entities/mime";
import { Strongman } from "../entities/strongman";
import { Cups } from "../puzzles/cups";
import { PictureSheet } from "../puzzles/pictures";
import { Signs } from "../puzzles/signs";
import { wallText } from "./chambers";
import { balloon, garland } from "./decor";
import { fixed, onLeft, onRight } from "./fixtures";
import { chamber, HALF, HEIGHT, suite, type Puzzle } from "./suite";
import type { FloorContext } from "./types";

const STRIPES = ["#d8605a", "#fffaf0", "#e0a93c", "#59a7a0"];
const DEEP = 9;
const yardOf = (middle: number) => ({ minX: -HALF, maxX: HALF, minZ: middle - DEEP / 2 + 0.2, maxZ: middle + DEEP / 2 - 0.2 });

/** Weights in the floor that only somebody very heavy can press down, and somebody very heavy who would like to meet you. */
function weights(ctx: FloorContext, middle: number): Puzzle & { strongman: Strongman; spots: readonly Spot[]; readonly down: ReadonlySet<number> } {
  const { scope, sound } = ctx;
  const { plate, hurry, across, along, back } = CONFIG.suite.strongman;
  const half = plate / 2;
  const spots = [-1, 1].flatMap((z) => [-1, 1].map((x) => ({ x: x * across, z: middle + z * along })));
  const labels = new PictureSheet(scope, [50, 100, 200, 500].map((kilos) => ({ text: String(kilos) })), "#8a6a2c", "#e0c98a");
  const lit = spots.map(({ x, z }, i): Mesh => {
    scope.detail({ minX: x - half - 0.06, maxX: x + half + 0.06, minY: 0, maxY: 0.01, minZ: z - half - 0.06, maxZ: z + half + 0.06 }, "#5f4a2a");
    labels.lying(i, { x, y: 0.03, z }, plate);
    const frame = scope.box("lit", { minX: x - half - 0.16, maxX: x + half + 0.16, minY: 0, maxY: 0.006, minZ: z - half - 0.16, maxZ: z + half + 0.16 }, "#8fd08a", { solid: false, glow: 0.9 });
    frame.setEnabled(false);
    return frame;
  });
  const strongman = new Strongman(ctx, yardOf(middle), { x: 0, z: middle + DEEP / 2 - back });
  const over = (x: number, z: number): number => spots.findIndex((spot) => Math.abs(spot.x - x) < half && Math.abs(spot.z - z) < half);
  const down = new Set<number>();
  let mine = -1;
  const press = (i: number): void => {
    down.add(i);
    lit[i]!.setEnabled(true);
    sound.ding();
    strongman.hurry = down.size * hurry;
    strongman.resting = down.size === spots.length;
    if (down.size === spots.length - 1) ctx.say("One more. He's starting to enjoy this.");
  };
  return {
    strongman, spots, down, usables: [], step: null,
    get done() {
      return down.size === spots.length;
    },
    update(dt) {
      const { x, z } = ctx.player.pos;
      const here = over(x, z);
      if (here >= 0 && here !== mine && !down.has(here)) ctx.say("Nothing happens. You had a light breakfast.");
      mine = here;
      strongman.update(dt);
      const now = over(strongman.x, strongman.z);
      if (now >= 0 && !down.has(now)) press(now);
    },
    // Whatever is down stays down.
    onHit: () => strongman.reset(),
    skip: () => spots.forEach((_, i) => down.has(i) || press(i)),
  };
}

/** You on one side of a line, the mime on the other, and a mark for each. */
function act(ctx: FloorContext, middle: number, marks: { readonly you: Spot; readonly mime: Spot }, stall: Box): Puzzle & { mime: Mime; marks: typeof marks; stall: Box } {
  const { scope, sound, player } = ctx;
  const { mark, stand, back } = CONFIG.suite.mime;
  scope.box("stall", stall, "#c9705a");
  scope.detail({ minX: stall.minX - 0.06, maxX: stall.maxX + 0.06, minY: stall.maxY, maxY: stall.maxY + 0.05, minZ: stall.minZ - 0.06, maxZ: stall.maxZ + 0.06 }, "#fffaf0", 0.1);
  scope.detail({ minX: -HALF, maxX: HALF, minY: 0, maxY: 0.012, minZ: middle - 0.04, maxZ: middle + 0.04 }, "#fffaf0", 0.4);
  const ring = ({ x, z }: Spot, color: string): Mesh => {
    const half = mark / 2;
    scope.detail({ minX: x - half, maxX: x + half, minY: 0, maxY: 0.014, minZ: z - half, maxZ: z + half }, color, 0.3);
    scope.detail({ minX: x - half + 0.1, maxX: x + half - 0.1, minY: 0.014, maxY: 0.018, minZ: z - half + 0.1, maxZ: z + half - 0.1 }, "#4a3a30");
    const lit = scope.box("mark", { minX: x - half + 0.1, maxX: x + half - 0.1, minY: 0.018, maxY: 0.024, minZ: z - half + 0.1, maxZ: z + half - 0.1 }, color, { solid: false, glow: 0.9 });
    lit.setEnabled(false);
    return lit;
  };
  // Gold for you, white for the mime.
  const [mine, its] = [ring(marks.you, "#e8b04a"), ring(marks.mime, "#f4efe6")];
  const mime = new Mime(ctx, yardOf(middle), [stall], middle + DEEP / 2 - back);
  const on = (at: Spot, spot: Spot): boolean => Math.abs(at.x - spot.x) < mark / 2 && Math.abs(at.z - spot.z) < mark / 2;
  let held = 0;
  let done = false;
  return {
    mime, marks, stall, usables: [], step: null,
    get done() {
      return done;
    },
    update(dt) {
      if (done) return;
      mime.update();
      const [a, b] = [on(player.pos, marks.you), on(mime.at, marks.mime)];
      if (a && !mine.isEnabled()) sound.tick();
      mine.setEnabled(a);
      its.setEnabled(b);
      held = a && b ? held + dt : 0;
      if (held >= stand) done = mime.resting = true;
    },
    onHit() {
      mime.reset();
      held = 0;
    },
    skip: () => void (done = mime.resting = true),
  };
}

export default suite({
  id: "carnival", number: 1, name: "The Carnival",
  riddle: "Every game here is fair.\nNobody said to whom.",
  keepsake: { picture: "balloon" },
  /** A barrel organ with one tired pipe. */
  air: { beat: 0.36, beats: 24, voice: "box", notes: [[0, 12, 1], [1, 11, 1], [2, 12, 1], [3, 16, 2], [6, 14, 1], [7, 13, 1], [8, 14, 1], [9, 17, 2], [12, 16, 1], [13, 14, 1], [14, 12, 1], [15, 11, 1], [16, 9, 1], [17, 7, 1], [18, 12, 3]] },
  // The one with company, so it waits for the end.
  earliest: 11,
  stage: 3,
  timeBonus: CONFIG.suite.timeBonus.carnival,
  looks: [
    { floor: "#9b7a52", ground: "planks", wall: "#fdf3df", paper: "stripes", ceiling: "#fdf3df", roof: "canvas", accent: "#d8605a" },
    { floor: "#a8854f", ground: "planks", wall: "#fdf3df", paper: "stripes", ceiling: "#fdf3df", roof: "canvas", accent: "#e0a93c" },
    { floor: "#9b7a52", ground: "planks", wall: "#fdf3df", paper: "stripes", ceiling: "#fdf3df", roof: "canvas", accent: "#8a83a8" },
    { floor: "#7f9a5a", ground: "carpet", wall: "#fdf3df", paper: "stripes", ceiling: "#fdf3df", roof: "canvas", accent: "#59a7a0" },
  ],
  trim: "#d8605a", wood: "#7a4a30",
  deep: DEEP,
  posters: [
    { wall: "door", along: -3.1, text: "No refunds.\nNo tickets,\neither." },
    { wall: "door", along: 3.1, text: "You must be\nthis tall\nto leave." },
    { wall: "right", along: 5.5, text: "The goldfish\nwould like\na lawyer." },
  ],
  locked: "Locked. Only winners get the card.",
  finish: { clue: "We have a winner. It's you, and it's a card.", hints: ["You found the last ticket. The keycard is free.", "It lies on the counter at the far end.", "Take the keycard. The strongman and the mime are done for the night."] },
  rooms(ctx, middle, end) {
    const { scope, riddleRng } = ctx;
    for (let z = 2; z < end; z += 4.5) garland(scope, [-HALF, z], [HALF, z], HEIGHT - 0.05, STRIPES);
    // Up against the ceiling, out of everybody's way.
    [[-4.2, 3], [4.1, 7.5], [-4, 12], [4.3, 16.5], [-3.9, 21], [4.2, 25.5], [3.9, 30], [4.2, end - 1]].forEach(([x, z], i) => balloon(scope, { x: x!, z: z! }, HEIGHT, STRIPES[i % 4]!));
    wallText(ctx, onLeft(-HALF, middle(0), 1.6), "Win a prize!\nWin another!\nWin your way out!", 1.8, 1, 0.19);
    const cups = chamber(new Cups(ctx, middle(0) + 1, 2), {
      title: "The cups", clue: "One ball, a few cups, three rounds. Don't blink.", heading: "Step right up:",
      lines: ["Watch which cup the ball goes under.", "The cups trade places. The ball goes along.", "The last round happens behind a curtain. The sign tells you how."], after: "Three out of three. The wall wants its money back.",
      where: "The striped counter. Watch the ball, then lift the cup it ended up under. Three times.",
      hints: ["Only follow the cup with the ball. Forget the others.", "Behind the curtain, follow a finger over the numbers, one trade at a time.", "A wrong cup shows where the ball was. Then that round starts again."],
    });
    wallText(ctx, onRight(HALF, middle(1), 1.6), "THE STRONGMAN\nHe weighs a ton.\nHe'd love to hug you.", 2, 1, 0.18);
    const strong = weights(ctx, middle(1));
    const strength = Object.assign(chamber(strong, {
      title: "The strongman", clue: "Four weights want somebody heavier than you. Here he comes.", heading: "Four weights, in any order:",
      lines: ["He walks straight at whoever he sees.", "He doesn't look where he steps. You could.", "Every weight stays down, and makes him a little quicker."], after: "He sits down, exhausted. So does the wall.",
      where: "Stand so that a weight in the floor is right between you and him. He walks over it.",
      hints: ["The strongman always takes the straight way to you.", "Stand just past a weight, wait for his foot, then walk around him.", "Start with the two nearest the far wall. He begins between them."],
    }), { strongman: strong.strongman, spots: strong.spots, down: strong.down });

    const some = (least: number, most: number): number => least + riddleRng() * (most - least);
    const { you, mime, side, apart, stall } = CONFIG.suite.act;
    const way = riddleRng() < 0.5 ? -1 : 1;
    const z = middle(2);
    const from = some(-side, side);
    const encore = act(ctx, z, { you: { x: from + way * apart, z: z - you }, mime: { x: from - way * apart, z: z + mime } }, { minX: way * stall.over - stall.wide, maxX: way * stall.over + stall.wide, minY: 0, maxY: 1.1, minZ: z + stall.behind - stall.deep, maxZ: z + stall.behind + stall.deep });
    const mimes = Object.assign(chamber(encore, {
      title: "The mime", clue: "It does whatever you do, until something stops it.", heading: "Two marks. The gold one is yours.",
      lines: ["Stand on yours while the mime stands on the white one.", "When something is in its way, only you keep moving.", "A side wall stops you both. The stall only stops one.", "Don't bump into it. It hates that."], after: "Applause from nobody. The mime wipes away a drawn tear.",
      where: "Stand on the gold mark while the mime stands on the white one. Walk it into the stall to shift it.",
      hints: ["The marks don't line up. The mime has to be held up by something.", "Get it stuck beside the stall, then keep walking the same way.", `Walk it into the stall's ${way > 0 ? "left" : "right"} side. Then keep walking ${way > 0 ? "right" : "left"}.`],
    }), { mime: encore.mime, marks: encore.marks, stall: encore.stall });

    const tents = [0, 1, 2, 3, 4].map((i) => onLeft(-HALF, middle(3) + (i - 2) * 1.35, 1.6));
    // A striped roof over each, with a flag on top.
    for (const [n, tent] of tents.entries()) {
      for (let step = 0; step < 6; step++) for (let i = -4; i < 4; i++) {
        const half = 0.66 - step * 0.11;
        fixed(scope, tent, [(i * half) / 4, ((i + 1) * half) / 4, 0.62 + step * 0.09, 0.71 + step * 0.09, 0, 0.3 - step * 0.04], (i + n) % 2 ? "#fffaf0" : "#d8605a", 0.1);
      }
      fixed(scope, tent, [-0.012, 0.012, 1.16, 1.38, 0.02, 0.04], "#7a4a30");
      fixed(scope, tent, [0.012, 0.2, 1.26, 1.38, 0.02, 0.03], STRIPES[(n + 2) % 4]!, 0.3);
    }
    const barkers = new Signs(ctx, tents, {
      honest: (many) => many - 1, place: "tent", thing: "The ticket", verb: "Look in", color: "#d8605a",
      wrong: "Only a goldfish. Everyone changes their story. Start again.", next: "The ticket! It says: one more time.",
    });
    wallText(ctx, onRight(HALF, middle(3), 1.65), "FIND THE *TICKET*\nIt's in one of these tents.\nExactly one sign is lying.\nThe liar may have the ticket, or not.\nNobody is looking for the liar.", 3, 1.5, 0.12);
    const last = chamber(barkers, {
      title: "The tents", clue: "Find the ticket, not the liar. Only one of these signs is lying.", heading: "One sign is false. All the others are true.",
      lines: ["Say the ticket is in tent 1. Count the signs that would be lies.", "Exactly one lie? That's the tent. If not, try tent 2.", "Three rounds, with one more tent each time."], after: "Step right up. You just did.",
      where: "The signs on the left wall. Work out which tent has the ticket, and look in it. Three times.",
      get hints(): [string, string, string] {
        return ["Try each tent in turn. Only one makes exactly one sign a lie.", "The lying sign can hang on any tent, even the one with the ticket.", barkers.plain];
      },
    });
    return [cups, strength, mimes, last];
  },
});
