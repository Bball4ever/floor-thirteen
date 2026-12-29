import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import { CONFIG } from "../config";
import { overlaps, type Box, type Vec3 } from "../core/physics";
import { TextPanel } from "../core/text-panel";
import { Librarian } from "../entities/librarian";
import { pick } from "../core/rng";
import { shuffled } from "../puzzles/card-choice";
import { GlassCase } from "../puzzles/case";
import { ClueHunt } from "../puzzles/clue-hunt";
import { nameOfTale, TALES, type Tale } from "../puzzles/tales";
import { nameOf, Things } from "../puzzles/things";
import type { Place } from "./furniture";
import { buildShell } from "./kit";
import { shape } from "./shapes";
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
  { x: 8.5, z: 15 },
];
/** And once the back of the library is open. */
const BACK_DESK = { x: -8.5, z: 25 };
/** The last row is shut. These two bookcases slide into it: from, to, and how far they slide. */
const SECRET = [{ minX: -10, maxX: -7.6, slide: 2.5 }, { minX: 1.8, maxX: 2.7, slide: 1 }] as const;
const SECRET_Z = 18;

/** Where the six books stand. */
const LECTERNS = [[-6, 9], [0, 9], [6, 9], [-5.5, 15], [0, 15], [5.5, 15]] as const;
/** Where the lost things are lying, on little tables. */
const TABLES = [[-8.9, 2.6], [5.8, 3.6], [9.3, 7.4], [-9.3, 11], [2.4, 16.8], [9.4, 16.7]] as const;
/** Where the torn pages may be. */
const HIDING: readonly Place[] = [
  { piece: "armchair", x: 9.3, z: 1, turn: 1 }, { piece: "coat", x: -5.5, z: 0.4, turn: 2 }, { piece: "plant", x: 3.2, z: 10.8 },
  { piece: "crate", x: -6.5, z: 13, turn: 2 }, { piece: "carton", x: 4, z: 13.1, turn: 2 }, { piece: "cabinet", x: -2.6, z: 17.1 }, { piece: "bin", x: -9.5, z: 7.4 },
];
const JOKES = ["Overdue books will be found. So will overdue guests.", "Now reading: you.", "Mysteries are shelved somewhere. Not here.", "Nothing but a very old bookmark."];

/** Books with something missing. The same number are asked about at the end. */
const TORN = 3;
/** Where the first dial is, and what a dial shows before it is turned. */
const DIAL = { x: -6.7, apart: 1.05 };
const BLANK = "\u2013";

const COLORS = ["#8a3b32", "#3f5d4a", "#b98a3e", "#4b5f86"];

