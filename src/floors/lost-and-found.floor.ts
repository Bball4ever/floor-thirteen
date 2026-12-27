import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { DynamicTexture } from "@babylonjs/core/Materials/Textures/dynamicTexture";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Vector4 } from "@babylonjs/core/Maths/math.vector";
import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import { CONFIG } from "../config";
import { pick } from "../core/rng";
import type { Scope } from "../core/scope";
import { TextPanel } from "../core/text-panel";
import { shuffled } from "../puzzles/card-choice";
import { buildShell, hangPosters } from "./kit";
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

/** One riddle for each thing printed on the card. Never the word itself. */
export const RIDDLES = {
  color: {
    red: ["My color makes cars wait.", "My color makes bulls angry, people say."],
    blue: ["My color is a day with no clouds.", "My color is how sad people feel."],
    green: ["My color is the neighbor's nicer lawn.", "My color tells cars to go."],
    yellow: ["My color hides inside every egg.", "My color is a banana, when it's ready."],
    purple: ["My color is what red and blue make.", "My color is grape, and royal robes."],
  },
  symbol: {
    circle: ["My shape has no corners to hide in.", "My shape has no beginning and no end."],
    square: ["My shape has four sides. No side is longer.", "My shape is a chessboard, or any one piece of it."],
    triangle: ["My shape is one corner short of a square.", "My shape is a slice of pizza."],
    star: ["My shape comes out at night.", "People wish on my shape when it falls."],
  },
  stripes: [
    ["Stripes: as many as the noses on your face.", "Stripes: as many as the moons over this building."],
    ["Stripes: as many as the sides to every story.", "Stripes: as many as it takes to tango."],
    ["Stripes: as many as the wishes in a lamp.", "Stripes: as many as the lights on a traffic signal."],
  ],
} as const;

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
  allows: ["mannequins", "copycat"],
  timeBonus: CONFIG.lostAndFound.timeBonus,
  build(ctx) {
    const { scope, rng, riddleRng, sound } = ctx;
    const bounds = { minX: -8, maxX: 8, maxZ: 22 };
    buildShell(scope, bounds, 3.2, { floor: "#7c6a55", wall: "#b9c4b0", ceiling: "#e6dfcc", accent: "#4d7fa8", ground: "tiles" });
    hangPosters(scope, bounds, "#4d7fa8", [
      { wall: "door", along: -2.7, text: "Lost: sense of direction.\nReward: directions." },
      { wall: "door", along: 2.7, text: "Unclaimed items\nbecome furniture." },
    ]);
    const faces = paintFaces(scope);

    const cards: Card[] = [];
    const slots: { x: number; z: number; side: number }[] = [];
    const tables = ROWS.flatMap((row) => COLUMNS.map((column) => ({
      x: column + (riddleRng() * 2 - 1) * NUDGE.x,
      z: row + (riddleRng() * 2 - 1) * NUDGE.z,
    })));
    for (const { x, z } of tables) {
      const { halfWidth, halfDepth, top } = TABLE;
      scope.box("table", { minX: x - halfWidth, maxX: x + halfWidth, minY: 0, maxY: top, minZ: z - halfDepth, maxZ: z + halfDepth }, "#8a6a48");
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
      pick(riddleRng, RIDDLES.color[COLORS[real.color]!.name]),
      pick(riddleRng, RIDDLES.symbol[SYMBOLS[real.symbol]!]),
      pick(riddleRng, RIDDLES.stripes[real.stripes - 1]!),
    ];
    // One riddle each, in three different corners of the room.
    const posters = [
      { at: { x: -2.6, y: 1.6, z: 2.6 }, facing: 0 },
      { at: { x: 7.98, y: 1.7, z: 11.9 }, facing: Math.PI / 2 },
      { at: { x: -2.5, y: 1.7, z: 21.98 }, facing: 0 },
    ];
    shuffled(riddleRng, wanted).forEach((text, i) => {
      const place = posters[i]!;
      new TextPanel(scope, `poster-${i}`, { width: 1.7, height: 1.2, size: 0.13, background: "#f7efd8", frame: "#4d7fa8", ...place }).set(`LOST: ONE CARD\n${text}`, "#3a2a1c");
      if (i > 0) return;
      const { x, z } = place.at;
      scope.box("board", { minX: x - 0.9, maxX: x + 0.9, minY: 0, maxY: 2.25, minZ: z + 0.01, maxZ: z + 0.07 }, "#8a6a48");
    });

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
      posters: posters.map(({ at }) => at),
      wanted,
      clue: "It's been reported missing three times.",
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
