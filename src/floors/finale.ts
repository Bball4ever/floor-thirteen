import { CONFIG } from "../config";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import { Motions } from "../core/motions";
import type { Vec3 } from "../core/physics";
import { pick } from "../core/rng";
import { TextPanel } from "../core/text-panel";
import type { CardChoice } from "../puzzles/card-choice";
import { shuffled } from "../puzzles/card-choice";
import type { Picture } from "../puzzles/art";
import { makeOdd, makeSeats, makeSizes, MIRRORED } from "../puzzles/finale";
import { Order, plates } from "../puzzles/locks";
import { PictureSheet } from "../puzzles/pictures";
import { nameOf } from "../puzzles/things";
import { Trail, type Link } from "../puzzles/trail";
import { beside, hangPictures, onFar, onNear, treasure } from "./fixtures";
import { armchair, plant } from "./furniture";
import { drawers, Hiding } from "./hiding";
import type { FloorContext, Usable } from "./types";

const PLAYERS: readonly Picture[] = ["queen", "rook", "bishop", "knight"];
/** On the first torn wall, right of the cubicle. */
const PORTRAITS = [2.2, 4, 5.8, 7.6].map((x) => onFar(x, 12.4, 1.6));
/** Beside the elevator, low enough to pull. */
const DRAWERS = [4.3, 5.1, 5.9, 6.7].map((x) => onNear(x, 0, 1.05));
/** On the back of the first torn wall. */
const SIZES = [0.6, 2.2, 3.8, 5.4].map((x) => onNear(x, 12.8, 1.5));
/** The four plants, and the way there from the wall with the sizes. */
const PLANTS = [
  { x: 9.5, z: 25.3, by: [[8.6, 15.8], [8.6, 23.4]], place: "by the second torn wall, on the elevator's right" },
  { x: -5.5, z: 25.3, by: [[2, 15.8], [2, 22.7], [-4.8, 23.4]], place: "by the second torn wall, on the elevator's left" },
  { x: 14.2, z: 15.6, by: [[8.6, 15.2]], place: "against the building's right wall, near the first gap" },
  { x: -8.2, z: 13.9, by: [], place: "right behind the first torn wall, on the left" },
] as const;
const STEPS_FROM = [3, 14.1] as const;
/** On the back of the second torn wall. */
const ODD = [3, 4.7, 6.4, 8.1].map((x) => onNear(x, 26.4, 1.6));
/** Five chairs in a row along the far wall. */
const CHAIRS = [-7, -5.6, -4.2, -2.8, -1.4].map((x) => ({ x, z: 39.3 }));
const PARTS = ["front", "middle", "back"] as const;
/** Two puzzles and a keycard for each part of the building. */
const EACH = 3;

/** One long puzzle through the whole wrecked building. Every trick in it is from a floor below. */
export class Finale {
  readonly trail: Trail;
  /** What it was all set to, for tests. */
  readonly answers;
  private readonly motions = new Motions();
  private readonly solved: boolean[] = Array.from({ length: PARTS.length * EACH }, () => false);
  /** Keycards that were in hand once, and dropped. */
  private readonly dropped = new Set<number>();
  private readonly glass: readonly (readonly Mesh[])[];
  private readonly prints: Mesh;

