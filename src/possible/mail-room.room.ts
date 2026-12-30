import { CONFIG } from "../config";
import { pick } from "../core/rng";
import { wallText } from "../floors/chambers";
import { fixed, onLeft, onRight } from "../floors/fixtures";
import type { FloorContext } from "../floors/types";
import { nextTo, windingPath } from "../puzzles/paths";
import { shiftWord } from "../puzzles/truths";
import { makeWheels, WordLock } from "../puzzles/word-lock";
import { chamber, HALF, overCard, possibleRoom, wordRoom } from "./parts";
import { Signs } from "./signs";

/** No letter so late that it would run past Z. */
const WORDS = ["STAMP", "PAPER", "PRINT", "CHAIN", "PLANE", "EMAIL"] as const;

/** Tiles to walk over, every one of them once. */
function route(ctx: FloorContext, z: number) {
  const { scope, sound, player } = ctx;
  const { columns, rows, missing, tile, share, counts } = CONFIG.possible.route;
  // A walk that has to exist, with its last few steps left out of the floor.
  const path = windingPath(ctx.riddleRng, columns, rows).slice(0, columns * rows - missing);
  const center = (i: number) => ({ x: ((i % columns) - (columns - 1) / 2) * tile, z: z + (Math.floor(i / columns) - (rows - 1) / 2) * tile });
  const half = tile * share;
  const tiles = new Map(path.map((i) => {
    const at = center(i);
    const make = (color: string, glow: number) => scope.box("tile", { minX: at.x - half, maxX: at.x + half, minY: 0, maxY: 0.02, minZ: at.z - half, maxZ: at.z + half }, color, { solid: false, glow });
    const [fresh, done] = [make("#e8dcc0", 0.15), make("#4f86b8", 0.6)];
    done.setEnabled(false);
    return [i, { fresh, done }] as const;
  }));
  let walked: number[] = [];
  let on = -1;
  const show = (): void => tiles.forEach(({ fresh, done }, i) => {
    done.setEnabled(walked.includes(i));
    fresh.setEnabled(!walked.includes(i));
  });
  return {
    usables: [], step: null, path,
    get done() { return walked.length === path.length; },
    get walk() {
      const onTrack = walked.every((at, n) => at === path[n]);
      return this.done ? null : center(path[onTrack ? walked.length : 0]!);
    },
    update() {
      const { x, z: far } = player.pos;
      // Only well inside a tile, so nobody is caught out by a corner.
      const here = [...tiles.keys()].find((i) => Math.abs(center(i).x - x) < half * counts && Math.abs(center(i).z - far) < half * counts) ?? -1;
      if (here < 0 || !player.grounded) return;
      if (here === on) return;
      on = here;
      const last = walked.at(-1);
      if (last === here) return;
      const again = walked.includes(here);
      const apart = last !== undefined && !nextTo(columns, rows, last).includes(here);
      if (again || apart) {
        if (walked.length > 1) {
          ctx.say(again ? "That house already has its mail. The route starts over here." : "You skipped a street. The route starts over here.");
          sound.thud();
        }
        walked = [here];
      } else {
        walked.push(here);
        sound.tick();
      }
      show();
    },
    onHit() {},
  };
}

export default possibleRoom({
  id: "mail-room", number: 4, name: "Mail Room", accent: "#4f86b8",
  riddle: "Everything arrives here.\nNothing has ever left.",
  look: { floor: "#8f8a7c", wall: "#c3bda6", ceiling: "#e4dfd0", trim: "#4f86b8", wood: "#6e5a44", ground: "tiles" },
  many: 3, deep: 7, finish: "Signed, sealed. The card is addressed to you.", locked: "Locked. It needs one word on the envelope.",
  rooms(ctx, middle, end) {
    const { scope, riddleRng } = ctx;
    // A wall of little doors, and sacks of mail that never went anywhere.
    for (let i = 0; i < 30; i++) {
      const at = onRight(HALF, middle(2) + ((i % 10) - 4.5) * 0.44, 2.2 - Math.floor(i / 10) * 0.42);
      fixed(scope, at, [-0.2, 0.2, -0.19, 0.19, 0, 0.03], i % 3 ? "#7f8f9c" : "#5f7486");
      fixed(scope, at, [-0.05, 0.05, -0.05, -0.02, 0.03, 0.045], "#d9b05a", 0.3);
    }
    for (const [x, z, size] of [[-4.2, end - 0.8, 1], [-3.3, end - 0.6, 0.8], [3.4, end - 0.7, 0.9], [4.3, 1, 1], [3.4, 0.8, 0.7]] as const) {
      scope.solid({ minX: x - 0.4 * size, maxX: x + 0.4 * size, minY: 0, maxY: size, minZ: z - 0.4 * size, maxZ: z + 0.4 * size });
      scope.round({ x, z, minY: 0, maxY: 0.75 * size, low: 0.42 * size, high: 0.36 * size }, "#cbb58a");
      scope.round({ x, z, minY: 0.75 * size, maxY: 0.95 * size, low: 0.12 * size, high: 0.22 * size }, "#b89f70");
    }
    const slots = [0, 1, 2, 3, 4].map((i) => onLeft(-HALF, middle(0) + (i - 2) * 1.3, 1.6));
    const signs = new Signs(ctx, slots, {
      honest: () => 1, place: "slot", thing: "The letter", verb: "Open", color: "#4f86b8",
      wrong: "Empty. Every sign has changed its mind. Start again.", next: "A letter for you. It says: again, please.",
    });
    const letters = chamber(signs, {
      title: "The slots", clue: "Every slot has something to say. Exactly one of them is telling the truth.", heading: "One sign is true. All the others are false.",
      lines: ["Pretend a sign is true, and see if the rest can all be false.", "Three rounds, and each one has another slot.", "The last slot you open is worth remembering."], after: "The last letter is out. The wall was only holding it up.",
    });
    const walk = chamber(route(ctx, middle(1)), {
      title: "The route", clue: "One letter for every house. No house wants two.", heading: "Where you walk counts here:",
      lines: ["Walk over every tile once, from one to the next beside it.", "Start wherever you like. Where you start matters.", "Step on one twice, and the route starts over there."], after: "Every house has its mail. The wall is returned to sender.",
    });
    const word = pick(riddleRng, WORDS);
    // How late the letters ran is only settled once the last slot is open.
    const postcard = wallText(ctx, onRight(HALF, middle(1), 1.6), "POSTCARD", 1.7, 0.9, 0.3);
    const lock = new WordLock(ctx, overCard(end), word, makeWheels(riddleRng, word, "ABCDEGHILMNOPRSTUW", CONFIG.possible.letters));
    let sent = false;
    const last = wordRoom(lock, {
      title: "The postcard", clue: "Every letter on the postcard ran late. The last slot knows by how many.", heading: "Say it before it was late, in one word:",
      lines: ["The postcard still hangs by the route.", "Which slot had the last letter in it? Count that far.", "Late is later in the alphabet. Go back the other way."], after: "Delivered, at last.",
    });
    return [
      { ...letters, get usables() { return letters.usables; }, get step() { return letters.step; }, get done() { return letters.done; }, get carrying() { return null; }, get walk() { return null; },
        update() {
          if (!signs.done || sent) return;
          sent = true;
          postcard.set(`POSTCARD\n${shiftWord(word, signs.now.at + 1)}`, "#3a2a1c");
        } },
      walk, last,
    ];
  },
});
