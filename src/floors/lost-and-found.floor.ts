import { balloon } from "./decor";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { DynamicTexture } from "@babylonjs/core/Materials/Textures/dynamicTexture";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Vector4 } from "@babylonjs/core/Maths/math.vector";
import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { CONFIG } from "../config";
import { Motions } from "../core/motions";
import { pick, type Rng } from "../core/rng";
import type { Scope } from "../core/scope";
import { shuffled } from "../puzzles/card-choice";
import { TextPanel } from "../core/text-panel";
import type { Picture } from "../puzzles/art";
import { Dials, Order } from "../puzzles/locks";
import { PictureSheet } from "../puzzles/pictures";
import { brief, OBJECTS } from "../puzzles/riddles";
import { nameOf } from "../puzzles/things";
import { follow, type Link, Trail } from "../puzzles/trail";
import { beside, carry, fixed, hangPictures, hiddenNote, loose, onFar, onLeft, onNear, onRight, standLamp, treasure } from "./fixtures";
import { armchair, plant } from "./furniture";
import { drawers, Hiding } from "./hiding";
import { buildShell, hangPosters } from "./kit";
import { shape } from "./shapes";
import type { Decoy, FloorDef, Usable } from "./types";

/** The name is printed on every card, so nobody has to tell the colors apart. */
const COLORS = [
  { name: "red", paint: "#c23b3b" },
  { name: "blue", paint: "#2f62b5" },
  { name: "green", paint: "#2f8a52" },
  { name: "yellow", paint: "#c99a1f" },
  { name: "purple", paint: "#7a4aa0" },
] as const;
const SYMBOLS = ["circle", "square", "triangle", "star"] as const;
const STRIPES = [1, 2, 3] as const;
const KINDS = SYMBOLS.length * STRIPES.length;
/** About where the tables stand. Each one is nudged around, so no two visits look alike. */
const COLUMNS = [-5, 0, 5];
const ROWS = [5.5, 9.8, 14.1, 18.4];
const NUDGE = { x: 0.5, z: 0.3 };
const TABLE = { halfWidth: 0.95, halfDepth: 0.45, top: 0.95 };
/** Cards along one side of a table, and the space between them. */
const ALONG = 3;
const GAP = 0.65;

/** The color and the shape on the card. Each line points at something everybody knows. */
export const CLUES = {
  color: {
    red: ["It's the color of a fire truck.", "It's the color of a stop sign."],
    blue: ["It's the color of the sky at noon.", "It's the color of a blueberry."],
    green: ["It's the color of a frog.", "It's the color of grass."],
    yellow: ["It's the color of a ripe banana.", "It's the color of a school bus."],
    purple: ["It's the color of grape juice.", "It's the color you get from red and blue."],
  },
  symbol: {
    circle: ["The shape on it could roll away.", "The shape on it has no corners at all."],
    square: ["The shape on it looks like one side of a box.", "The shape on it has four corners."],
    triangle: ["The shape on it looks like a slice of pizza.", "The shape on it has three corners."],
    star: ["The shape on it comes out at night.", "The shape on it is worn by sheriffs."],
  },
} as const;

/** For each digit from 1 to 9, something everybody can count. */
export const COUNTS = [
  "horns on a unicorn", "wings on a bird", "sides on a triangle", "wheels on a car", "toes on one foot", "legs on a bee", "days in a week", "legs on a spider", "lives of a cat",
] as const;

