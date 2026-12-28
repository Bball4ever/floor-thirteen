import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import { CONFIG } from "../config";
import { overlaps, type Box, type Vec3 } from "../core/physics";
import { pick } from "../core/rng";
import { Librarian } from "../entities/librarian";
import { shuffled } from "../puzzles/card-choice";
import { GlassCase } from "../puzzles/case";
import { PictureSheet } from "../puzzles/pictures";
import { buildShell, hangPosters } from "./kit";
import type { FloorDef, Usable } from "./types";

/**
 * Bookcases that cross the whole room. `open` is the end with the wide way around.
 * `gap` is a short way through, but it is full of books.
 */
const ROWS = [
  { z: 6, open: "left", gap: 3.25 },
  { z: 12, open: "right", gap: -2.75 },
  { z: 18, open: "left", gap: 2.25 },
] as const;
const DEPTH = 0.45;
const WIDE = 2.4;
const GAP_HALF = 0.45;

const CARD_SPOTS = [
  [-5, 22.5],
  [0, 25],
  [6, 22.5],
  [8.5, 25],
  [8.5, 20.5],
] as const;

/** Where she may come from. She picks one far from you. */
const DESKS = [
  { x: 8.5, z: 3.5 },
  { x: -8.5, z: 15 },
  { x: 8.5, z: 9 },
  { x: -8.5, z: 25 },
  { x: 8.5, z: 15 },
];

/** Four titles each, from the beginning of the story to its end. */
export const STORIES = [
  ["SEED", "TREE", "PAPER", "BOOK"], ["DAWN", "NOON", "DUSK", "NIGHT"], ["CRAWL", "WALK", "JOG", "SPRINT"], ["WHEAT", "FLOUR", "DOUGH", "BREAD"],
  ["MATCH", "SPARK", "FIRE", "ASH"], ["BABY", "CHILD", "TEEN", "ADULT"], ["SHEEP", "WOOL", "YARN", "SCARF"], ["CLOUD", "RAIN", "PUDDLE", "SPLASH"],
  ["BREAKFAST", "LUNCH", "DINNER", "DESSERT"], ["EGG", "TADPOLE", "FROGLET", "FROG"],
] as const;
/** Where the books stand: three in the middle of the library, and one on the way there. */
const LECTERNS = [[-5.5, 15], [0, 15], [5.5, 15], [-1.5, 9]] as const;

const COLORS = ["#8a3b32", "#3f5d4a", "#b98a3e", "#4b5f86"];

