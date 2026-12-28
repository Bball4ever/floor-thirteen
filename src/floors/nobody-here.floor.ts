import { CONFIG } from "../config";
import type { Vec3 } from "../core/physics";
import { buildFigure } from "../entities/figure";
import { Footprints } from "../entities/footprints";
import { Stalker } from "../entities/stalker";
import { shuffled } from "../puzzles/card-choice";
import { GlassCase } from "../puzzles/case";
import { ClueHunt } from "../puzzles/clue-hunt";
import { lyingAround, POEM, writePoem } from "../puzzles/poem";
import { nameOf, Things } from "../puzzles/things";
import type { Place } from "./furniture";
import { buildRope, buildShell } from "./kit";
import { shape } from "./shapes";
import type { FloorDef, Usable } from "./types";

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

/** Where the riddles for the missing words may be. The ones by the walls have room to get away. */
const HIDING: readonly Place[] = [
  { piece: "cabinet", x: -8.6, z: 0.5, turn: 2 }, { piece: "plant", x: 8.6, z: 0.7 }, { piece: "armchair", x: -9.4, z: 16, turn: 3 }, { piece: "crate", x: 9.4, z: 10.5, turn: 1 },
  { piece: "bin", x: 0, z: 25.3 }, { piece: "coat", x: -5.4, z: 20 }, { piece: "carton", x: 5.4, z: 20 },
];
/** Riddles for blanks the poem doesn't have. It stops at three. */
const STRAYS = ["(4) I have hands, but I never wave.", "(5) The more of me you take, the more you leave behind.", "(6) I have a neck and no head.", "(7) I get wetter the more I dry."];
const JOKES = ["Everyone has gone home. Nobody stayed late.", "Be kind to Nobody.", "Nothing here. Nobody checked first.", "Empty. Nobody was hoping for a snack."];

const nobodyHere: FloorDef = {
  id: "nobody-here",
  number: 12,
  name: "Nobody Here",
  riddle: "Nobody is here. Nobody is very upset.",
  accent: "#d9713c",
  keepsake: { picture: "glasses", memories: ["From where the footprints came with no feet.", "From where I was chased by someone I never saw.", "From where I had company, according to the floor."] },
  allows: ["copycat", "bad-lights"],
  timeBonus: CONFIG.nobody.timeBonus,
  build(ctx) {
    const { scope, riddleRng, sound } = ctx;
    const c = CONFIG.nobody;
    const bounds = { minX: -10, maxX: 10, maxZ: 26 };
    buildShell(scope, bounds, 3, { floor: "#7f8a86", wall: "#d2c6a5", ceiling: "#e8e2d0", accent: "#d9713c", ground: "carpet" });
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
    const hunt = new ClueHunt(ctx, HIDING, poem.riddles.map((riddle, i) => `(${i + 1}) ${riddle}`), JOKES, { heading: POEM, spares: shuffled(riddleRng, STRAYS).slice(0, 2) });
    const things = new Things(ctx, lyingAround(riddleRng).map((picture, i) => ({ picture, home: { x: DESKS[i]![0], y: 1.25, z: DESKS[i]![1] } })));
    const lock = new GlassCase(ctx);
    // Guessing would skip the whole poem, so nothing can be taken before every word is found.
    const waiting = things.all.map(({ home }): Usable => ({ spot: home, label: "Find every word first", use: () => sound.thud() }));

    const rope = buildRope(scope, bounds, c.rope, "#d9713c");
    const ghost = buildFigure(scope, "nobody", "#dcebf2", { glow: 0.6 });
    ghost.material!.alpha = 0.45;
    ghost.setEnabled(false);
    const nobody = new Stalker(ctx, bounds, ghost, { speed: c.speed, halfWidth: c.halfWidth, earshot: c.earshot, doorRadius: c.doorRadius, ignores: [rope.box] });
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
      ctx.say(`It holds the ${nameOf(wish)} tight. Nobody has ever looked happier.`);
    };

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
      hunt,
      get notebook() {
        return lock.open ? null : hunt.notebook;
      },
      get clue() {
        if (lock.open) return "Nobody feels better now.";
        return hunt.done ? "Bring what the poem is about. In person." : "A poem lost three words. They're in this room somewhere.";
      },
      get carrying() {
        return things.carrying;
      },
      get hints() {
        if (lock.open) return [];
        if (!hunt.done) return hunt.hints;
        if (things.carrying === wish) return ["Stop running. It only wants to have it back."];
        return ["Put the missing words into the poem. Then read it again.", `The words are ${poem.words.join(", ")}.`, `It misses the ${nameOf(wish)}. Bring it over.`];
      },
      cardPlaced: (spot: Vec3) => lock.place(spot),
      outOfReach: () => lock.outOfReach(),
      get usables() {
        return lock.open ? [] : [...hunt.usables, ...(hunt.done ? things.usables : waiting)];
      },
      nextStep: () => (lock.open || things.carrying === wish ? null : (hunt.step ?? things.find(wish).usable)),
      update(dt: number) {
        rope.update(dt);
        prints.update(dt);
        if (lock.open || !ctx.canBeHit()) return;
        nobody.chase(dt);
        nobody.warn();
        prints.walk(nobody.x, nobody.z);
        if (!nobody.touching()) return;
        if (things.carrying === wish) calm();
        else ctx.hit();
      },
      onHit() {
        // The wrong thing goes back where it was.
        things.letGo();
        nobody.place(LAIR.x, LAIR.z);
        prints.clear();
      },
    };
    return instance;
  },
};

export default nobodyHere;
