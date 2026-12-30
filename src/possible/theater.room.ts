import { CONFIG } from "../config";
import { pick } from "../core/rng";
import { chandelier } from "../floors/decor";
import { onLeft } from "../floors/fixtures";
import type { Picture } from "../puzzles/art";
import { shuffled } from "../puzzles/card-choice";
import { LAMP_RULES, LampBoard } from "../puzzles/lamp-board";
import { describeOrder } from "../puzzles/lineup";
import { nameOf } from "../puzzles/things";
import { WallGrid } from "../puzzles/wall-grid";
import { makeWheels, WordLock } from "../puzzles/word-lock";
import { chamber, HALF, HEIGHT, overCard, possibleRoom, rowRoom, wordRoom } from "./parts";

/** One for however many spotlights it takes. */
export const SHOWS: Readonly<Record<number, readonly string[]>> = {
  5: ["STAGE", "DRAMA", "SCENE"], 6: ["ENCORE", "TICKET", "COMEDY"], 7: ["CURTAIN", "BALCONY", "TRAGEDY"], 8: ["AUDIENCE", "APPLAUSE", "COSTUMES"], 9: ["SPOTLIGHT", "REHEARSAL", "ORCHESTRA"],
};
const GUESTS: readonly Picture[] = ["hat", "scarf", "glasses", "umbrella", "medal", "tie", "teddy", "crab"];

export default possibleRoom({
  id: "theater", number: 2, name: "Theater", accent: "#b0413a",
  riddle: "The show must go on.\nNobody can find the switch.",
  look: { floor: "#5a2f2c", wall: "#7d3f3a", ceiling: "#d9c7a8", trim: "#d9a441", wood: "#5f3a26", ground: "carpet" },
  many: 3, deep: 7, finish: "Bravo. The card would like your autograph.", locked: "Locked. It's waiting for the title.",
  rooms(ctx, middle, end) {
    const { scope, riddleRng } = ctx;
    const order = shuffled(riddleRng, GUESTS).slice(0, CONFIG.possible.seats);
    const said = (picture: Picture): string => `the ${nameOf(picture)}`;
    const facts = describeOrder(riddleRng, order, {
      end: (a) => `The aisle was right beside ${said(a)}.`,
      before: (a, b) => `From where you stand, ${said(a)} sat somewhere left of ${said(b)}.`,
      beside: (a, b) => `The ${nameOf(a)} and ${said(b)} whispered all evening, side by side.`,
      oneBetween: (a, b) => `One seat came between ${said(a)} and ${said(b)}.`,
      apart: (a, b) => `After last time, ${said(a)} won't sit next to ${said(b)}.`,
    });
    // Curtains on both sides of the poster, and a light over every room.
    for (const x of [-4.1, 4.1]) for (let i = 0; i < 6; i++) {
      scope.detail({ minX: x - 0.9 + i * 0.3, maxX: x - 0.62 + i * 0.3, minY: 0.05, maxY: HEIGHT - 0.05, minZ: end - (i % 2 ? 0.16 : 0.24), maxZ: end }, i % 2 ? "#8f2f2a" : "#b0413a", 0.08);
    }
    scope.detail({ minX: -HALF, maxX: HALF, minY: HEIGHT - 0.32, maxY: HEIGHT, minZ: end - 0.3, maxZ: end }, "#d9a441", 0.15);
    for (const room of [0, 1, 2]) chandelier(scope, { x: 0, z: middle(room) - 1.7 }, HEIGHT, "#d9a441", "#ffe6a8", 0.4);
    const seats = rowRoom(ctx, middle(0), order, facts, {
      title: "The front row", clue: "Everybody has a ticket. Nobody has the right seat.", heading: "Facing the seats, from left to right:", after: "Everyone is seated. The curtain goes down, wall and all.",
    }, {
      x: 4.2, wood: "#5f3a26", wrong: "Somebody coughs. Somebody is in the wrong seat.",
      place: (z) => {
        scope.box("seat", { minX: 3.8, maxX: 4.6, minY: 0, maxY: 0.5, minZ: z - 0.42, maxZ: z + 0.42 }, "#b0413a");
        scope.detail({ minX: 4.6, maxX: 4.75, minY: 0, maxY: 1.2, minZ: z - 0.42, maxZ: z + 0.42 }, "#8f2f2a");
        return 0.85;
      },
    });
    const { lamps: size, share, cell } = CONFIG.between;
    const spots = new LampBoard(ctx, { half: HALF, z: middle(1), size, share, cell, fits: (many) => many in SHOWS });
    const lights = chamber(spots, {
      title: "The spotlights", clue: "Light the whole stage. No star may shine on another.", heading: "The other wall has one that is done.", lines: LAMP_RULES, after: "Lights. The wall forgets its lines and leaves.",
    });
    const on = spots.puzzle.lamps.flatMap((lamp, i) => (lamp ? [i] : []));
    const word = pick(riddleRng, SHOWS[on.length]!);
    // Every square has a letter. Only the ones under a spotlight matter.
    const letters = spots.puzzle.lamps.map((_, i) => (on.includes(i) ? word[on.indexOf(i)]! : pick(riddleRng, [..."ABCDEHILMNOPRSTU"])));
    const faces = [...new Set(letters)].sort();
    new WallGrid(ctx, { at: onLeft(-HALF, middle(2), 1.6), columns: size, rows: size, cell, faces: faces.map((text) => ({ color: "#f4ecdc", mark: { text } })), start: letters.map((letter) => faces.indexOf(letter)) });
    const lock = new WordLock(ctx, overCard(end), word, makeWheels(riddleRng, word, "ABCDEGHILMNOPRSTUY", CONFIG.possible.letters));
    const title = wordRoom(lock, {
      title: "The poster", clue: "Too many letters. The spotlights knew which ones matter.",
      heading: "One word, and it was in lights.", lines: ["Read it the way you read anything. Top row first."], after: "That's the one. The audience goes wild, quietly.",
    });
    return [seats, lights, title];
  },
});