  constructor(private readonly ctx: FloorContext, stands: readonly (readonly Vec3[])[], choices: readonly CardChoice<Picture>[], riddles: readonly (readonly string[])[]) {
    const { scope, riddleRng: rng } = ctx;
    const { motions } = this;
    const calm = CONFIG.breather.reach;

    // Every stand is under glass until the way to it is worked out.
    this.glass = stands.map((spots) => spots.map(({ x, y, z }) => {
      const mesh = scope.own(CreateBox("glass", { size: CONFIG.puzzle.caseSize * 1.08 }, scope.scene), "#e0c98a", 0.2);
      mesh.material!.alpha = 0.35;
      mesh.position.set(x, y, z);
      return mesh;
    }));
    /** The last puzzle of a part: a key, and the glass goes up. */
    const opens = (part: number, key: { find(): void }) => (): void => {
      key.find();
      for (const mesh of this.glass[part]!) mesh.setEnabled(false);
      this.solve(part * EACH + 1);
      // Otherwise the break that begins now says it.
      if (this.trail.done) ctx.say(this.news);
    };

    // 1. The Chess Club: four players, and what each has to say.
    const ladder = shuffled(rng, PLAYERS);
    const hung = shuffled(rng, PLAYERS);
    const champion = hung.indexOf(ladder[0]!);
    const word = pick(rng, MIRRORED);
    const portraits = hangPictures(scope, motions, hung.map((picture) => ({ picture })), PORTRAITS, "#8a5a3c", (i) => ({ name: `the ${nameOf(hung[i]!)}` }));
    hung.forEach((name, i) => {
      const beat = ladder[ladder.indexOf(name) + 1];
      new TextPanel(scope, "boast", { width: 1.35, height: 0.4, size: 0.4, background: "#f2ead2", at: beside(PORTRAITS[i]!, 0, 0.72, 0.005), facing: PORTRAITS[i]!.facing })
        .set(`${nameOf(name).toUpperCase()}: I beat\n${beat ? `the ${nameOf(beat)}.` : "nobody."}`, "#3a2a1c");
    });
    const club = new Hiding(ctx, rng, "talker", portraits.map(({ spot, label, open }, i) => ({ spot, label, open: () => open(i === champion ? `Mirror,\nmirror:\n${word.note}` : "I lost.\nAsk who won.") })), champion, () => this.solve(0));

    // 2. The store's mirror: the same letters on every drawer, and only one word reads the other way.
    const names = shuffled(rng, word.drawers);
    const backward = names.indexOf(word.answer);
    const firstKey = treasure(scope, motions, "key", { ...beside(DRAWERS[backward]!, 0, 0.25, 0.3) });
    const letters = new Hiding(ctx, rng, "drawer", drawers(scope, motions, names, DRAWERS, "#8a6a48"), backward, opens(0, firstKey));

    // 3. Budget Cuts: from the smallest to the biggest.
    const sizes = makeSizes(rng);
    const lined = shuffled(rng, sizes);
    plates(ctx, lined.map((picture) => ({ picture })), SIZES, "#8c3f4f", 0.6);
    const growing = new Order(ctx, sizes.map((picture) => lined.indexOf(picture)), {
      places: SIZES, label: (i) => `Press the ${nameOf(lined[i]!)}`, wrong: "That's not how things grow.", lamp: [0.42, 0],
      onSolved: () => this.solve(EACH),
    });

    // 4. Nobody's footprints, to one of the plants.
    const potted = Math.floor(rng() * PLANTS.length);
    PLANTS.forEach((at) => plant(scope, at));
    this.prints = this.walk([STEPS_FROM, ...PLANTS[potted]!.by, [PLANTS[potted]!.x, PLANTS[potted]!.z]]);
    this.prints.setEnabled(false);
    const secondKey = treasure(scope, motions, "key", { ...PLANTS[potted]!, y: 1.2 });
    const pots = new Hiding(ctx, rng, "plant", PLANTS.map(({ x, z }) => ({ spot: { x, y: 0.8, z }, label: "Look behind the plant" })), potted, opens(1, secondKey));

    // 5. Small Talk: three who belong together, and one who doesn't.
    const { name: kind, pictures: four, odd } = makeOdd(rng);
    const odds = hangPictures(scope, motions, four.map((picture) => ({ picture })), ODD, "#5f8a83", (i) => ({ name: `the ${nameOf(four[i]!)}` }));
    const talk = new Hiding(ctx, rng, "talker", odds.map(({ spot, label, open }, i) => ({ spot, label, open: () => open(i === odd ? "Take a\nseat in\nthe back." : "I fit in\njust fine.") })), odd, () => this.solve(2 * EACH));

    // 6. Lost and Found: the right chair.
    const seats = makeSeats(rng);
    const seated = new PictureSheet(scope, seats.pictures.map((picture) => ({ picture })), "", null);
    CHAIRS.forEach(({ x, z }, i) => {
      armchair(scope, { x, z });
      seated.flat(i, { x, y: 0.72, z: z - 0.05 }, 0, 0.5).billboardMode = Mesh.BILLBOARDMODE_Y;
    });
    const under = CHAIRS.map(({ x, z }) => ({ x, y: 0.3, z: z - 0.46 }));
    const lastKey = treasure(scope, motions, "key", { ...under[seats.right]!, y: 0.6, z: under[seats.right]!.z - 0.1 });
    const chairs = new Hiding(ctx, rng, "chair", under.map((spot, i) => ({ spot, label: `Look under the ${nameOf(seats.pictures[i]!)}'s chair` })), seats.right, opens(2, lastKey));

    const lock = (of: { readonly usables: readonly Usable[]; readonly step: Usable | null }, words: Pick<Link, "clue" | "where" | "hints" | "note">): Link => ({
      ...words, calm, placed: true, get usables() { return of.usables; }, get step() { return of.step; },
    });
    const card = (part: number): Link => {
      const choice = choices[part]!;
      return {
        calm, near: stands[part]!,
        get clue() { return riddles[part]![choice.answer]!; },
        where: `The stands in the ${PARTS[part]} of the building. Take the keycard under the picture the riddle is about.`,
        get hints() { return [`Part ${part + 1}: the riddle is about a picture over one of the cards.`, `All of them are in the ${PARTS[part]} of the building.`, `It's the ${nameOf(choice.item)}.`]; },
      };
    };
    const line = (all: readonly Picture[]): string => all.map(nameOf).join(", ");
    this.answers = { champion: ladder[0]!, word, sizes, plant: potted, odd: four[odd]!, seats };
    this.trail = new Trail([
      lock(club, {
        clue: "Four chess players, one champion. Look behind whoever nobody beat.",
        where: "The four portraits on the first torn wall, straight ahead and to the right. Read what each one says.",
        hints: ["Each one says who they beat.", "Nobody says they beat the champion.", `Look behind the ${nameOf(ladder[0]!)}.`],
      }),
      lock(letters, {
        clue: `"${word.note}", says the mirror. Mirrors read from right to left.`,
        where: "The four drawers beside the elevator, on the right as you leave it. Open the word that is the note read backward.",
        note: `Behind the champion it said: ${word.note}.`,
        hints: ["All four drawers use the same letters.", "Start at the last letter and read back to the first.", `Open drawer ${word.answer}.`],
      }),
      card(0),
      lock(growing, {
        clue: "Everyone here has shrunk. Line them up the way they really are.",
        where: "Behind the first torn wall. Press the four pictures by their size in real life, smallest first.",
        hints: ["Think of the real things, not the pictures.", `The smallest is the ${nameOf(sizes[0]!)}.`, `${line(sizes)}.`],
      }),
      lock(pots, {
        clue: "Nobody was here. Nobody went to look at a plant.",
        where: "Footprints start by the four pictures. Follow them to one of the plants, and look behind it.",
        hints: ["There are new footprints on the floor.", "They start where you pressed the pictures, and stop at a plant.", `It's the plant ${PLANTS[potted]!.place}.`],
      }),
      card(1),
      lock(talk, {
        clue: `Three of these are ${kind}. Look behind the odd one.`,
        where: "The four pictures behind the second torn wall. One of them doesn't belong with the others.",
        hints: ["Go through either gap in the second wall, then look back.", `Which one isn't one of the ${kind}?`, `Look behind the ${nameOf(four[odd]!)}.`],
      }),
      lock(chairs, {
        clue: seats.clue,
        where: "Five chairs stand along the wall at the very back. Each has something on it. Look under the one the clue describes.",
        hints: ["The chairs are against the far wall, on the left.", "Two chairs are between them. One of those is ruled out.", `Look under the ${nameOf(seats.pictures[seats.right]!)}'s chair.`],
      }),
      card(2),
    ]);
  }

