import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import { CONFIG } from "../config";
import { overlaps, type Box, type Vec3 } from "../core/physics";
import { TextPanel } from "../core/text-panel";
import { Librarian } from "../entities/librarian";
import { shuffled } from "../puzzles/card-choice";
import { GlassCase } from "../puzzles/case";
import { Motions } from "../core/motions";
import { describeOrder } from "../puzzles/lineup";
import { follow, PickOne, Trail, type Link } from "../puzzles/trail";
import { nameOfTale, TALES, type Tale } from "../puzzles/tales";
import { beside, onFar, wallLamp } from "./fixtures";
import { buildShell, hangPosters } from "./kit";
import { shape } from "./shapes";
import { chandelier } from "./decor";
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
/** Reading lamps along the back wall, one for each of four stories. They come on once the back is open, but nobody labeled them. */
const LAMPS = [-7, -3, 3, 7].map((x) => onFar(x, 27, 1.75));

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
  keepsake: { picture: "book" },
  /** Almost nothing. It is a library. */
  air: { beat: 1.1, beats: 12, voice: "pad", notes: [[0, -5, 5], [6, -9, 5]] },
  allows: ["copycat", "bad-lights"],
  stage: 1,
  timeBonus: CONFIG.library.timeBonus,
  build(ctx) {
    const { scope, player, rng, riddleRng, sound } = ctx;
    const c = CONFIG.library;
    const bounds = { minX: -10, maxX: 10, maxZ: 27 };
    buildShell(scope, bounds, 3.6, { floor: "#6b3f35", wall: "#7d8f6d", ceiling: "#e2d6b8", accent: "#3f7d5a", ground: "carpet" });
    for (const z of [9, 15]) for (const x of [-3, 3]) chandelier(scope, { x, z }, 3.6, "#3f7d5a", "#f4e3a0", 0.6);
    for (const { aside, from, to } of c.rugs) {
      const rug = (inset: number, top: number, color: string): void =>
        void scope.box("rug", { minX: -aside + inset, maxX: aside - inset, minY: 0, maxY: top, minZ: from + inset, maxZ: to - inset }, color, { solid: false });
      rug(0, 0.012, "#d9b05a");
      rug(0.12, 0.016, "#2f5d48");
      rug(0.3, 0.02, "#3f7d5a");
    }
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

    // Hangs over the gap that leads to the stories.
    const first = ROWS[0];
    new TextPanel(scope, "story-time", { width: 3.4, height: 0.7, size: 0.36, background: "#f2ead2", frame: "#3f7d5a", at: { x: first.gap, y: 2.95, z: first.z - DEPTH - 0.03 }, facing: 0 }).set("STORY TIME\nSix books, in the next two rows", "#3a2a1c");
    const lock = new GlassCase(ctx);
    const tales = shuffled(riddleRng, TALES).slice(0, LECTERNS.length);
    /** The first three lost a page, in this order. The bookcase asks about the others. */
    const torn = tales.slice(0, TORN);
    const asked = tales.slice(TORN);
    const stage = { pulled: [] as Tale[], get pagesBack() { return this.pulled.length === torn.length; } };
    /** Noise from books since the last step. */
    let bookNoise = 0;
    const motions = new Motions();
    hangPosters(scope, bounds, "#3f7d5a", [
      { wall: "left", along: 9, text: "Overdue books\nwill be found.\nSo will guests." },
      { wall: "right", along: 1.2, text: "Running?\nOnly on\nthe rugs." },
      { wall: "right", along: 22.8, text: "Our rugs are thick.\nThey swallow\nevery step." },
    ]);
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
      const pull = (): void => {
        stage.pulled.push(tale);
        mesh.position.y = 1.24;
        mesh.rotation.x = -0.5;
        bookNoise += c.book;
        trail.solve(stage.pulled.length - 1);
        if (!stage.pagesBack) return sound.flip();
        sound.ding();
        ctx.say("Something clicked behind the last bookcase.");
      };
      return { tale, x, z, mesh, pull, spot: { x, y: 1.2, z: z - 0.05 }, label: `Pull out ${nameOfTale(tale)}` };
    });
    // Every page is asked about all the books that are still in their places.
    const pages = torn.map((tale, i) => {
      const still = books.filter((book) => !torn.slice(0, i).includes(book.tale)).map(({ tale: told, spot, label }) => ({ tale: told, spot: { ...spot }, label }));
      return new PickOne(ctx, still, still.findIndex((book) => book.tale === tale), () => books[i]!.pull(), "That page is from another story.", () => {
        sound.thud();
        bookNoise += c.wrongStory;
      });
    });
    // Reading tables, with somebody's books still on them.
    for (const [i, [x, z]] of TABLES.entries()) {
      shape(scope, "table", { minX: x - 0.3, maxX: x + 0.3, minY: 0, maxY: 0.8, minZ: z - 0.3, maxZ: z + 0.3 }, "#6b4a30");
      scope.detail({ minX: x - 0.35, maxX: x + 0.35, minY: 0.8, maxY: 0.84, minZ: z - 0.35, maxZ: z + 0.35 }, "#96653c");
      for (let n = 0; n <= i % 3; n++) scope.detail({ minX: x - 0.18 + n * 0.02, maxX: x + 0.16 + n * 0.02, minY: 0.84 + n * 0.08, maxY: 0.91 + n * 0.08, minZ: z - 0.13, maxZ: z + 0.12 }, COLORS[(i + n) % COLORS.length]!);
    }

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
    let opened = false;
    // The end of the story. One of four lamps has the key to the case under its shade.
    const told = shuffled(riddleRng, tales).slice(0, LAMPS.length);
    const lit = Math.floor(riddleRng() * told.length);
    const shelving = describeOrder(riddleRng, told, {
      middle: (a) => `${a.short} is not at an end.`,
      end: (a) => `${a.short} is at one end.`,
      before: (a, b) => `${a.short} is somewhere left of ${b.short}.`,
      beside: (a, b) => `${a.short} is right beside ${b.short}.`,
      apart: (a, b) => `${a.short} is not beside ${b.short}.`,
    });
    const lamps = LAMPS.map((at, i) => {
      new TextPanel(scope, "lamp-title", { width: 0.42, height: 0.42, size: 0.7, background: "#f2ead2", at: beside(at, 0, -0.5, 0.02), facing: at.facing }).set(String(i + 1), "#3a2a1c");
      return wallLamp(scope, motions, at, { lit: false, under: i === lit ? "key" : undefined });
    });
    const shades = new PickOne(ctx, lamps.map(({ spot }, i) => ({ spot, label: `Look under lamp ${i + 1}` })), lit, () => {
      lamps[lit]!.open();
      lock.unlock();
      trail.solve(TORN + 1);
    }, "Only a bulb. That lamp belongs to another story.", () => (bookNoise += c.wrongStory));
    const push: Usable = {
      spot: { x: -8.8, y: 1.3, z: front - 0.15 },
      label: "Push the bookcase",
      use() {
        if (opened) return;
        if (dials.some(({ value, many }) => value !== many)) {
          wrong();
          return ctx.say("The bookcase shudders. Those aren't its numbers.");
        }
        for (const { box } of secret) scope.world.solids.delete(box);
        desks.push(BACK_DESK);
        for (const lamp of lamps) lamp.light(true);
        opened = true;
        sound.ding();
        ctx.say("Something heavy just slid out of your way.");
        trail.solve(TORN);
      },
    };
    const trail: Trail = new Trail([
      ...torn.map((tale, i): Link => ({
        where: "Six books stand open on their own, in the next two rows. Pull out the one this page is from.",
        clue: `Torn page ${i + 1}: \u201c${tale.quote}\u201d`, placed: i > 0,
        note: i ? undefined : "Six storybooks lie open: three past the first shelves, three past the second. This page fell out of one.",
        get usables() { return pages[i]!.usables; },
        get step() { return pages[i]!.step; },
        hints: ["Somebody says it in one of these six stories. Pull out that book.", "Walk up to a book to read its back cover.", `It's from ${nameOfTale(tale)}.`],
      })),
      {
        where: "The shut bookcase at the back. Each dial asks about one book. Then push the bookcase on the left.",
        clue: "The last bookcase wants three numbers. The other books know.",
        get usables() { return [...dials.map(({ usable }) => usable), push]; },
        get step() { return dials.find(({ value, many }) => value !== many)?.usable ?? push; },
        hints: ["Every dial asks about one story. Its back cover knows the number.", `The first dial is ${asked[0]!.count.many}.`, `The dials are ${asked.map(({ count }) => count.many).join(", ")}. Then push the bookcase.`],
      },
      {
        where: "The back wall. Which story ends this way? Your notes say which lamp is whose. Look under that one.",
        clue: `\u201c${told[lit]!.ending}\u201d Look under that story's lamp.`, placed: true,
        note: `Four lamps, from left to right:\n${shelving.map(({ text }) => text).join("\n")}`,
        get usables() { return shades.usables; },
        get step() { return shades.step; },
        hints: [`That is how ${told[lit]!.short} ends.`, `From the left: ${told.map(({ short }) => short).join(", ")}.`, `Look under lamp ${lit + 1}.`],
      },
      {
        where: "The glass case is open. Walk, or run only on the rugs.",
        clue: "The end. Return your card at the front desk.",
        hints: ["Loud things bring the librarian. Running is loud.", "Watch the noise meter, and walk when it fills.", "Both ways through the last bookcase stay open."],
      },
    ]);

    // After everything solid is in place, because she learns her way around once.
    const desks: { x: number; z: number }[] = [...DESKS];
    const librarian = new Librarian(ctx, bounds, desks, (x, z) => c.rugs.some(({ aside, from, to }) => Math.abs(x) < aside && z > from && z < to));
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

    const state = follow(trail, {
      bounds,
      height: 3.6,
      cardSpots,
      librarian: librarian.stalker,
      piles,
      tales,
      torn,
      asked,
      books,
      dials,
      stage,
      secret,
      gates: secret.map(({ box }) => box),
      lock,
      told,
      shelving,
      get opened() {
        return opened;
      },
      cardPlaced: (spot: Vec3) => lock.place(spot),
      outOfReach: () => lock.outOfReach(),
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
        motions.update(dt);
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
        if (!opened) return;
        for (const { mesh, open } of secret) mesh.position.x = Math.min(open, mesh.position.x + c.slideSpeed * dt);
      },
      onHit() {
        librarian.reset();
        bookNoise = 0;
        for (const pile of piles) setPile(pile, false);
      },
    });
    state.onHit();
    const read = new Set<Tale>();
    // The notebook also has the back cover of whatever book is in front of you.
    return Object.defineProperty(state, "notebook", {
      get() {
        const { x, z } = player.pos;
        const near = books.map((book) => ({ book, away: Math.hypot(book.x - x, book.z - z) })).sort((a, b) => a.away - b.away)[0]!;
        if (near.away < c.readRange) read.add(near.book.tale);
        // Whatever the dials ask about is kept, so nobody has to walk back to a book they have read.
        const kept = trail.at === TORN ? asked.filter((tale) => read.has(tale) && (near.away >= c.readRange || tale !== near.book.tale)).map((tale) => `${nameOfTale(tale)}. ${tale.summary}`) : [];
        const heading = near.away < c.readRange ? `${nameOfTale(near.book.tale)}. ${near.book.tale.summary}` : opened ? "" : "Walk up to a book to read its back cover.";
        return { ...trail.notebook, lines: kept.length ? kept : trail.notebook.lines, heading };
      },
    });
  },
};

export default quietPlease;
