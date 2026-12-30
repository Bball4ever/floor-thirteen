import { balloon } from "./decor";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { DynamicTexture } from "@babylonjs/core/Materials/Textures/dynamicTexture";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Vector4 } from "@babylonjs/core/Maths/math.vector";
import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import { CONFIG } from "../config";
import { pick } from "../core/rng";
import type { Scope } from "../core/scope";
import { shuffled } from "../puzzles/card-choice";
import { TextPanel } from "../core/text-panel";
import type { Picture } from "../puzzles/art";
import { Dials } from "../puzzles/locks";
import { PictureSheet } from "../puzzles/pictures";
import { brief, OBJECTS } from "../puzzles/riddles";
import { nameOf } from "../puzzles/things";
import { follow, PickOne, Trail } from "../puzzles/trail";
import { beside, fixed, hiddenNote, onFar, onLeft, onRight } from "./fixtures";
import { buildShell } from "./kit";
import { shape } from "./shapes";
import type { Decoy, FloorDef } from "./types";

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
/** Five hooks with something lost on each. */
const HOOKS = [1.4, 2.75, 4.1, 5.45, 6.8].map((z) => onRight(8, z));
const HUNG: readonly Picture[] = ["umbrella", "hat", "glasses", "teddy", "scissors", "book", "shoe", "clock", "key"];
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
  timeBonus: CONFIG.lostAndFound.timeBonus,
  build(ctx) {
    const { scope, rng, riddleRng, sound } = ctx;
    const bounds = { minX: -8, maxX: 8, maxZ: 22 };
    buildShell(scope, bounds, 3.2, { floor: "#7c6a55", wall: "#b9c4b0", ceiling: "#e6dfcc", accent: "#4d7fa8", ground: "tiles" });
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

    // The counter, with a number to dial and a board that answers.
    shape(scope, "counter", { minX: -8, maxX: -7.5, minY: 0, maxY: 0.95, minZ: 1.2, maxZ: 4 }, "#8a5a3c");
    const board = new TextPanel(scope, "claims", { width: 2.4, height: 0.62, size: 0.26, background: "#22303a", frame: "#d9b05a", at: beside(COUNTER, 0, 0.92, 0.03), facing: COUNTER.facing });
    board.set("CLAIMS\nWhat's your number?", "#ffd27a");
    const digits = shuffled(riddleRng, COUNTS.map((_, i) => i + 1)).slice(0, 2) as [number, number];
    const dials = new Dials(ctx, digits, {
      at: COUNTER, labels: ["FIRST", "SECOND"], button: "Ring for service", wrong: "Nobody by that number has lost anything.",
      onSolved: () => {
        board.set(`NOW SERVING ${digits.join("")}\n${color}`, "#ffd27a");
        trail.solve(0);
      },
    });

    // Five lost things, and one of them has the rest of the claim pinned to it.
    const hung = shuffled(riddleRng, HUNG).slice(0, HOOKS.length);
    const tagged = Math.floor(riddleRng() * hung.length);
    const riddle = pick(riddleRng, brief(OBJECTS[hung[tagged]!]!));
    const things = new PictureSheet(scope, hung.map((picture) => ({ picture })), "#8a5a3c");
    const tags = HOOKS.map((at, i) => {
      fixed(scope, at, [-0.03, 0.03, 0.36, 0.44, 0, 0.12], "#d9b05a", 0.2);
      things.flat(i, beside(at, 0, 0, 0.05), at.facing, 0.66);
      return hiddenNote(scope, beside(at, 0, -0.62, 0.02), 0.62, 0.42);
    });
    const leftBehind = shuffled(riddleRng, LEFT_BEHIND).slice(0, STRIPES.length);
    const hooks = new PickOne(ctx, HOOKS.map((at, i) => ({ spot: beside(at, 0, 0, 0.1), label: `Check the ${nameOf(hung[i]!)}` })), tagged, () => {
      tags[tagged]!.write(symbol);
      sound.ding();
      trail.solve(1);
    }, "No tag on that one. It isn't even yours.");

    // How many of each hang on the far wall. The clue names the one there are as many of as stripes.
    const counted = leftBehind[real.stripes - 1]!;
    const wall = shuffled(riddleRng, STRIPES.flatMap((count, i) => Array.from({ length: count }, () => i)));
    const sheet = new PictureSheet(scope, leftBehind.map((picture) => ({ picture })), "#4d7fa8");
    wall.forEach((kind, i) => sheet.flat(kind, beside(onFar((i - 2.5) * 2.1, bounds.maxZ, 2.35), 0, 0, 0.03), 0, 1.15));

    const trail: Trail = new Trail([
      {
        where: "The claims counter on the left. Turn the dials to the two numbers, then ring the bell.",
        clue: `Your number? First: ${COUNTS[digits[0] - 1]}. Then: ${COUNTS[digits[1] - 1]}.`,
        get usables() { return dials.usables; },
        get step() { return dials.step; },
        hints: ["It's a number with two digits. The counter is on the left.", "Count each thing. Turn the dials to those numbers, then ring.", `The number is ${digits.join("")}.`],
      },
      {
        where: "The hooks on the right wall. One of the things there is talking about itself.",
        clue: `On a hook: ${riddle}`, note: color, placed: true,
        get usables() { return hooks.usables; },
        get step() { return hooks.step; },
        hints: ["Five lost things hang on the right wall. The riddle is one of them.", "Read it again, and picture each one saying it.", `Check the ${nameOf(hung[tagged]!)}.`],
      },
      {
        where: "Count that picture on the far wall. Then find the one card with that color, shape and stripes.",
        clue: `Color, shape, and one stripe for every ${counted} on the far wall.`, note: symbol,
        hints: ["You know the color and the shape. The far wall knows the stripes.", `Count the pictures high on the far wall. Each ${counted} is one stripe.`, `A ${COLORS[real.color]!.name} card with a ${SYMBOLS[real.symbol]}. Stripes: ${real.stripes}.`],
      },
    ]);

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
      update() {
        real.mesh.setEnabled(!ctx.hasCard());
      },
    });
  },
};

export default lostAndFound;