  /** Is this stand still under glass? */
  shut(spot?: Vec3): boolean {
    const under = this.glass.find((all) => all.some(({ position }) => !!spot && position.x === spot.x && position.z === spot.z));
    return !!under && under[0]!.isEnabled();
  }

  /** What to say when something was just solved. */
  get news(): string {
    const { at, done } = this.trail;
    const breath = "Everything stops to catch its breath.";
    if (at % EACH !== EACH - 1) return `${breath} You may, too.`;
    const glass = `The glass in the ${PARTS[Math.floor(at / EACH)]} is gone.`;
    return done ? glass : `${glass} ${breath}`;
  }

  private solve(i: number): void {
    this.solved[i] = true;
    this.sync();
  }

  /** A dropped keycard has to be picked up again some time, but the puzzle goes on without it. Everything solved stays solved. */
  taken(part: number, has: boolean): void {
    const i = part * EACH + 2;
    if (has) this.dropped.delete(i);
    else if (this.solved[i]) this.dropped.add(i);
    this.solved[i] = has;
    this.sync();
  }

  private sync(): void {
    const next = this.solved.findIndex((done, i) => !done && !this.dropped.has(i));
    // Then whatever was dropped on the way, the one nearest home last.
    this.trail.at = next >= 0 ? next : Math.max(...this.dropped, 0) || this.solved.length - 1;
  }

  update(dt: number): void {
    this.motions.update(dt);
    if (this.trail.at === 4) this.prints.setEnabled(true);
  }

  /** A left foot and a right foot, all along the way. */
  private walk(points: readonly (readonly [number, number])[]): Mesh {
    const { scope } = this.ctx;
    const { stride, stops } = CONFIG.finale.prints;
    return scope.cluster("prints", { x: points[0]![0], y: 0, z: points[0]![1] }, () => {
      let side = 1;
      points.slice(1).forEach(([toX, toZ], i) => {
        const [x, z] = points[i]!;
        const long = Math.hypot(toX - x, toZ - z);
        const [dx, dz] = [(toX - x) / long, (toZ - z) / long];
        // The last ones stop short of the pot.
        for (let gone = stride / 2; gone < long - (i === points.length - 2 ? stops : 0); gone += stride) {
          side = -side;
          const [px, pz] = [x + dx * gone + dz * side * 0.13, z + dz * gone - dx * side * 0.13];
          const [wide, deep] = [0.06 + Math.abs(dx) * 0.08, 0.06 + Math.abs(dz) * 0.08];
          scope.detail({ minX: px - wide, maxX: px + wide, minY: 0.013, maxY: 0.02, minZ: pz - deep, maxZ: pz + deep }, "#f2ead2", 0.5);
        }
      });
    });
  }
}