/** The claims counter, on the left as you come in, and the board above it. */
const COUNTER = onLeft(-8, 2.6);
/** What people leave on chairs. */
const LEFT: readonly Picture[] = ["umbrella", "hat", "glasses", "teddy", "scissors", "book", "shoe", "clock"];
/** Between the tables, along both walls. */
const CHAIRS = [7.65, 11.95, 16.25].flatMap((z) => [{ x: -7.45, z }, { x: 7.45, z }]);
/** Beside the tables, along both walls. In the words of the map. */
const PLANTS = [5.2, 14.1, 21.3].flatMap((z) => [{ x: -7.55, z }, { x: 7.55, z }]);
const LAMPS = [-5.4, -1.8, 1.8, 5.4].map((x) => ({ x, z: 21.1 }));
/** Everything is filed by its first letter. */
export const FILES: readonly { readonly name: string; readonly things: readonly Picture[] }[] = [
  { name: "A-C", things: ["book", "comb", "clock", "coin", "candle", "bottle", "balloon"] },
  { name: "D-G", things: ["egg"] },
  { name: "H-K", things: ["hammer", "hat"] },
  { name: "L-O", things: ["ladder", "needle"] },
  { name: "P-S", things: ["scissors", "shoe"] },
  { name: "T-Z", things: ["umbrella"] },
];
/** The cabinet, on the wall right of the elevator for someone walking out of it. Seen from the room, the first drawer is top left. */
const CABINET = { minX: 3.5, maxX: 5.7, minY: 0, maxY: 1.5, minZ: 0, maxZ: 0.5 };
const DRAWERS = [1.2, 0.72].flatMap((y) => [5.3, 4.6, 3.9].map((x) => onNear(x, CABINET.maxZ, y)));
/** Four hooks with something lost on each. */
const ARRIVALS: readonly Picture[] = ["mug", "basket", "bottle", "candle", "balloon", "coin"];
const HOOKS = [1.1, 2.1, 3.1, 4.1].map((z) => onRight(8, z));
/** Pictures along the left wall. */
const FRAMES = [6.4, 9.2, 10.4, 13.1, 18.4].map((z) => onLeft(-8, z, 1.75));
/** One thing is to another as what is to a third? Each has one answer here. */
export const PAIRS: Partial<Record<Picture, string>> = {
  shoe: "Hat is to head, as what is to foot?",
  glasses: "Glove is to hand, as what is to eyes?",
  umbrella: "Coat is to snow, as what is to rain?",
  scissors: "Saw is to wood, as what is to paper?",
  hammer: "Screwdriver is to screw, as what is to nail?",
  comb: "Toothbrush is to teeth, as what is to hair?",
  key: "Password is to computer, as what is to door?",
};
/** The map, on the wall left of the elevator, and how small it is. */
const MAP = { at: onNear(-4.7, 0, 1.55), scale: 0.078 };

/** What the logbook says about four things that came in, from first to last. Only one order fits. */
export function logbook(rng: Rng, [a, b, c, d]: readonly [string, string, string, string]): string {
  return pick(rng, [
    `The ${a} came in first. The ${d} came in right after the ${c}. The ${b} came in before the ${c}.`,
    `The ${d} came in last. The ${b} came in right after the ${a}. The ${c} came in after the ${b}.`,
    `The ${c} came in after the ${b}. The ${d} came in after the ${c}. The ${a} came in before the ${b}.`,
  ]);
}

/** What nobody ever comes back for, high on the far wall: one of the first, two of the next, three of the last. */
const LEFT_BEHIND: readonly Picture[] = ["tie", "saw", "scarf", "fish", "crab"];

interface Card extends Decoy {
  /** -1 on the side of its table nearest the elevator, 1 on the far side. */
  side: number;
  color: number;
  symbol: number;
  stripes: number;
  mesh: Mesh;
}

/** All 60 faces share one picture, so they cost one material. */
function paintFaces(scope: Scope): StandardMaterial {
  const material = new StandardMaterial("card-faces", scope.scene);
  material.specularColor = Color3.Black();
  material.emissiveColor = new Color3(0.35, 0.35, 0.35);
  if (typeof document !== "undefined") {
    const [w, h] = [128, 84];
    const texture = new DynamicTexture("card-faces", { width: w * KINDS, height: h * COLORS.length }, scope.scene, true);
    const pen = texture.getContext() as CanvasRenderingContext2D;
    COLORS.forEach(({ name, paint }, row) => {
      for (let i = 0; i < KINDS; i++) {
        const [x, y] = [i * w, row * h];
        pen.fillStyle = paint;
        pen.fillRect(x, y, w, h);
        pen.fillStyle = "#fff8e6";
        pen.font = "bold 20px Georgia, serif";
        pen.textAlign = "left";
        pen.fillText(name.toUpperCase(), x + 8, y + 22);
        drawSymbol(pen, SYMBOLS[Math.floor(i / STRIPES.length)]!, x + 34, y + 52, 21);
        for (let s = 0; s <= i % STRIPES.length; s++) pen.fillRect(x + 68 + s * 19, y + 32, 10, 42);
      }
    });
    texture.update();
    material.diffuseTexture = texture;
  }
  scope.onDispose(() => material.dispose(true, true));
  return material;
}

