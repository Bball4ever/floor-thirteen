import { CONFIG } from "../config";
import { Mime, type Spot } from "../entities/mime";
import type { Box } from "../core/physics";
import { balloon, garland } from "../floors/decor";
import { onLeft } from "../floors/fixtures";
import type { FloorContext } from "../floors/types";
import { chamber, HALF, HEIGHT, possibleRoom, type Words } from "./parts";
import { Signs } from "./signs";

const STRIPES = ["#d8605a", "#fffaf0", "#e0a93c", "#59a7a0"];

/** You on one side of a line, the mime on the other, and a mark for each. */
function act(ctx: FloorContext, middle: number, deep: number, marks: { readonly you: Spot; readonly mime: Spot }, stall: Box | null, lead: number, says: Words) {
  const { scope, sound, player } = ctx;
  const { mark, stand, back } = CONFIG.possible.mime;
  if (stall) scope.box("stall", stall, "#c9705a");
  scope.detail({ minX: -HALF, maxX: HALF, minY: 0, maxY: 0.012, minZ: middle - 0.04, maxZ: middle + 0.04 }, "#fffaf0", 0.4);
  const ring = ({ x, z }: Spot, color: string) => {
    const half = mark / 2;
    scope.detail({ minX: x - half, maxX: x + half, minY: 0, maxY: 0.014, minZ: z - half, maxZ: z + half }, color, 0.3);
    scope.detail({ minX: x - half + 0.1, maxX: x + half - 0.1, minY: 0.014, maxY: 0.018, minZ: z - half + 0.1, maxZ: z + half - 0.1 }, "#4a3a30");
    const lit = scope.box("mark", { minX: x - half + 0.1, maxX: x + half - 0.1, minY: 0.018, maxY: 0.024, minZ: z - half + 0.1, maxZ: z + half - 0.1 }, color, { solid: false, glow: 0.9 });
    lit.setEnabled(false);
    return lit;
  };
  // Gold for you, white for the mime.
  const [mine, its] = [ring(marks.you, "#e8b04a"), ring(marks.mime, "#f4efe6")];
  const yard = { minX: -HALF, maxX: HALF, minZ: middle - deep / 2 + 0.2, maxZ: middle + deep / 2 - 0.2 };
  const mime = new Mime(ctx, middle < deep ? { ...yard, minZ: 1.6 } : yard, stall ? [stall] : [], { z: middle + deep / 2 - back, lead });
  const on = (at: Spot, spot: Spot): boolean => Math.abs(at.x - spot.x) < mark / 2 && Math.abs(at.z - spot.z) < mark / 2;
  let held = 0;
  let done = false;
  return {
    mime, marks,
    ...chamber({
      usables: [], step: null,
      get done() { return done; },
      update(dt) {
        if (done) return;
        mime.update();
        const [a, b] = [on(player.pos, marks.you), on(mime.at, marks.mime)];
        if (a && !mine.isEnabled()) sound.tick();
        mine.setEnabled(a);
        its.setEnabled(b);
        held = a && b ? held + dt : 0;
        if (held < stand) return;
        done = mime.resting = true;
      },
      onHit() {
        mime.reset();
        held = 0;
      },
    }, says),
    get done() { return done; },
  };
}

export default possibleRoom({
  id: "carnival", number: 7, name: "Carnival", accent: "#d8605a",
  riddle: "Every game here is fair.\nNobody said to whom.",
  look: { floor: "#9b7a52", wall: "#e2b98a", ceiling: "#f4e3c8", trim: "#d8605a", wood: "#7a4a30", ground: "planks" },
  many: 3, deep: 9, finish: "We have a winner. It's you, and it's a card.", locked: "Locked. Only winners get the card.",
  rooms(ctx, middle, end) {
    const { scope, riddleRng } = ctx;
    for (const z of [2, 6.5, 11, 15.5, 20, 24.5]) garland(scope, [-HALF, z], [HALF, z], HEIGHT - 0.15, STRIPES);
    // Up against the ceiling, out of everybody's way.
    [[-4.2, 3], [4.1, 7.5], [-4, 12], [4.3, 16.5], [-3.9, end - 1], [4.2, end - 3]].forEach(([x, z], i) => balloon(scope, { x: x!, z: z! }, HEIGHT, STRIPES[i % 4]!));
    const some = (least: number, most: number): number => least + riddleRng() * (most - least);
    const { aside: far, first: one, second: two } = CONFIG.possible.acts;
    const x = some(-one.side, one.side);
    // It stands off to one side, so it has to be walked into a wall once.
    const aside = riddleRng() < 0.5 ? -far : far;
    const first = act(ctx, middle(0), 9, { you: { x, z: middle(0) - one.you }, mime: { x, z: middle(0) + one.mime } }, null, aside, {
      title: "The mime", clue: "It does whatever you do, until something stops it.", heading: "Two marks. The gold one is yours.",
      lines: ["Stand on yours while the mime stands on the white one.", "It can't walk through walls either.", "Don't bump into it. It hates that."], after: "The mime bows. The wall does, too, all the way down.",
    });
    const way = riddleRng() < 0.5 ? -1 : 1;
    const z = middle(1);
    const stall = { minX: way * 1.6 - 0.6, maxX: way * 1.6 + 0.6, minY: 0, maxY: 1.1, minZ: z + 1.4, maxZ: z + 2.6 };
    const from = some(-two.side, two.side);
    const second = act(ctx, z, 9, { you: { x: from + way * two.apart, z: z - two.you }, mime: { x: from - way * two.apart, z: z + two.mime } }, stall, 0, {
      title: "The encore", clue: "These marks don't line up. The mime will have to be held up.", heading: "The gold one is still yours.",
      lines: ["When something is in its way, only you keep moving.", "The walls work. So does the stall."], after: "Applause from nobody. The mime wipes away a drawn tear.",
    });
    const tents = [0, 1, 2, 3, 4].map((i) => onLeft(-HALF, middle(2) + (i - 2) * 1.35, 1.6));
    const barkers = new Signs(ctx, tents, {
      honest: (many) => many - 1, place: "tent", thing: "The prize", verb: "Look in", color: "#d8605a",
      wrong: "Only a goldfish. Everyone changes their story. Start again.", next: "A ticket! It says: one more time.",
    });
    const last = chamber(barkers, {
      title: "The barkers", clue: "Exactly one of these tents is lying. The others can't help being honest.", heading: "One sign is false. All the others are true.",
      lines: ["Pretend a sign is the liar, and see if the rest agree.", "Three rounds, and each one has another tent."], after: "Step right up. You just did.",
    });
    scope.detail({ minX: 2.6, maxX: 4.4, minY: 0, maxY: 0.9, minZ: end - 1, maxZ: end }, "#d8605a");
    return [first, second, last];
  },
});
