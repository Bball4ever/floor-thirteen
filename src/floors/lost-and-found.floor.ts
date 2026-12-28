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
import { ClueHunt } from "../puzzles/clue-hunt";
import type { Place } from "./furniture";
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

/**
 * Verses about each thing printed on the card. The last word is missing, and the rhyme gives it away.
 * Purple is the one color nothing rhymes with, so its verses are about that. Other colors, shapes and
 * numbers turn up too, but only as what the card is not.
 */
export const VERSES = {
  color: {
    red: ["Green is the grass, and the blue's overhead.\nBoth of them lovely, but my color's ____.", "I blushed when you lost me, from chin up to head.\nNot yellow with worry. My color was ____."],
    blue: ["Roses are red, as you already knew.\nI'm in the next line, and my color is ____.", "Bananas are yellow, and plums purple, too.\nI'm not in the fruit bowl. My color is ____."],
    green: ["Not red like a stop sign. I'm more in between\nthe yellow and blue, and my color is ____.", "The cleanest lost card that the clerk's ever seen\nis not red or blue, and its color is ____."],
    yellow: ["The blues aren't for me. I'm a cheerful old fellow.\nI'm never seen red, and my color is ____.", "Purple is loud, but I'm quiet and mellow.\nI ripened from green, and my color is ____."],
    purple: ["My color's like orange. We both make you sigh.\nNo poet can rhyme us. They don't even ____.", "Red rhymes with bed, and blue rhymes with you.\nMy color has no rhyme, whatever you ____."],
  },
  symbol: {
    circle: ["Stars have their points. I have none to be found.\nI've no corners either. My shape is just ____.", "Set me on a hill and I'll roll to the ground.\nA square would just sit there. My shape is all ____."],
    square: ["Round things may roll, but I'm stuck over there.\nMy sides are all equal. My shape is a ____.", "A star has five points, but I don't really care.\nFour corners will do me. My shape is a ____."],
    triangle: ["A square has four corners. I knew when to stop.\nI'm flat on the bottom, one point at the ____.", "Cut up a pizza and take me. How nice!\nThe pie may be round, but my shape is a ____."],
    star: ["Round is the moon, and it's ever so far.\nLook right beside it. My shape is a ____.", "I'm not on the square where they park every car.\nLook up after dark, and my shape is a ____."],
  },
  stripes: [
    ["Two is a crowd, and three isn't much fun.\nCount up my stripes, and you'll stop after ____.", "Don't look for twins. When the counting is done,\nmy stripe has no brother. The number is ____."],
    ["One would be lonely, and three wouldn't do.\nStripes come in pairs here. The number is ____.", "Three mice had stripes, and then one of them flew.\nCount who was left, and the number is ____."],
    ["One stripe for you, and then two more for me.\nAdd them together. The number is ____.", "Not one little pig, and not two, you'll agree.\nMy stripes match the story. The number is ____."],
  ],
} as const;

/** Where a verse may be hidden. */
const HIDING: readonly Place[] = [
  { piece: "suitcase", x: -5.6, z: 0.8, turn: 2 }, { piece: "coat", x: 5.6, z: 0.6, turn: 2 }, { piece: "carton", x: -7.5, z: 7.65, turn: 3 },
  { piece: "bin", x: 7.6, z: 11.95 }, { piece: "crate", x: -7.5, z: 16.25, turn: 3 }, { piece: "cabinet", x: 2.5, z: 21.5 }, { piece: "armchair", x: -6.6, z: 21.2 },
];
/** Other people's things. Everything about them is true, and none of it is about a keycard. */
const OTHERS = [
  "Lost: one umbrella. It's yellow, with two stripes.", "Lost: one scarf. Green, and it has three stripes.", "Lost: one balloon. Shaped like a star, and very red.",
  "Lost: one blue cushion. Square, with a single stripe.", "Lost: one purple hat. From above, it's a circle.",
];
const JOKES = [
  "Lost: sense of direction. Reward: directions.", "Unclaimed items become furniture.", "Somebody lost this empty space. They want it back.", "Nothing here. It was lost, too.",
];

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
  riddle: "Fifty-nine liars and one honest card.",
  accent: "#4d7fa8",
  keepsake: { picture: "umbrella", memories: ["From where the truth was outnumbered.", "From where I found what everyone else had lost.", "From where picking the first one I liked cost me."] },
  allows: ["mannequins", "copycat"],
  timeBonus: CONFIG.lostAndFound.timeBonus,
  build(ctx) {
    const { scope, rng, riddleRng, sound } = ctx;
    const bounds = { minX: -8, maxX: 8, maxZ: 22 };
    buildShell(scope, bounds, 3.2, { floor: "#7c6a55", wall: "#b9c4b0", ceiling: "#e6dfcc", accent: "#4d7fa8", ground: "tiles" });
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
    const wanted = [
      pick(riddleRng, VERSES.color[COLORS[real.color]!.name]),
      pick(riddleRng, VERSES.symbol[SYMBOLS[real.symbol]!]),
      pick(riddleRng, VERSES.stripes[real.stripes - 1]!),
    ];
    const hunt = new ClueHunt(ctx, HIDING, wanted, JOKES, { heading: "Wanted: one keycard.", spares: shuffled(riddleRng, OTHERS).slice(0, 2) });

    const decoys = cards.filter((card) => card !== real);
    const instance = {
      bounds,
      height: 3.2,
      cardSpots: [real.spot],
      drawsCard: true,
      alsoGlow: cards.map((card) => card.mesh),
      decoys,
      cards,
      tables,
      wanted,
      hunt,
      get notebook() {
        return hunt.notebook;
      },
      get usables() {
        return hunt.usables;
      },
      nextStep: () => hunt.step,
      get clue() {
        return hunt.done ? "The last word of each verse is lost, too." : "Three verses describe it. Somebody lost those as well.";
      },
      get hints() {
        if (!hunt.done) return hunt.hints;
        const [color, symbol] = [COLORS[real.color]!.name, SYMBOLS[real.symbol]!];
        return ["Say each verse out loud. The missing word rhymes.", `The color is ${color}.`, `A ${color} card with a ${symbol}. Stripes: ${real.stripes}.`];
      },
      onDecoy(decoy: Decoy) {
        (decoy as Card).mesh.setEnabled(false);
        sound.creak();
      },
      update() {
        real.mesh.setEnabled(!ctx.hasCard());
      },
    };
    return instance;
  },
};

export default lostAndFound;