function drawSymbol(pen: CanvasRenderingContext2D, symbol: (typeof SYMBOLS)[number], x: number, y: number, r: number): void {
  pen.beginPath();
  if (symbol === "circle") pen.arc(x, y, r, 0, Math.PI * 2);
  else if (symbol === "square") pen.rect(x - r * 0.85, y - r * 0.85, r * 1.7, r * 1.7);
  else {
    const points = symbol === "triangle" ? 3 : 10;
    for (let i = 0; i < points; i++) {
      const reach = symbol === "star" && i % 2 ? r * 0.45 : r;
      const angle = (i / points) * Math.PI * 2 - Math.PI / 2;
      pen.lineTo(x + Math.cos(angle) * reach, y + Math.sin(angle) * reach);
    }
    pen.closePath();
  }
  pen.fill();
}

const lostAndFound: FloorDef = {
  id: "lost-and-found",
  number: 11,
  name: "Lost and Found",
  riddle: "Fifty-nine strangers and one old friend.",
  accent: "#4d7fa8",
  keepsake: { picture: "umbrella" },
  /** A music box somebody left here, still wound. */
  air: { beat: 0.42, beats: 24, voice: "box", notes: [[0, 15, 1], [1, 12, 1], [2, 10, 1], [3, 12, 2], [6, 15, 1], [7, 17, 1], [8, 19, 3], [12, 19, 1], [13, 17, 1], [14, 15, 1], [15, 12, 2], [18, 10, 1], [19, 7, 1], [20, 12, 3]] },
  allows: ["mannequins", "copycat"],
  stage: 2,
  timeBonus: CONFIG.lostAndFound.timeBonus,
  build(ctx) {
    const { scope, rng, riddleRng, sound } = ctx;
    const bounds = { minX: -8, maxX: 8, maxZ: 22 };
    buildShell(scope, bounds, 3.2, { floor: "#7c6a55", wall: "#b9c4b0", ceiling: "#e6dfcc", accent: "#4d7fa8", ground: "tiles" });
    hangPosters(scope, bounds, "#4d7fa8", [
      { wall: "right", along: 9.4, text: "Found: one glove.\nLost: one glove.\nNot the same glove." },
      { wall: "left", along: 16, text: "If you lost hope,\nwe have three.\nDescribe yours." },
    ]);
    // The ceiling has a collection of its own.
    for (const [x, z, color] of [[-6.8, 3.6, "#d4553f"], [2.6, 7.6, "#4d7fa8"], [-2.4, 11.9, "#e5c44c"], [6.7, 16.2, "#6aa85c"], [-6.5, 20.6, "#8a5a9a"]] as const) balloon(scope, { x, z }, 3.2, color);
    const faces = paintFaces(scope);

    const cards: Card[] = [];
    const slots: { x: number; z: number; side: number }[] = [];
    const tables = ROWS.flatMap((row) => COLUMNS.map((column) => ({
      x: column + (riddleRng() * 2 - 1) * NUDGE.x,
      z: row + (riddleRng() * 2 - 1) * NUDGE.z,
    })));
    for (const { x, z } of tables) {
      const { halfWidth, halfDepth, top } = TABLE;
      shape(scope, "table", { minX: x - halfWidth, maxX: x + halfWidth, minY: 0, maxY: top, minZ: z - halfDepth, maxZ: z + halfDepth }, "#8a6a48");
      for (const side of [-1, 1]) for (let i = 0; i < ALONG; i++) slots.push({ x: x + (i - (ALONG - 1) / 2) * GAP, z: z + side * 0.3, side });
    }
    // Every card once, anywhere at all. Some places stay empty.
    const kinds = Array.from({ length: CONFIG.lostAndFound.cards }, (_, i) => i);
    shuffled(riddleRng, slots).slice(0, kinds.length).forEach(({ x, z, side }, i) => {
      const [color, kind] = [Math.floor(i / KINDS), i % KINDS];
      const spot = { x, y: TABLE.top + 0.17, z };
      const [u, v] = [1 / KINDS, 1 / COLORS.length];
      // Pictures are stored bottom up.
      const face = new Vector4(kind * u, 1 - (color + 1) * v, (kind + 1) * u, 1 - color * v);
      const mesh = CreateBox("card", { width: 0.4, height: 0.27, depth: 0.02, faceUV: [face, face, face, face, face, face], wrap: true }, scope.scene);
      mesh.position.set(spot.x, spot.y, spot.z);
      mesh.isPickable = false;
      mesh.material = faces;
      scope.onDispose(() => mesh.dispose());
      cards.push({ spot, taken: false, side, color, symbol: Math.floor(kind / STRIPES.length), stripes: (kind % STRIPES.length) + 1, mesh });
    });

    const real = cards[Math.floor(rng() * cards.length)]!;
    const color = pick(riddleRng, CLUES.color[COLORS[real.color]!.name]);
    const symbol = pick(riddleRng, CLUES.symbol[SYMBOLS[real.symbol]!]);

    const motions = new Motions();
    // 1. The counter, with a number to dial and a board that answers.
    shape(scope, "counter", { minX: -8, maxX: -7.5, minY: 0, maxY: 0.95, minZ: 1.2, maxZ: 4 }, "#8a5a3c");
    const board = new TextPanel(scope, "claims", { width: 2.4, height: 0.62, size: 0.26, background: "#22303a", frame: "#d9b05a", at: beside(COUNTER, 0, 0.92, 0.03), facing: COUNTER.facing });
    board.set("CLAIMS\nWhat's your number?", "#ffd27a");
    const digits = shuffled(riddleRng, COUNTS.map((_, i) => i + 1)).slice(0, 2) as [number, number];
    const dials = new Dials(ctx, digits, {
      at: COUNTER, labels: ["FIRST", "SECOND"], button: "Ring for service", wrong: "Nobody by that number has lost anything.",
      onSolved: () => {
        board.set(`NOW SERVING ${digits.join("")}\nPlease check the chairs.`, "#ffd27a");
        trail.solve(0);
      },
    });

    // 2. Something was left on every chair, and there is a key under one.
    const left = shuffled(riddleRng, LEFT).slice(0, CHAIRS.length);
    const seat = Math.floor(riddleRng() * left.length);
    const seatRiddle = pick(riddleRng, brief(OBJECTS[left[seat]!]!));
    const seated = new PictureSheet(scope, left.map((picture) => ({ picture })), "", null);
    CHAIRS.forEach(({ x, z }, i) => {
      armchair(scope, { x, z });
      const thing = seated.flat(i, { x, y: 0.72, z: z - 0.05 }, 0, 0.5);
      thing.billboardMode = Mesh.BILLBOARDMODE_Y;
    });
    const under = CHAIRS.map(({ x, z }) => ({ x, y: 0.3, z: z - 0.46 }));
    const key = treasure(scope, motions, "key", { ...under[seat]!, y: 0.6, z: under[seat]!.z - 0.1 });
    const chairs = new Hiding(ctx, riddleRng, "chair", under.map((spot, i) => ({ spot, label: `Look under the chair with the ${nameOf(left[i]!)}` })), seat, () => {
      key.find();
      trail.solve(1);
    });

    // 3. A cabinet, filed by first letter.
    shape(scope, "counter", CABINET, "#6d7f86");
    const file = Math.floor(riddleRng() * FILES.length);
    // One thing for every drawer, waiting above it to be filed.
    const waiting = shuffled(riddleRng, FILES.map(({ things }) => pick(riddleRng, things)));
    const filed = waiting.find((thing) => FILES[file]!.things.includes(thing))!;
    const toFile = new PictureSheet(scope, waiting.map((picture) => ({ picture })), "#6d7f86");
    waiting.forEach((_, i) => toFile.flat(i, beside(onNear(4.6, 0, 1.86), (i - 2.5) * 0.5, 0, 0.03), Math.PI, 0.46));
    const fileRiddle = pick(riddleRng, brief(OBJECTS[filed]!));
    const fileNote = hiddenNote(scope, beside(DRAWERS[file]!, 0, 0, 0.34), 0.62, 0.4);
    const cabinet = new Hiding(ctx, riddleRng, "drawer", drawers(scope, motions, FILES.map(({ name }) => name), DRAWERS, "#8a9ba0"), file, () => {
      fileNote.write(color);
      trail.solve(2);
    });

    // 4. Four lamps blink, and one of them can't keep time.
    const offbeat = Math.floor(riddleRng() * LAMPS.length);
    const lamps = LAMPS.map((at, i) => standLamp(scope, motions, at, { under: i === offbeat ? "book" : undefined }));
    const shades = new Hiding(ctx, riddleRng, "lamp", lamps.map((lamp) => ({ spot: lamp.spot, label: "Look under the lamp shade", open: () => lamp.open() })), offbeat, () => {
      for (const lamp of lamps) lamp.light(true);
      trail.solve(3);
    });

    // 5. Four things on hooks, rung in the way the logbook says they came.
    const hung = shuffled(riddleRng, ARRIVALS).slice(0, HOOKS.length);
    const arrived = shuffled(riddleRng, hung.map((_, i) => i));
    const log = logbook(riddleRng, arrived.map((i) => nameOf(hung[i]!)) as [string, string, string, string]);
    const things = new PictureSheet(scope, hung.map((picture) => ({ picture })), "#8a5a3c");
    HOOKS.forEach((at, i) => {
      fixed(scope, at, [-0.03, 0.03, 0.36, 0.44, 0, 0.12], "#d9b05a", 0.2);
      things.flat(i, beside(at, 0, 0, 0.05), at.facing, 0.66);
    });
    const tag = hiddenNote(scope, { ...HOOKS[1]!, z: 2.6, y: HOOKS[1]!.y - 0.68 }, 1.9, 0.42);
    const hooks = new Order(ctx, arrived, {
      places: HOOKS, label: (i) => `Check in the ${nameOf(hung[i]!)}`, wrong: "That's not what the logbook says.", lamp: [0.52, 0],
      onSolved: () => {
        tag.write(symbol);
        trail.solve(4);
      },
    });

    // 6. A map of the room. One pin.
    const watered = Math.floor(riddleRng() * PLANTS.length);
    const { at: mapAt, scale } = MAP;
    /** Where a place in the room is on the map, from the middle of the map: the elevator is at the bottom. */
    const onMap = (x: number, z: number): [number, number] => [x * scale, (z - bounds.maxZ / 2) * scale];
    const mark = (x: number, z: number, wide: number, deep: number, paint: string, out = 0.03): void => {
      const [right, up] = onMap(x, z);
      // Its right is the right of someone walking out of the elevator, so it reads like the room does.
      fixed(scope, beside(mapAt, right, up), [-wide * scale, wide * scale, -deep * scale, deep * scale, out - 0.01, out], paint, 0.15);
    };
    fixed(scope, mapAt, [-0.72, 0.72, -0.95, 0.95, 0.002, 0.012], "#7a5638");
    mark(0, 11, 8, 11, "#f0e6c8", 0.018);
    for (const { x, z } of tables) mark(x, z, TABLE.halfWidth, TABLE.halfDepth, "#8a6a48");
    for (const { x, z } of CHAIRS) mark(x, z, 0.45, 0.4, "#5b868a");
    for (const { x, z } of PLANTS) mark(x, z, 0.42, 0.42, "#3f8a4a");
    mark(-7.6, 2.6, 0.35, 1.4, "#8a5a3c");
    new TextPanel(scope, "map-door", { width: 0.42, height: 0.1, size: 0.6, background: "#22303a", at: beside(mapAt, 0, -0.83, 0.02), facing: mapAt.facing }).set("ELEVATOR", "#ffd27a");
    const pinAt = beside(mapAt, ...onMap(PLANTS[watered]!.x, PLANTS[watered]!.z));
    const pin = carry(loose(scope, pinAt, [-0.045, 0.045, -0.045, 0.045, 0.05, 0.12], "#d8342c", 0.6, "pin"));
    pin.setEnabled(false);
    PLANTS.forEach((at) => plant(scope, at));
    const letter = treasure(scope, motions, "book", { x: PLANTS[watered]!.x - Math.sign(PLANTS[watered]!.x) * 0.5, y: 0.75, z: PLANTS[watered]!.z });
    const pots = new Hiding(ctx, riddleRng, "plant", PLANTS.map(({ x, z }) => ({ spot: { x: x - Math.sign(x) * 0.2, y: 1, z }, label: "Look behind the plant" })), watered, () => {
      letter.find();
      trail.solve(5);
    });

    // 7. Five pictures, and a riddle about pairs.
    const framed = shuffled(riddleRng, Object.keys(PAIRS) as Picture[]).slice(0, FRAMES.length);
    const answer = Math.floor(riddleRng() * framed.length);
    const pictures = hangPictures(scope, motions, framed.map((picture) => ({ picture })), FRAMES, "#4d7fa8", (i) => ({ name: `the ${nameOf(framed[i]!)}` }));
    const leftBehind = shuffled(riddleRng, LEFT_BEHIND).slice(0, STRIPES.length);
    // The clue names the one there are as many of as stripes.
    const counted = leftBehind[real.stripes - 1]!;
    const frames = new Hiding(ctx, riddleRng, "picture", pictures.map(({ spot, label, open }, i) => ({ spot, label, open: () => open(i === answer ? `Stripes?\nCount every\n${counted}.` : "Nothing\nhere.") })), answer, () => trail.solve(6));

    // 8. How many of each hang on the far wall.
    const wall = shuffled(riddleRng, STRIPES.flatMap((count, i) => Array.from({ length: count }, () => i)));
    const sheet = new PictureSheet(scope, leftBehind.map((picture) => ({ picture })), "#4d7fa8");
    wall.forEach((kind, i) => sheet.flat(kind, beside(onFar((i - 2.5) * 2.1, bounds.maxZ, 2.35), 0, 0, 0.03), 0, 1.15));

    const press = (of: { readonly usables: readonly Usable[]; readonly step: Usable | null }) => ({
      placed: true, get usables() { return of.usables; }, get step() { return of.step; },
    });
    const link = (of: Parameters<typeof press>[0], words: Pick<Link, "clue" | "where" | "hints" | "note">): Link => Object.defineProperties(press(of), Object.getOwnPropertyDescriptors(words)) as unknown as Link;
    const trail: Trail = new Trail([
      {
        where: "The claims counter on the left. Turn the dials to the two numbers, then ring the bell.",
        clue: `Your number? First: ${COUNTS[digits[0] - 1]}. Then: ${COUNTS[digits[1] - 1]}.`,
        get usables() { return dials.usables; },
        get step() { return dials.step; },
        hints: ["It's a number with two digits. The counter is on the left.", "Count each thing. Turn the dials to those numbers, then ring.", `The number is ${digits.join("")}.`],
      },
      link(chairs, {
        where: "Six chairs stand along the side walls. Look under the one whose seat is taken by the riddle's answer.",
        clue: `Under a chair: ${seatRiddle}`,
        hints: ["Every chair has something sitting on it.", "The riddle is about one of those things.", `Look under the chair with the ${nameOf(left[seat]!)}.`],
      }),
      link(cabinet, {
        where: "The gray cabinet, right of the elevator. The riddle is one of the six things above it. Open the drawer with its first letter.",
        clue: `Filed by letter: ${fileRiddle}`, note: "The little key fits the gray cabinet.",
        hints: ["The key is for the gray cabinet, beside the elevator.", "Solve the riddle. Which letter does the answer start with?", `The answer is ${filed}. Open drawer ${FILES[file]!.name}.`],
      }),
      link(shades, {
        where: "Four lamps at the far end. Watch them blink for a moment. Look under the one that's out of step.",
        clue: "Four lamps are dancing. One of them can't keep time.", note: color,
        hints: ["The lamps stand at the far end of the room.", "Three go on and off together. One does the opposite.", `From the left, it's lamp number ${offbeat + 1}.`],
      }),
      link(hooks, {
        where: "The four hooks on the right wall. Your notes say when each thing came in. Check them in, first to last.",
        clue: "Nobody checked these in. Do it in the order they came.", note: log,
        hints: ["The logbook page is in your notes. The hooks are on the right.", "Work out which came first, then second, third and last.", `First the ${nameOf(hung[arrived[0]!]!)}, ${arrived.slice(1).map((i) => nameOf(hung[i]!)).join(", ")}.`],
      }),
      link(pots, {
        where: "The map on the wall left of the elevator. The red pin is on a plant. Go look behind that plant.",
        clue: "There's a pin in the map now. Somebody has been gardening.", note: symbol,
        hints: ["The map hangs beside the elevator. It has a red pin now.", "The elevator is at the bottom of the map. Green means plants.", `${["Near the elevator", "Halfway down the room", "At the far end"][Math.floor(watered / 2)]}, on the ${watered % 2 ? "right" : "left"}.`],
      }),
      link(frames, {
        where: "The pictures along the left wall. Look behind the one that finishes the sentence.",
        clue: `${PAIRS[framed[answer]!]!} Look behind it.`,
        hints: ["Five pictures hang along the left wall.", "The two pairs go together in the same way.", `Look behind the ${nameOf(framed[answer]!)}.`],
      }),
      {
        where: "Count that picture on the far wall. Then find the one card with that color, shape and stripes.",
        clue: `Color, shape, and one stripe for every ${counted} on the far wall.`,
        hints: ["You know the color and the shape. The far wall knows the stripes.", `Count the pictures high on the far wall. Each ${counted} is one stripe.`, `A ${COLORS[real.color]!.name} card with a ${SYMBOLS[real.symbol]}. Stripes: ${real.stripes}.`],
      },
    ]);

    let time = 0;
    const decoys = cards.filter((card) => card !== real);
    return follow(trail, {
      bounds,
      height: 3.2,
      cardSpots: [real.spot],
      drawsCard: true,
      alsoGlow: cards.map((card) => card.mesh),
      decoys,
      cards,
      tables,
      clues: { color, symbol, counted },
      wall: wall.map((kind) => leftBehind[kind]!),
      onDecoy(decoy: Decoy) {
        (decoy as Card).mesh.setEnabled(false);
        sound.creak();
      },
      hidden: { chairs, cabinet, shades, pots, frames, order: hooks },
      seen: { seat: left[seat]!, waiting, filed, file: FILES[file]!.name, hung, log, framed, answer: framed[answer]!, watered },
      lamps,
      update(dt: number) {
        motions.update(dt);
        time += dt;
        if (trail.at === 3) {
          const on = time % CONFIG.lostAndFound.blink < CONFIG.lostAndFound.blink / 2;
          lamps.forEach((lamp, i) => lamp.light(on === (i !== offbeat)));
        }
        // The pin is only there once somebody has said so.
        if (trail.at === 5) pin.setEnabled(true);
        real.mesh.setEnabled(!ctx.hasCard());
      },
    });
  },
};

export default lostAndFound;
