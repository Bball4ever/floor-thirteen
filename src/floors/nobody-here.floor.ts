import { CONFIG } from "../config";
import type { Vec3 } from "../core/physics";
import { pick } from "../core/rng";
import { TextPanel } from "../core/text-panel";
import { buildFigure } from "../entities/figure";
import { Footprints } from "../entities/footprints";
import { Stalker } from "../entities/stalker";
import type { Picture } from "../puzzles/art";
import { shuffled } from "../puzzles/card-choice";
import { GlassCase } from "../puzzles/case";
import { nameOf, Things } from "../puzzles/things";
import { buildRope, buildShell, hangPosters } from "./kit";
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

/** What could be wrong with it: the one thing that would help, and three true notes about it. */
const TROUBLES = {
  umbrella: ["Its footprints are always wet.", "It keeps one hand over its head.", "Somewhere above it, it is always raining."],
  candle: ["It bumps into every desk.", "It cries when the bulbs go out.", "It never could sleep without a little light."],
  blanket: ["Its breath is pure frost.", "Its teeth won't stop chattering.", "It hides under every coat it finds."],
  teddy: ["It used to sleep in a very small bed.", "It used to hug somebody all night.", "The movers packed its best friend by mistake."],
  bone: ["It digs holes in the carpet.", "It used to chase the mailman.", "It was a very good boy."],
  book: ["It asks everyone how the story ends.", "It has read every sign in here twice.", "The library closed when it was halfway through."],
} satisfies Partial<Record<Picture, readonly [string, string, string]>>;
type Wish = keyof typeof TROUBLES;
const WISHES = Object.keys(TROUBLES) as Wish[];

/** Where the notes hang, and which way you look to read one. */
const NOTES = [
  { at: { x: -9.97, y: 1.6, z: 11 }, facing: -Math.PI / 2 },
  { at: { x: 9.97, y: 1.6, z: 15.5 }, facing: Math.PI / 2 },
  { at: { x: 0, y: 1.6, z: 25.97 }, facing: 0 },
];

const nobodyHere: FloorDef = {
  id: "nobody-here",
  number: 12,
  name: "Nobody Here",
  riddle: "Nobody is here. Nobody is very upset.",
  accent: "#d9713c",
  allows: ["copycat", "bad-lights"],
  timeBonus: CONFIG.nobody.timeBonus,
  build(ctx) {
    const { scope, riddleRng } = ctx;
    const c = CONFIG.nobody;
    const bounds = { minX: -10, maxX: 10, maxZ: 26 };
    buildShell(scope, bounds, 3, { floor: "#7f8a86", wall: "#d2c6a5", ceiling: "#e8e2d0", accent: "#d9713c", ground: "carpet" });
    hangPosters(scope, bounds, "#d9713c", [
      { wall: "door", along: -2.7, text: "Found something?\nHand it over in person." },
      { wall: "door", along: 2.7, text: "Everyone has gone home.\nNobody stayed late." },
      { wall: "left", along: 17, text: "Be kind to Nobody." },
    ]);
    for (const [minX, maxX, minZ, maxZ] of PARTITIONS) scope.box("partition", { minX, maxX, minY: 0, maxY: c.partition, minZ, maxZ }, "#5f8a83");
    const stand = (x: number, z: number, half: number, color: string): void =>
      void scope.box("desk", { minX: x - half, maxX: x + half, minY: 0, maxY: 1, minZ: z - 0.3, maxZ: z + 0.3 }, color);
    for (const [x, z] of DESKS) stand(x, z, 0.45, "#8a5a3a");
    const cardSpots = CARD_STANDS.map(([x, z]) => {
      stand(x, z, 0.35, "#d9713c");
      return { x, y: 1.3, z };
    });

    const wish = pick(riddleRng, WISHES);
    const pinned = shuffled(riddleRng, TROUBLES[wish]);
    NOTES.forEach(({ at, facing }, i) =>
      new TextPanel(scope, `note-${i}`, { width: 2.2, height: 0.8, size: 0.18, background: "#ffe98a", at, facing }).set(pinned[i]!, "#3a2a1c"));
    const lying = shuffled(riddleRng, WISHES);
    const things = new Things(ctx, lying.map((picture, i) => ({ picture, home: { x: DESKS[i]![0], y: 1.25, z: DESKS[i]![1] } })));
    const lock = new GlassCase(ctx);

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
      ctx.say(`It hugs the ${nameOf(wish)}. Nobody has ever looked happier.`);
    };

    const instance = {
      bounds,
      height: 3,
      cardSpots,
      things,
      wish,
      nobody,
      prints,
      lock,
      gates: [rope.box],
      notes: NOTES.map(({ at }) => at),
      get clue() {
        return lock.open ? "Nobody feels better now." : "It wants something. Three notes know what. Then let it find you.";
      },
      get carrying() {
        return things.carrying;
      },
      cardPlaced: (spot: Vec3) => lock.place(spot),
      outOfReach: () => lock.outOfReach(),
      get usables() {
        return lock.open ? [] : things.usables;
      },
      nextStep: () => (lock.open || things.carrying === wish ? null : things.find(wish).usable),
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