const quietPlease: FloorDef = {
  id: "quiet-please",
  number: 6,
  name: "Quiet Please",
  riddle: "Say my name and you break me.",
  accent: "#3f7d5a",
  keepsake: { picture: "book", memories: ["From where I was told off for running.", "From where I was the loudest thing in the room.", "From where every story had to be put back."] },
  allows: ["copycat", "bad-lights"],
  timeBonus: CONFIG.library.timeBonus,
  build(ctx) {
    const { scope, player, rng, riddleRng, sound } = ctx;
    const c = CONFIG.library;
    const bounds = { minX: -10, maxX: 10, maxZ: 27 };
    buildShell(scope, bounds, 3.6, { floor: "#6b3f35", wall: "#7d8f6d", ceiling: "#e2d6b8", accent: "#3f7d5a", ground: "carpet" });
    const piles: { box: Box; stack: Mesh[]; down: boolean; since: number }[] = [];
    for (const { z, open, gap } of ROWS) {
      const from = open === "left" ? bounds.minX + WIDE : bounds.minX;
      const to = open === "right" ? bounds.maxX - WIDE : bounds.maxX;
      for (const [minX, maxX] of [[from, gap - GAP_HALF], [gap + GAP_HALF, to]] as const) {
        shape(scope, "books", { minX, maxX, minY: 0, maxY: 2.5, minZ: z - DEPTH, maxZ: z + DEPTH }, "#5b3b28");
      }
      const box: Box = { minX: gap - 0.35, maxX: gap + 0.35, minY: 0, maxY: 0.6, minZ: z - 0.2, maxZ: z + 0.2 };
      const stack = [0, 1, 2, 3, 4].map((i) => {
        const shift = (rng() - 0.5) * 0.12;
        const y = i * 0.12;
        return scope.box("book", { minX: gap - 0.17 + shift, maxX: gap + 0.17 + shift, minY: y, maxY: y + 0.11, minZ: z - 0.13, maxZ: z + 0.13 }, COLORS[i % 3]!, { solid: false, moves: true });
      });
      piles.push({ box, stack, down: false, since: 0 });
    }

    const cardSpots = CARD_SPOTS.map(([x, z]) => {
      shape(scope, "table", { minX: x - 0.4, maxX: x + 0.4, minY: 0, maxY: 1.05, minZ: z - 0.4, maxZ: z + 0.4 }, "#5b3b28");
      return { x, y: 1.3, z };
    });


    const lock = new GlassCase(ctx);
    const tales = shuffled(riddleRng, TALES).slice(0, LECTERNS.length);
    /** The first three lost a page and a thing, in this order. The bookcase asks about the others. */
    const torn = tales.slice(0, TORN);
    const asked = tales.slice(TORN);
    const stage = { pulled: [] as Tale[], pagesBack: false, thingsBack: false };
    /** Noise from books since the last step. */
    let bookNoise = 0;
    const wrong = (): void => {
      ctx.mistake();
      sound.thud();
      bookNoise += c.wrongStory;
    };

    const spots = shuffled(riddleRng, LECTERNS);
    const books = tales.map((tale, i) => {
      const [x, z] = spots[i]!;
      scope.box("lectern", { minX: x - 0.35, maxX: x + 0.35, minY: 0, maxY: 0.95, minZ: z - 0.3, maxZ: z + 0.3 }, "#5b3b28");
      scope.detail({ minX: x - 0.42, maxX: x + 0.42, minY: 0.95, maxY: 0.99, minZ: z - 0.36, maxZ: z + 0.36 }, "#7d5638");
      scope.detail({ minX: x - 0.03, maxX: x + 0.03, minY: 0.99, maxY: 1.6, minZ: z + 0.16, maxZ: z + 0.2 }, "#5b3b28");
      // The title, from both sides.
      for (const side of [-1, 1]) {
        new TextPanel(scope, "title", { width: 1.3, height: 0.42, size: 0.36, background: "#f2ead2", at: { x, y: 1.72, z: z + 0.18 + side * 0.03 }, facing: side < 0 ? 0 : Math.PI }).set(tale.title, "#3a2a1c");
      }
      const mesh = scope.box("story", { minX: x - 0.22, maxX: x + 0.22, minY: 1, maxY: 1.1, minZ: z - 0.2, maxZ: z + 0.12 }, COLORS[i % COLORS.length]!, { solid: false, moves: true });
      const usable: Usable = {
        spot: { x, y: 1.2, z: z - 0.05 },
        label: `Pull out ${nameOfTale(tale)}`,
        use() {
          stage.pulled.push(tale);
          mesh.position.y = 1.24;
          mesh.rotation.x = -0.5;
          sound.creak();
          bookNoise += c.book;
          if (stage.pulled.length < torn.length) return;
          if (torn.every((one, at) => one === stage.pulled[at])) {
            stage.pagesBack = true;
            sound.ding();
            return ctx.say("Much better. They seem to be missing something else.");
          }
          // Judged only once all of them are out, so there is nothing to learn from the first wrong one.
          wrong();
          putBack();
        },
      };
      return { tale, x, z, mesh, usable };
    });
    const putBack = (): void => {
      stage.pulled.length = 0;
      for (const { mesh } of books) {
        mesh.position.y = 1.05;
        mesh.rotation.x = 0;
      }
    };
    // A page that fell out of nowhere, from a story that is whole.
    const kept = pick(riddleRng, books.map(({ tale }) => tale).filter((tale) => !torn.includes(tale)));
    const hunt = new ClueHunt(ctx, HIDING, torn.map(({ quote }, i) => `Page ${i + 1}: \u201c${quote}\u201d`), JOKES, {
      spares: [`A bookmark, from a book nobody tore:\n\u201c${kept.quote}\u201d`, "Overdue: one wolf. Last seen in a nightgown."],
    });

    // Something from every story, lying around. Only three of them are wanted.
    const homes = shuffled(riddleRng, TABLES).map(([x, z]) => {
      shape(scope, "table", { minX: x - 0.3, maxX: x + 0.3, minY: 0, maxY: 0.8, minZ: z - 0.3, maxZ: z + 0.3 }, "#6b4a30");
      scope.detail({ minX: x - 0.35, maxX: x + 0.35, minY: 0.8, maxY: 0.84, minZ: z - 0.35, maxZ: z + 0.35 }, "#96653c");
      return { x, y: 1.08, z };
    });
    const wanted = torn.map(({ thing }) => thing);
    const things = new Things(ctx, tales.map(({ thing }, i) => ({ picture: thing, home: homes[i]! })), books.slice(0, TORN).map(({ x, z }) => ({ x, y: 1.3, z: z - 0.25 })));
    const slots: readonly Usable[] = things.slots.map(({ usable, spot }) => ({
      spot,
      get label() {
        return usable.label;
      },
      use() {
        usable.use();
        bookNoise += c.thing;
        if (!things.full) return;
        if (things.holds(wanted)) {
          stage.thingsBack = true;
          sound.ding();
          return ctx.say("Something clicked behind the last bookcase.");
        }
        wrong();
        things.clear();
      },
    }));
    const lying = (): readonly Usable[] => things.usables.filter((usable) => !things.slots.some((slot) => slot.usable === usable));

    // The last row has a secret: two of its bookcases slide away, if you know three numbers.
    const front = SECRET_Z - DEPTH;
    const panel = (name: string, x: number, y: number, height: number, size: number, background: string): TextPanel =>
      new TextPanel(scope, name, { width: 0.85, height, size, background, at: { x, y, z: front - 0.05 }, facing: 0 });
    const dials = asked.map(({ count }, i) => {
      const x = DIAL.x + i * DIAL.apart;
      panel(`dial-name-${i}`, x, 1.95, 0.36, 0.36, "#f2ead2").set(count.label, "#3a2a1c");
      const digit = panel(`dial-${i}`, x, 1.42, 0.55, 0.75, "#2c2c2c");
      digit.set(BLANK, "#ffd27a");
      const dial = {
        // Starts on nothing, because one of the answers may be 0.
        value: null as number | null,
        many: count.many,
        usable: {
          spot: { x, y: 1.42, z: front - 0.15 },
          label: "Turn the dial",
          use() {
            dial.value = dial.value === null ? 0 : (dial.value + 1) % 10;
            digit.set(String(dial.value), "#ffd27a");
            sound.creak();
          },
        },
      };
      return dial;
    });
    const push: Usable = {
      spot: { x: -8.8, y: 1.3, z: front - 0.15 },
      get label() {
        return stage.thingsBack ? "Push the bookcase" : "It won't move";
      },
      use() {
        if (!stage.thingsBack) return sound.thud();
        if (dials.some(({ value, many }) => value !== many)) return wrong();
        for (const { box } of secret) scope.world.solids.delete(box);
        desks.push(BACK_DESK);
        lock.unlock();
      },
    };

    // After everything solid is in place, because she learns her way around once.
    const desks: { x: number; z: number }[] = [...DESKS];
    const librarian = new Librarian(ctx, bounds, desks);
    // The secret doors come last, so she has learned the way through them, too.
    const secret = SECRET.map(({ minX, maxX, slide }) => {
      const box: Box = { minX, maxX, minY: 0, maxY: 2.5, minZ: SECRET_Z - 0.3, maxZ: SECRET_Z + 0.3 };
      const mesh = scope.box("secret", box, "#7a4f33", { moves: true });
      const width = maxX - minX;
      [0.35, 0.95, 1.55, 2.15].forEach((y, i) => {
        const row = scope.box("secret-books", { minX: -width / 2 + 0.08, maxX: width / 2 - 0.08, minY: y - 1.42, maxY: y - 1.08, minZ: -0.33, maxZ: 0.33 }, COLORS[(i + 1) % 3]!, { solid: false, moves: true });
        row.parent = mesh;
      });
      return { box, mesh, shut: mesh.position.x, open: mesh.position.x + slide };
    });
    const setPile = (pile: (typeof piles)[number], down: boolean): void => {
      pile.down = down;
      pile.since = 0;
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
      tales,
      torn,
      asked,
      books,
      things,
      dials,
      stage,
      secret,
      gates: secret.map(({ box }) => box),
      lock,
      hunt,
      /** What is left to do, and the back cover of whatever book is in front of you. */
      get notebook() {
        if (lock.open) return null;
        const { x, z } = player.pos;
        const near = books.map((book) => ({ book, away: Math.hypot(book.x - x, book.z - z) })).sort((a, b) => a.away - b.away)[0]!;
        const heading = near.away < c.readRange ? `${nameOfTale(near.book.tale)}. ${near.book.tale.summary}` : "Walk up to a book to read its back cover.";
        const { lines, enough } = hunt.notebook;
        return { heading, enough, lines: stage.pagesBack ? (stage.thingsBack ? [] : torn.map((tale) => `Something is missing from ${nameOfTale(tale)}.`)) : lines };
      },
      get clue() {
        if (lock.open) return "The end. Return your card at the front desk.";
        if (stage.thingsBack) return "The last bookcase wants three numbers. Every story knows one.";
        if (stage.pagesBack) return "Three stories lost something. Bring back what belongs in each.";
        return hunt.done ? "Pull out the books they came from. First page first." : "Someone tore pages out of three books. Find them. Quietly.";
      },
      get hints() {
        if (lock.open) return [];
        if (!stage.pagesBack) {
          if (!hunt.done) return hunt.hints;
          return ["Each page is something people say in one of these six stories.", `Page 1 is from ${nameOfTale(torn[0]!)}.`, `In order: ${torn.map(nameOfTale).join(", ")}.`];
        }
        if (!stage.thingsBack) return ["Read the summaries again. Each story needs one thing.", `${nameOfTale(torn[0]!)} wants the ${nameOf(wanted[0]!)}.`, `Bring back the ${wanted.map(nameOf).join(", the ")}. Each to its own book.`];
        return ["Every dial asks about one story. Its back cover knows the number.", `The first dial is ${dials[0]!.many}.`, `The dials are ${dials.map(({ many }) => many).join(", ")}. Then push the bookcase.`];
      },
      get carrying() {
        return things.carrying;
      },
      cardPlaced: (spot: Vec3) => lock.place(spot),
      outOfReach: () => lock.outOfReach(),
      get usables() {
        if (lock.open) return [];
        if (stage.thingsBack) return [...dials.map(({ usable }) => usable), push];
        if (stage.pagesBack) return [...lying(), ...(things.held ? slots : []), push];
        return [...hunt.usables, ...(hunt.done ? books.filter(({ tale }) => !stage.pulled.includes(tale)).map(({ usable }) => usable) : []), push];
      },
      nextStep() {
        if (lock.open) return null;
        if (!stage.pagesBack) return hunt.step ?? books[stage.pulled.length]!.usable;
        if (stage.thingsBack) return dials.find(({ value, many }) => value !== many)?.usable ?? push;
        const step = things.stepToward(wanted)!;
        const at = things.slots.findIndex(({ usable }) => usable === step);
        return at < 0 ? step : slots[at]!;
      },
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
          pile.since += dt;
          const away = Math.hypot((pile.box.minX + pile.box.maxX) / 2 - player.pos.x, (pile.box.minZ + pile.box.maxZ) / 2 - player.pos.z);
          if (pile.down && pile.since > c.restack.seconds && away > c.restack.away) setPile(pile, false);
          if (pile.down || !overlaps(body, pile.box)) continue;
          setPile(pile, true);
          sound.thud();
          made += c.pile;
        }
        librarian.update(dt, made);
        if (!lock.open) return;
        for (const { mesh, open } of secret) mesh.position.x = Math.min(open, mesh.position.x + c.slideSpeed * dt);
      },
      onHit() {
        librarian.reset();
        bookNoise = 0;
        if (!stage.pagesBack) putBack();
        for (const pile of piles) setPile(pile, false);
      },
    };
    state.onHit();
    return state;
  },
};

export default quietPlease;
