import { CONFIG } from "../config";
import { pick } from "../core/rng";
import { Armor } from "../entities/armor";
import { wallText } from "../floors/chambers";
import { beside, fixed, onLeft, onRight } from "../floors/fixtures";
import type { FloorContext } from "../floors/types";
import type { Picture } from "../puzzles/art";
import { shuffled } from "../puzzles/card-choice";
import { describeOrder } from "../puzzles/lineup";
import { PictureSheet } from "../puzzles/pictures";
import { nameOf } from "../puzzles/things";
import { makeWheels, WordLock } from "../puzzles/word-lock";
import { chamber, HALF, overCard, possibleRoom, spell, wordRoom, type Words } from "./parts";

const WORDS = ["MASK", "BUST", "TOMB", "HORN", "BONE", "RUBS"] as const;

/** Plates in the floor that only something heavy can press, and something heavy that would like to meet you. */
function plates(ctx: FloorContext, middle: number, deep: number, spots: readonly { readonly x: number; readonly z: number }[], pictures: readonly Picture[], says: Words) {
  const { scope, sound } = ctx;
  const { plate } = CONFIG.possible.armor;
  const half = plate / 2;
  const sheet = new PictureSheet(scope, pictures.map((picture) => ({ picture })), "#8a6a2c", "#e0c98a");
  const lit = spots.map(({ x, z }, i) => {
    scope.detail({ minX: x - half - 0.06, maxX: x + half + 0.06, minY: 0, maxY: 0.01, minZ: z - half - 0.06, maxZ: z + half + 0.06 }, "#5f4a2a");
    sheet.lying(i, { x, y: 0.03, z }, plate);
    const frame = scope.box("lit", { minX: x - half - 0.14, maxX: x + half + 0.14, minY: 0, maxY: 0.006, minZ: z - half - 0.14, maxZ: z + half + 0.14 }, "#8fd08a", { solid: false, glow: 0.9 });
    frame.setEnabled(false);
    return frame;
  });
  const yard = { minX: -HALF, maxX: HALF, minZ: middle - deep / 2 + 0.2, maxZ: middle + deep / 2 - 0.2 };
  // Never right by the elevator, where people arrive.
  const armor = new Armor(ctx, middle < deep ? { ...yard, minZ: 2.2 } : yard, { x: 0, z: middle + deep / 2 - 1.4 });
  // Once a plate is down, it says which one it was.
  const numbers = pictures.length > 1 ? new PictureSheet(scope, pictures.map((_, i) => ({ text: `${i + 1}` })), "#8a6a2c", "#8fd08a") : null;
  const counted = numbers ? spots.map(({ x, z }, i) => {
    const mesh = numbers.lying(i, { x: x + half + 0.4, y: 0.03, z }, 0.42);
    mesh.setEnabled(false);
    return mesh;
  }) : [];
  let pressed = 0;
  let on = -1;
  const show = (): void => [lit, counted].forEach((all) => all.forEach((mesh, i) => mesh.setEnabled(i < pressed)));
  const over = (x: number, z: number): number => spots.findIndex((spot) => Math.abs(spot.x - x) < half && Math.abs(spot.z - z) < half);
  let light = -1;
  return {
    armor, spots,
    get pressed() { return pressed; },
    ...chamber({
      usables: [], step: null,
      get done() { return pressed === spots.length; },
      update(dt) {
        const { x, z } = ctx.player.pos;
        const mine = over(x, z);
        if (mine >= 0 && mine !== light && mine >= pressed) ctx.say("Nothing happens. You had a light breakfast.");
        light = mine;
        armor.update(dt);
        const now = over(armor.x, armor.z);
        if (now === on) return;
        on = now;
        if (now < 0 || now < pressed) return;
        if (now === pressed) {
          pressed++;
          sound.ding();
          if (pressed === spots.length) armor.resting = true;
        } else {
          pressed = 0;
          sound.thud();
          ctx.say("Wrong one. The plates all pop back up.");
        }
        show();
      },
      onHit() {
        armor.reset();
        on = -1;
      },
    }, says),
    get done() { return pressed === spots.length; },
  };
}

