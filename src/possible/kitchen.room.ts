import { CONFIG } from "../config";
import { pick } from "../core/rng";
import { fixed, onRight } from "../floors/fixtures";
import { DISH_RULES, dishBoard } from "../puzzles/boards";
import { describeOrder } from "../puzzles/lineup";
import { nameOf } from "../puzzles/things";
import { makeWheels, WordLock } from "../puzzles/word-lock";
import { boardRoom, HALF, overCard, possibleRoom, rowRoom, spell, wordRoom } from "./parts";

/** What the chef makes, spelled by whatever fell in the soup. */
export const DINNERS = ["FEAST", "STEAK", "ROAST", "TOAST", "BEANS", "BASTE"] as const;

export default possibleRoom({
  id: "kitchen", number: 1, name: "Kitchen", accent: "#d9763a",
  riddle: "The kitchen is closed.\nThe kitchen disagrees.",
  look: { floor: "#d9d2c2", wall: "#e3d3b4", ceiling: "#f4ecdc", trim: "#c9705a", wood: "#8a5a3c", ground: "tiles" },
  many: 3, deep: 7, finish: "Dinner is served. Take the card before it gets cold.", locked: "Locked. It wants to know what's for dinner.",
  rooms(ctx, middle, end) {
    const { scope, riddleRng } = ctx;
    const word = pick(riddleRng, DINNERS);
    const order = spell(riddleRng, word);
    const said = (picture: (typeof order)[number]): string => `the ${nameOf(picture)}`;
    const facts = describeOrder(riddleRng, order, {
      before: (a, b) => `On the scale, ${said(b)} went down and ${said(a)} went up.`,
      middle: (a) => `The ${nameOf(a)} is neither the lightest nor the heaviest.`,
      beside: (a, b) => `The ${nameOf(a)} and ${said(b)} weigh almost the same. Nothing fits in between.`,
      oneBetween: (a, b) => `Exactly one thing's weight is between ${said(a)} and ${said(b)}.`,
    });
    // Pans over the stoves, a cold cupboard, and one sausage nobody has claimed.
    for (let i = 0; i < 6; i++) {
      const at = onRight(HALF, middle(0) + (i - 2.5) * 0.8, 2.3);
      fixed(scope, at, [-0.02, 0.02, -0.05, 0.3, 0, 0.05], "#5c4a3a");
      fixed(scope, at, [-0.2, 0.2, -0.4, -0.05, 0.01, 0.09], i % 2 ? "#b0713e" : "#4a4f52", 0.1);
    }
    for (const x of [-3.6, 3.6]) {
      scope.box("fridge", { minX: x - 0.7, maxX: x + 0.7, minY: 0, maxY: 2.1, minZ: end - 0.8, maxZ: end }, "#dfe6e6");
      scope.detail({ minX: x + 0.45, maxX: x + 0.52, minY: 0.9, maxY: 1.6, minZ: end - 0.86, maxZ: end - 0.8 }, "#8f9a9a", 0.1);
      scope.detail({ minX: x - 0.7, maxX: x + 0.7, minY: 0.74, maxY: 0.77, minZ: end - 0.81, maxZ: end - 0.8 }, "#8f9a9a");
    }
    const scales = rowRoom(ctx, middle(0), order, facts, {
      title: "The scale", clue: "Things keep falling in the soup. Line them up, lightest first.",
      heading: "Nothing here weighs what it should. Left is lightest:", after: "Everything is in order. The wall goes to wash its hands.",
    }, {
      x: 4.3, wood: "#8a5a3c", wrong: "The scale tips. Something is in the wrong pot.",
      place: (z) => {
        scope.box("stove", { minX: 3.8, maxX: HALF, minY: 0, maxY: 0.85, minZ: z - 0.5, maxZ: z + 0.5 }, "#8f9a9a");
        scope.round({ x: 4.3, z, minY: 0.85, maxY: 1.0, low: 0.24, high: 0.3 }, "#b98a5a");
        return 1.24;
      },
    });
    const shelf = boardRoom(ctx, middle(1), (rng) => dishBoard(rng), (rng) => dishBoard(rng, 16), DISH_RULES, {
      title: "The dish rack", clue: "The dishes don't get along with their own kind.", after: "Everybody has room. The wall leaves the kitchen.",
    }, 0.46);
    const lock = new WordLock(ctx, overCard(end), word, makeWheels(riddleRng, word, "ABCDEFGHIKLMNOPRSTU", CONFIG.possible.letters));
    const menu = wordRoom(lock, {
      title: "The menu", clue: "The soup starts every order. Lightest first, and only the start of each.",
      heading: "Tonight's dinner, in one word.", lines: ["The chef never writes the menu down.", "He says it's still on the stove, for anyone who looks back."], after: `${word[0]}${word.slice(1).toLowerCase()} again. The chef takes a bow.`,
    });
    return [scales, shelf, menu];
  },
});