const quietPlease: FloorDef = {
  id: "quiet-please",
  number: 6,
  name: "Quiet Please",
  riddle: "Say my name and you break me.",
  accent: "#3f7d5a",
  allows: ["copycat", "bad-lights"],
  timeBonus: CONFIG.library.timeBonus,
  build(ctx) {
    const { scope, player, rng, riddleRng, sound } = ctx;
    const c = CONFIG.library;
    const bounds = { minX: -10, maxX: 10, maxZ: 27 };
    buildShell(scope, bounds, 3.6, { floor: "#6b3f35", wall: "#7d8f6d", ceiling: "#e2d6b8", accent: "#3f7d5a", ground: "carpet" });
    hangPosters(scope, bounds, "#3f7d5a", [
      { wall: "door", along: -2.7, text: "Overdue books will be found.\nSo will overdue guests." },
      { wall: "door", along: 2.7, text: "Now reading:\nyou." },
      { wall: "left", along: 14, text: "Mysteries are shelved\nsomewhere." },
    ]);

    const piles: { box: Box; stack: Mesh[]; down: boolean }[] = [];
    for (const { z, open, gap } of ROWS) {
      const from = open === "left" ? bounds.minX + WIDE : bounds.minX;
      const to = open === "right" ? bounds.maxX - WIDE : bounds.maxX;
      for (const [minX, maxX] of [[from, gap - GAP_HALF], [gap + GAP_HALF, to]] as const) {
        scope.box("bookcase", { minX, maxX, minY: 0, maxY: 2.5, minZ: z - DEPTH, maxZ: z + DEPTH }, "#5b3b28");
        [0.35, 0.95, 1.55, 2.15].forEach((y, i) => {
          for (const side of [-1, 1]) {
            const face = z + side * (DEPTH + 0.01);
            scope.box("books", { minX: minX + 0.1, maxX: maxX - 0.1, minY: y - 0.17, maxY: y + 0.17, minZ: face - 0.02, maxZ: face + 0.02 }, COLORS[(i + piles.length) % 3]!, { solid: false });
          }
        });
      }
      const box: Box = { minX: gap - 0.35, maxX: gap + 0.35, minY: 0, maxY: 0.6, minZ: z - 0.2, maxZ: z + 0.2 };
      const stack = [0, 1, 2, 3, 4].map((i) => {
        const shift = (rng() - 0.5) * 0.12;
        const y = i * 0.12;
        return scope.box("book", { minX: gap - 0.17 + shift, maxX: gap + 0.17 + shift, minY: y, maxY: y + 0.11, minZ: z - 0.13, maxZ: z + 0.13 }, COLORS[i % 3]!, { solid: false, moves: true });
      });
      piles.push({ box, stack, down: false });
    }

    const cardSpots = CARD_SPOTS.map(([x, z]) => {
      scope.box("table", { minX: x - 0.4, maxX: x + 0.4, minY: 0, maxY: 1.05, minZ: z - 0.4, maxZ: z + 0.4 }, "#5b3b28");
      return { x, y: 1.3, z };
    });


    const lock = new GlassCase(ctx);
    const story: readonly string[] = pick(riddleRng, STORIES);
    const titles = shuffled(riddleRng, story);
    const sheet = new PictureSheet(scope, titles.map((text) => ({ text })), "#3f7d5a");
    /** Books pulled so far, by title. */
    const pulled: string[] = [];
    /** Noise from books since the last step. */
    let bookNoise = 0;
    const books = titles.map((title, i) => {
      const [x, z] = LECTERNS[i]!;
      scope.box("lectern", { minX: x - 0.35, maxX: x + 0.35, minY: 0, maxY: 0.95, minZ: z - 0.3, maxZ: z + 0.3 }, "#5b3b28");
      sheet.cube(i, { x, y: 1.95, z }, 0.7);
      const mesh = scope.box("story", { minX: x - 0.22, maxX: x + 0.22, minY: 0.96, maxY: 1.06, minZ: z - 0.16, maxZ: z + 0.16 }, COLORS[i]!, { solid: false, moves: true });
      const usable: Usable = {
        spot: { x, y: 1.15, z },
        label: "Pull the book",
        use() {
          if (lock.open || pulled.includes(title)) return;
          pulled.push(title);
          mesh.position.y = 1.2;
          mesh.rotation.x = -0.5;
          sound.creak();
          bookNoise += c.book;
          if (pulled.length < story.length) return;
          if (pulled.every((one, at) => one === story[at])) return lock.unlock();
          // Judged only once all of them are out, so there is nothing to learn from the first wrong one.
          ctx.mistake();
          sound.thud();
          bookNoise += c.wrongStory;
          putBack();
        },
      };
      return { title, mesh, usable };
    });
    const putBack = (): void => {
      pulled.length = 0;
      for (const { mesh } of books) {
        mesh.position.y = 1.01;
        mesh.rotation.x = 0;
      }
    };

    // After everything solid is in place, because she learns her way around once.
    const librarian = new Librarian(ctx, bounds, DESKS);
    const setPile = (pile: (typeof piles)[number], down: boolean): void => {
      pile.down = down;
      pile.stack.forEach((book, i) => {
        const spread = down ? (i - 2) * 0.32 : 0;
        const x = (pile.box.minX + pile.box.maxX) / 2;
        const z = (pile.box.minZ + pile.box.maxZ) / 2;
        book.position.set(x + spread * 0.5, down ? 0.06 : i * 0.12 + 0.055, z + spread);
        book.rotation.y = down ? i * 1.3 : 0;
      });
    };

    const state = {
      bounds,
      height: 3.6,
      cardSpots,
      librarian: librarian.stalker,
      piles,
      story,
      titles,
      pulled,
      lock,
      get clue() {
        return lock.open ? "The end. Return your card at the front desk." : "Every story has an order. Pull mine from first to last.";
      },
      cardPlaced: (spot: Vec3) => lock.place(spot),
      outOfReach: () => lock.outOfReach(),
      get usables() {
        return lock.open ? [] : books.filter(({ title }) => !pulled.includes(title)).map(({ usable }) => usable);
      },
      nextStep: () => (lock.open ? null : books.find(({ title }) => title === story[pulled.length])!.usable),
      get noise() {
        return librarian.noise;
      },
      set noise(value) {
        librarian.noise = value;
      },
      get chasing() {
        return librarian.chasing;
      },
      update(dt: number) {
        const body = player.box();
        let made = bookNoise;
        bookNoise = 0;
        for (const pile of piles) {
          if (pile.down || !overlaps(body, pile.box)) continue;
          setPile(pile, true);
          sound.thud();
          made += c.pile;
        }
        librarian.update(dt, made);
      },
      onHit() {
        librarian.reset();
        bookNoise = 0;
        if (!lock.open) putBack();
        for (const pile of piles) setPile(pile, false);
      },
    };
    state.onHit();
    return state;
  },
};

export default quietPlease;
