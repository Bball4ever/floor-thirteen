import { CONFIG } from "../config";
import { pick, makeRng } from "../core/rng";
import { beside, fixed, onFar, onLeft } from "../floors/fixtures";
import type { Picture } from "../puzzles/art";
import { SHIRT_RULES, shirtBoard } from "../puzzles/boards";
import { shuffled } from "../puzzles/card-choice";
import { PictureSheet } from "../puzzles/pictures";
import { makeRopes } from "../puzzles/paths";
import { ROPE_RULES, Ropes } from "../puzzles/ropes";
import { makeWheels, WordLock } from "../puzzles/word-lock";
import { boardRoom, chamber, HALF, hangRules, overCard, possibleRoom, wordRoom } from "./parts";

/** No letter twice, or its own twin would hide it. */
export const WASHES = ["SOAP", "FOLD", "IRON", "WASH", "SPIN", "DAMP", "LINE", "DUST"] as const;
const PAIRS: readonly Picture[] = ["hat", "scarf", "tie", "slipper", "glasses"];
const COLORS = ["#d8605a", "#5f8fd0", "#e0a93c", "#6fae6a", "#a274c0", "#e7894a", "#59a7a0", "#c58aa8"];
/** Six socks on each wall, three on either side of whatever hangs in the middle. */
const HOOKS = [-3.05, -2.4, -1.75, 1.75, 2.4, 3.05];

export default possibleRoom({
  id: "laundry", number: 6, name: "Laundry Room", accent: "#59a7a0",
  riddle: "One sock is always missing.\nThe building isn't cold anymore.",
  look: { floor: "#cfd6d4", wall: "#b7cfcf", ceiling: "#eef4f2", trim: "#59a7a0", wood: "#7a8f8f", ground: "tiles" },
  many: 3, deep: 7, finish: "Clean, dry, and folded. Even the card.", locked: "Locked. The lonely ones know the word.",
  rooms(ctx, middle, end) {
    const { scope, riddleRng } = ctx;
    const { shirts, ropes: { size, many } } = CONFIG.possible;
    // Six machines. None of them has given anything back yet.
    for (const x of [-4.3, -3.2, -2.1, 2.1, 3.2, 4.3]) {
      scope.box("washer", { minX: x - 0.5, maxX: x + 0.5, minY: 0, maxY: 1.05, minZ: end - 0.8, maxZ: end }, "#eef2f2");
      const face = onFar(x, end - 0.8, 0.5);
      fixed(scope, face, [-0.3, 0.3, -0.3, 0.3, 0, 0.02], "#9fb0b0");
      fixed(scope, face, [-0.23, 0.23, -0.23, 0.23, 0.02, 0.03], "#2c3a45", 0.05);
      fixed(scope, face, [-0.12, 0.02, 0.04, 0.16, 0.03, 0.035], "#5f8fd0", 0.3);
      fixed(scope, face, [-0.4, -0.1, 0.38, 0.48, 0, 0.015], "#59a7a0", 0.2);
      fixed(scope, face, [0.28, 0.4, 0.37, 0.49, 0, 0.03], "#d9b05a", 0.3);
    }
    const word = pick(riddleRng, WASHES);
    // Every sock has a twin somewhere, except the ones that spell something.
    const others = shuffled(riddleRng, [..."ABCDEFGHIKLMNOPRSTUW"].filter((letter) => !word.includes(letter))).slice(0, (HOOKS.length * 3 - word.length) / 2);
    const lonely = shuffled(riddleRng, Array.from({ length: HOOKS.length * 3 }, (_, i) => i)).slice(0, word.length).sort((a, b) => a - b);
    const twins = shuffled(riddleRng, [...others, ...others]);
    const colors = new Map(shuffled(riddleRng, [...others, ...word]).map((letter, i) => [letter, COLORS[i % COLORS.length]!]));
    const socks = Array.from({ length: HOOKS.length * 3 }, (_, i) => (lonely.includes(i) ? word[lonely.indexOf(i)]! : twins.pop()!));
    const letters = [...colors.keys()];
    const sheet = new PictureSheet(scope, letters.map((text) => ({ text })), "", null);
    socks.forEach((letter, i) => {
      const at = onLeft(-HALF, middle(Math.floor(i / HOOKS.length)) + HOOKS[i % HOOKS.length]!, 1.75);
      const color = colors.get(letter)!;
      fixed(scope, at, [-0.03, 0.03, 0.3, 0.4, 0, 0.06], "#b98a5a");
      fixed(scope, at, [-0.18, 0.18, -0.24, 0.32, 0.01, 0.04], color, 0.6);
      sheet.flat(letters.indexOf(letter), beside(at, 0, 0.04, 0.05), at.facing, 0.5);
      fixed(scope, at, [-0.18, 0.3, -0.4, -0.24, 0.01, 0.04], color, 0.6);
    });
    const washing = boardRoom(ctx, middle(0), (rng) => shirtBoard(rng, shirts), (rng) => shirtBoard(rng, 4), SHIRT_RULES, {
      title: "Whites and darks", clue: "Keep the whites from ganging up. The darks, too.", after: "Sorted. The wall comes out two sizes smaller.",
    }, 0.38);
    const pictures = shuffled(riddleRng, PAIRS);
    const lines = new Ropes(ctx, size, makeRopes(riddleRng, size, many), pictures, { at: onLeft(-HALF, middle(1), 1.6), cell: 0.44 });
    hangRules(ctx, middle(1), ROPE_RULES, (at) => new Ropes(ctx, 4, makeRopes(makeRng("one that is done"), 4, 3), pictures, { at, cell: 0.36, solved: true }));
    const tied = chamber(lines, {
      title: "The washing lines", clue: "Everything here comes in pairs. Tie them together, and leave no gaps.", heading: "The other wall has one that is done.", lines: ROPE_RULES, after: "Not a knot in sight. The wall is hung out to dry.",
    });
    const lock = new WordLock(ctx, overCard(end), word, makeWheels(riddleRng, word, "ABCDEFGHIKLMNOPRSTUW", CONFIG.possible.letters));
    const lost = wordRoom(lock, {
      title: "Lost socks", clue: "Some of them never found their other half. They'd like a word.", heading: "Socks hang in all three rooms.",
      lines: ["Most of them have a twin, maybe a room away.", "The others are in the right order, if you started at the elevator."], after: "Even lonely socks have something to say.",
    });
    return [washing, tied, lost];
  },
});
