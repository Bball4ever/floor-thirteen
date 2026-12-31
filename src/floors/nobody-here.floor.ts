import { CONFIG } from "../config";
import type { Vec3 } from "../core/physics";
import { buildFigure } from "../entities/figure";
import { Footprints } from "../entities/footprints";
import { Stalker } from "../entities/stalker";
import { GlassCase } from "../puzzles/case";
import { Motions } from "../core/motions";
import { TextPanel } from "../core/text-panel";
import { canSee } from "../core/view";
import { shuffled } from "../puzzles/card-choice";
import { BLANKS, lineOf, lyingAround, POEM, writePoem } from "../puzzles/poem";
import { nameOf, Things } from "../puzzles/things";
import { Breather, follow, PickOne, Trail, type Link } from "../puzzles/trail";
import { beside, fixed, onLeft, onNear, onRight, wallLamp } from "./fixtures";
import { buildRope, buildShell, hangPosters } from "./kit";
import { shape } from "./shapes";
import { balloon, garland } from "./decor";
import type { FloorDef } from "./types";

/** Too high to see over without jumping: minX, maxX, minZ, maxZ. */
const PARTITIONS = [
  [-6.5, -2.5, 4, 4.15], [2.5, 6.5, 4, 4.15],
  [-0.08, 0.08, 5, 9],
  [-7, -3.5, 8.5, 8.65], [3.5, 7, 8.5, 8.65],
  [-6.5, -6.35, 11, 15], [6.35, 6.5, 11, 15],
  [-3, 3, 12, 12.15],
  [-3.08, -2.92, 12.15, 14.5], [2.92, 3.08, 12.15, 14.5],
  [-7.5, -4, 17.5, 17.65], [4, 7.5, 17.5, 17.65],
  [-3, -2.85, 19, 22], [2.85, 3, 19, 22],
] as const;

const DESKS = [[-9.3, 6.2], [9.3, 6.2], [-4.8, 13], [4.8, 13], [-9.3, 21], [9.3, 21]] as const;
const CARD_STANDS = [[-6.5, 24.8], [-2.5, 24.8], [2.5, 24.8], [6.5, 24.8]] as const;
/** Where it waits, and where it goes after catching someone. */
const LAIR = { x: 0, z: 21 };
/** Where else it can turn up after a break, when someone stands close to its lair. */
const ELSEWHERE = [{ x: 0, z: 10 }, { x: -8.5, z: 5.5 }, { x: 8.5, z: 10.5 }];

/** The poem, by the elevator, and a board of words for each blank. The first is where Nobody comes, and the others have room to get away. */
const POEM_AT = onNear(-4.6, 0, 1.6);
const BOARDS = [onNear(4.6), onRight(10, 11.2), onLeft(-10, 16)];

