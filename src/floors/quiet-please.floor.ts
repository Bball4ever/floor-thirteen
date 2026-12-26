import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import { CONFIG } from "../config";
import { overlaps, type Box } from "../core/physics";
import { buildFigure } from "../entities/figure";
import { Stalker } from "../entities/stalker";
import { buildShell, hangPosters } from "./kit";
import type { FloorDef } from "./types";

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

const COLORS = ["#8a3b32", "#3f5d4a", "#b98a3e"];

const quietPlease: FloorDef = {
  id: "quiet-please",
  number: 6,
  name: "Quiet Please",
  riddle: "Say my name and you break me.",
  accent: "#3f7d5a",
  allows: ["copycat", "bad-lights"],
  build(ctx) {
    const { scope, player, rng, sound } = ctx;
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

    const mesh = buildFigure(scope, "librarian", "#2f2a35", { eyes: "#e8b04a" });
    mesh.scaling.setAll(1.12);
    const librarian = new Stalker(ctx, bounds, mesh, c);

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

    let quietFor = 0;
    const state = {
      bounds,
      height: 3.6,
      cardSpots,
      librarian,
      piles,
      /** 0 is silent. At 1 she comes, and she only gives up at 0. */
      noise: 0,
      chasing: false,
      update(dt: number) {
        const body = player.box();
        let made = 0;
        if (player.sprinting) made += dt / c.sprintFills;
        if (player.jumped) made += c.jump;
        for (const pile of piles) {
          if (pile.down || !overlaps(body, pile.box)) continue;
          setPile(pile, true);
          sound.thud();
          made += c.pile;
        }
        quietFor = made > 0 ? 0 : quietFor + dt;
        const before = state.noise;
        if (made > 0) state.noise = Math.min(1, state.noise + made);
        else if (quietFor > c.drainDelay) state.noise = Math.max(0, state.noise - dt / c.drains);
        if (before <= c.loud && state.noise > c.loud) sound.hush();
        ctx.meter("Noise", state.noise);

        if (!state.chasing && state.noise >= 1) {
          state.chasing = true;
          sound.hush();
          const far = DESKS.map((desk) => ({ desk, away: librarian.distanceFrom(desk.x, desk.z) }));
          const fair = far.filter(({ away }) => away >= c.startsAway).sort((a, b) => a.away - b.away)[0];
          const { desk } = fair ?? far.sort((a, b) => b.away - a.away)[0]!;
          librarian.place(desk.x, desk.z);
          mesh.setEnabled(true);
        }
        if (!state.chasing) return;
        if (state.noise === 0) {
          state.chasing = false;
          mesh.setEnabled(false);
          return;
        }
        if (!ctx.canBeHit()) return;
        librarian.chase(dt);
        librarian.warn();
        if (librarian.touching()) ctx.hit();
      },
      onHit() {
        state.noise = 0;
        state.chasing = false;
        mesh.setEnabled(false);
        for (const pile of piles) setPile(pile, false);
      },
    };
    state.onHit();
    return state;
  },
};

export default quietPlease;