export default possibleRoom({
  id: "museum", number: 5, name: "Museum at Night", accent: "#c9a24a",
  riddle: "Please don't touch the exhibits.\nOne of them would like to touch you.",
  look: { floor: "#5b5148", wall: "#6d6a78", ceiling: "#b9b4a8", trim: "#c9a24a", wood: "#5a4030", ground: "tiles" },
  many: 3, deep: 9, finish: "The night guard nods. Take the card, and mind the armor.", locked: "Locked. The armor already spelled it out.",
  rooms(ctx, middle, end) {
    const { scope, riddleRng } = ctx;
    // Flat against the walls, so the armor always has room to walk.
    const shown: readonly Picture[] = ["queen", "giraffe", "moon", "ostrich", "king", "fish", "crab", "eye", "rower", "candle", "chair", "bishop"];
    const gallery = new PictureSheet(scope, shown.map((picture) => ({ picture })), "#c9a24a");
    shown.forEach((_, i) => {
      const z = 2 + Math.floor(i / 2) * 4.4;
      const at = i % 2 ? onRight(HALF, z, 1.75) : onLeft(-HALF, z, 1.75);
      if (z > middle(1) + 4.5 && !(i % 2)) return;
      fixed(scope, at, [-0.55, 0.55, -0.55, 0.55, 0, 0.03], "#8a6a2c");
      gallery.flat(i, beside(at, 0, 0, 0.04), at.facing, 0.98);
      fixed(scope, at, [-0.22, 0.22, -0.78, -0.66, 0, 0.02], "#d9b05a", 0.2);
    });
    const word = pick(riddleRng, WORDS);
    const order = spell(riddleRng, word);
    const side = riddleRng() < 0.5 ? -1 : 1;
    const first = plates(ctx, middle(0), 9, [{ x: side * 2.2, z: middle(0) + 0.6 }], ["knight"], {
      title: "The armor", clue: "The plate in the floor wants somebody heavier than you.", heading: "A sign by the door:",
      lines: ["The armor walks straight at whoever it sees.", "It doesn't look where it steps. You could."], after: "The armor sits down for a moment. So does the wall.",
    });
    const said = (picture: Picture): string => `the ${nameOf(picture)}`;
    // Every picture is named at least once, so nobody has to guess what it is.
    const named = [...order].map(nameOf).sort();
    const stops = `Four stops: the ${named.slice(0, 3).join(", the ")} and the ${named[3]}.`;
    const facts = describeOrder(riddleRng, order, {
      end: (a) => `The tour either starts or ends at ${said(a)}.`,
      before: (a, b) => `See ${said(a)} sometime before ${said(b)}.`,
      oneBetween: (a, b) => `There's exactly one stop between ${said(a)} and ${said(b)}.`,
      beside: (a, b) => `Go straight from one to the other: ${said(a)} and ${said(b)}.`,
    });
    const corners = shuffled(riddleRng, [-1, 1].flatMap((x) => [-1, 1].map((z) => ({ x: x * 2.7, z: middle(1) + z * 2.1 }))));
    const tour = plates(ctx, middle(1), 9, corners, order, {
      title: "The tour", clue: "The armor missed the tour. Show it around, in the right order.", heading: "The tour goes like this:",
      lines: [stops, ...facts.map(({ text }) => text)], after: "The tour is over. The armor would like to buy a postcard.",
    });
    wallText(ctx, onLeft(-HALF, middle(2), 1.6), "OUR FOUNDER\nnever wrote anything down.\nHe only remembered\nhow things began.", 2.4, 1.3, 0.14);
    const lock = new WordLock(ctx, overCard(end), word, makeWheels(riddleRng, word, "ABDEHIKMNORSTU", CONFIG.possible.letters));
    const plaque = wordRoom(lock, {
      title: "The empty plaque", clue: "Four stops, one word. Remember how each one begins.", heading: "Everything on the tour was in order.",
      lines: [stops, "The plates behind you are still down, each with its number."], after: `${word[0]}${word.slice(1).toLowerCase()}. The founder would be proud, if he remembered.`,
    });
    return [first, tour, plaque];
  },
});