const nobodyHere: FloorDef = {
  id: "nobody-here",
  number: 12,
  name: "Nobody Here",
  riddle: "Nobody is here. Nobody is very upset.",
  accent: "#d9713c",
  keepsake: { picture: "glasses" },
  /** A party song with nobody singing. */
  air: { beat: 0.75, beats: 16, voice: "pad", notes: [[0, 0, 1.5], [1.5, 0, 0.5], [2, 2, 2], [4, 0, 2], [6, 5, 2], [8, 4, 5]] },
  allows: ["copycat", "bad-lights"],
  stage: 2,
  timeBonus: CONFIG.nobody.timeBonus,
  build(ctx) {
    const { scope, riddleRng, sound } = ctx;
    const c = CONFIG.nobody;
    const bounds = { minX: -10, maxX: 10, maxZ: 26 };
    buildShell(scope, bounds, 3, { floor: "#7f8a86", wall: "#d2c6a5", ceiling: "#e8e2d0", accent: "#d9713c", ground: "carpet" });
    // Everybody was invited.
    garland(scope, [bounds.minX, 3.6], [bounds.maxX, 3.6], 2.95, ["#d9713c", "#5f8a83", "#fbf3dc"], 34);
    for (const [x, z, color] of [[-8.8, 2, "#d9713c"], [8.9, 3, "#5f8a83"], [-3.4, 25.3, "#e5c44c"], [3.5, 25.2, "#d9713c"]] as const) balloon(scope, { x, z }, 3, color);
    new TextPanel(scope, "party", { width: 4.6, height: 0.6, size: 0.62, background: "#fbf3dc", frame: "#d9713c", at: { x: 0, y: 2.35, z: bounds.maxZ - 0.02 }, facing: 0 }).set("HAPPY BIRTHDAY, NOBODY", "#3a2a1c");
    for (const [minX, maxX, minZ, maxZ] of PARTITIONS) shape(scope, "partition", { minX, maxX, minY: 0, maxY: c.partition, minZ, maxZ }, "#5f8a83");
    const stand = (x: number, z: number, half: number, color: string): void =>
      shape(scope, "desk", { minX: x - half, maxX: x + half, minY: 0, maxY: 1, minZ: z - 0.3, maxZ: z + 0.3 }, color);
    for (const [x, z] of DESKS) stand(x, z, 0.45, "#8a5a3a");
    const cardSpots = CARD_STANDS.map(([x, z]) => {
      stand(x, z, 0.35, "#d9713c");
      return { x, y: 1.3, z };
    });

    const poem = writePoem(riddleRng);
    const { wish } = poem;
    hangPosters(scope, bounds, "#d9713c", [
      { wall: "left", along: 6, text: "Everyone went home.\nNobody stayed late." },
      { wall: "right", along: 20, text: "Employee of\nthe month:\nNobody." },
    ]);
    const motions = new Motions();
    const verse = new TextPanel(scope, "poem", { width: 4.4, height: 1.5, size: 0.17, background: "#fbf3dc", frame: "#d9713c", at: beside(POEM_AT, 0, 0, 0.02), facing: POEM_AT.facing });
    /** Only as much of it as anyone has got to: what is solved, and the line that comes next. */
    const poemUpTo = (at: number): string[] => POEM.slice(0, at + 1).map((_, i) => lineOf(i, i < at ? poem.words[i] : undefined));
    const write = (at: number): void => verse.set(poemUpTo(at).join("\n"), "#3a2a1c");
    write(0);
    // The lamp over a board is lit while its word is missing and its riddle is being asked.
    const boards = BOARDS.map((at, i) => {
      const words = shuffled(riddleRng, Object.keys(BLANKS[i]!));
      const right = words.indexOf(poem.words[i]!);
      const along = (n: number): number => (n - (words.length - 1) / 2) * c.wordSpacing;
      fixed(scope, at, [along(0) - 0.55, along(words.length - 1) + 0.55, -0.32, 0.62, 0, 0.02], "#5f8a83");
      new TextPanel(scope, "blank", { width: 0.9, height: 0.28, size: 0.6, background: "#5f8a83", at: beside(at, 0, 0.42, 0.03), facing: at.facing }).set(`(${i + 1})____`, "#fff3d2");
      const plates = words.map((word, n) => {
        const plate = new TextPanel(scope, "word", { width: 0.82, height: 0.4, size: 0.42, background: "#fbf3dc", at: beside(at, along(n), 0, 0.03), facing: at.facing });
        plate.set(word, "#3a2a1c");
        return plate;
      });
      const lamp = wallLamp(scope, motions, beside(at, 0, 0.95), { lit: i === 0 });
      const pickWord = new PickOne(ctx, words.map((word, n) => ({ spot: beside(at, along(n), 0, 0.08), label: `Choose \u201c${word}\u201d` })), right, () => {
        plates.forEach((plate, n) => n !== right && plate.fade(0.25));
        lamp.light(false);
        boards[i + 1]?.lamp.light(true);
        sound.ding();
        write(i + 1);
        trail.solve(i);
      }, "Nobody winces. That word doesn't belong.");
      return { lamp, pickWord };
    });
    const things = new Things(ctx, lyingAround(riddleRng).map((picture, i) => ({ picture, home: { x: DESKS[i]![0], y: 1.25, z: DESKS[i]![1] } })));
    const lock = new GlassCase(ctx);

    const rope = buildRope(scope, bounds, c.rope, "#d9713c");
    const ghost = buildFigure(scope, "nobody", "#dcebf2", { glow: 0.6 });
    ghost.material!.alpha = 0.45;
    ghost.setEnabled(false);
    const nobody = new Stalker(ctx, bounds, ghost, { speed: c.speed, halfWidth: c.halfWidth, earshot: c.earshot, doorRadius: c.doorRadius, sneakCost: c.sneakCost, circles: c.circles, ignores: [rope.box] });
    nobody.place(LAIR.x, LAIR.z);
    const prints = new Footprints(scope, "#26363d");

    const calm = (): void => {
      const { held } = things;
      things.spend();
      // It gets to be somebody, holding what it wanted.
      ghost.setEnabled(true);
      held!.mesh.position.set(nobody.x, 1.25, nobody.z);
      held!.mesh.setEnabled(true);
      lock.unlock();
      trail.solve(3);
      // Somebody clever may get here with blanks left.
      write(POEM.length);
      for (const { lamp } of boards) lamp.light(false);
      ctx.say(`It holds the ${nameOf(wish)} tight. Nobody has ever looked happier.`);
    };

    const WHERE = ["beside the elevator, to the right of the doors", "on the right wall, halfway in", "on the left wall, past the middle"];
    const trail: Trail = new Trail([
      ...boards.map(({ pickWord }, i): Link => ({
        where: `Board ${i + 1} has the lit lamp, ${WHERE[i]!}. Choose the word the riddle is about.`,
        clue: poem.riddles[i]!, placed: i > 0, calm: CONFIG.breather.reach,
        get usables() { return pickWord.usables; },
        get step() { return pickWord.step; },
        hints: [`It's one word, and it goes in blank ${i + 1} of the poem.`, `Look for the lamp that's lit ${i ? WHERE[i]! : "beside the elevator"}.`, `The word is ${poem.words[i]}.`],
      })),
      {
        where: "Six things lie on desks. One fits all three lines. Pick it up, stand still, and let Nobody reach you.",
        clue: "Bring Nobody what the poem is about. In person.",
        get usables() { return things.usables; },
        get step() { return things.carrying === wish ? null : things.find(wish).usable; },
        look: { spot: { ...LAIR, y: 1.25 }, see: () => calm() },
        get hints() {
          if (things.carrying === wish) return ["Stop running.", "It only wants to have it back.", "Stand still and let the footprints come to you."];
          return ["Read the whole poem again, now that it has its words.", "Six things lie around on desks. Only one fits all three words.", `It misses the ${nameOf(wish)}. Bring it over.`];
        },
      },
      { where: "The glass case is open. Nothing will follow you home.", clue: "Nobody feels better now.", hints: ["You won't be followed anymore.", "Something has just come unlocked, too.", "Take the card from its stand, and go home."] },
    ]);
    const breather = new Breather(ctx, trail, "The footsteps stop. For now.", "Nobody is getting impatient.");
    let rested = false;
    /** Seconds left before it goes back to sneaking. */
    let spotted = 0;
    const instance = {
      bounds,
      height: 3,
      cardSpots,
      things,
      wish,
      poem,
      nobody,
      prints,
      lock,
      gates: [rope.box],
      get carrying() {
        return things.carrying;
      },
      cardPlaced: (spot: Vec3) => lock.place(spot),
      outOfReach: () => lock.outOfReach(),
      update(dt: number) {
        rope.update(dt);
        motions.update(dt);
        prints.update(dt);
        const rests = breather.update(dt);
        // It comes back from far enough away for its footprints to show first.
        if (rested && !rests) {
          const { x, z } = ctx.player.pos;
          const { x: farX, z: farZ } = [LAIR, ...ELSEWHERE].sort((a, b) => Math.hypot(b.x - x, b.z - z) - Math.hypot(a.x - x, a.z - z))[0]!;
          nobody.place(farX, farZ);
          spotted = 0;
          prints.clear();
        }
        rested = rests;
        if (rests || lock.open || !ctx.canBeHit()) return;
        // No sound and no shadow. Only the footprints ever give it away.
        // Look toward them and it charges. Look away and it sneaks around behind you again.
        const { x, z } = nobody;
        const feet = { minX: x - c.halfWidth, maxX: x + c.halfWidth, minY: 0, maxY: c.feet, minZ: z - c.halfWidth, maxZ: z + c.halfWidth };
        const seen = Math.hypot(x - ctx.player.pos.x, z - ctx.player.pos.z) < c.seen.within && canSee(ctx.player, feet, ctx.aspect(), scope.world);
        spotted = seen ? c.seen.lingers : spotted - dt;
        nobody.charge = spotted > 0 ? c.seen.speed : 0;
        nobody.chase(dt);
        prints.walk(nobody.x, nobody.z);
        if (!nobody.touching()) return;
        if (things.carrying === wish) calm();
        else ctx.hit();
      },
      onHit() {
        // The wrong thing goes back where it was.
        things.letGo();
        breather.again();
        spotted = 0;
        nobody.place(LAIR.x, LAIR.z);
        prints.clear();
      },
    };
    follow(trail, instance);
    // The poem itself is the notebook, and it fills up.
    return Object.defineProperty(instance, "notebook", {
      get: () => ({ title: trail.at < boards.length ? `The poem, line ${trail.at + 1} of ${boards.length}` : "The whole poem", heading: "", lines: poemUpTo(Math.min(trail.at, boards.length)), enough: trail.at >= boards.length }),
    });
  },
};

export default nobodyHere;
