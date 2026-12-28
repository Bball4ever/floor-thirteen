import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { DynamicTexture } from "@babylonjs/core/Materials/Textures/dynamicTexture";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Vector4 } from "@babylonjs/core/Maths/math.vector";
import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Rng } from "../core/rng";
import type { Scope } from "../core/scope";
import { TextPanel } from "../core/text-panel";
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
const PER_TABLE = SYMBOLS.length * STRIPES.length;
const TABLES = [5, 8.4, 11.8, 15.2, 18.6];
const TOP = 0.95;
/** Cards along one side of a table, and the space between them. */
const ALONG = PER_TABLE / 2;
const GAP = 0.85;

interface Card extends Decoy {
  color: number;
  symbol: number;
  stripes: number;
  mesh: Mesh;
}

function shuffle<T>(rng: Rng, items: T[]): T[] {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [items[i], items[j]] = [items[j]!, items[i]!];
  }
  return items;
}

/** All 60 faces share one picture, so they cost one material. */
function paintFaces(scope: Scope): StandardMaterial {
  const material = new StandardMaterial("card-faces", scope.scene);
  material.specularColor = Color3.Black();
  material.emissiveColor = new Color3(0.35, 0.35, 0.35);
  if (typeof document !== "undefined") {
    const [w, h] = [128, 84];
    const texture = new DynamicTexture("card-faces", { width: w * PER_TABLE, height: h * COLORS.length }, scope.scene, true);
    const pen = texture.getContext() as CanvasRenderingContext2D;
    COLORS.forEach(({ name, paint }, row) => {
      for (let i = 0; i < PER_TABLE; i++) {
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
  build(ctx) {
    const { scope, rng, sound } = ctx;
    const bounds = { minX: -7, maxX: 7, maxZ: 22 };
    buildShell(scope, bounds, 3.2, { floor: "#7c6a55", wall: "#b9c4b0", ceiling: "#e6dfcc", accent: "#4d7fa8", ground: "tiles" });
    hangPosters(scope, bounds, "#4d7fa8", [
      { wall: "door", along: -2.7, text: "Lost: sense of direction.\nReward: directions." },
      { wall: "door", along: 2.7, text: "Unclaimed items\nbecome furniture." },
    ]);
    const faces = paintFaces(scope);

    const cards: Card[] = [];
    const order = shuffle(rng, COLORS.map((_, i) => i));
    TABLES.forEach((z, table) => {
      const half = (ALONG * GAP) / 2;
      scope.box("table", { minX: -half - 0.1, maxX: half + 0.1, minY: 0, maxY: TOP, minZ: z - 0.45, maxZ: z + 0.45 }, "#8a6a48");
      const kinds = shuffle(rng, Array.from({ length: PER_TABLE }, (_, i) => i));
      kinds.forEach((kind, i) => {
        const color = order[table]!;
        const spot = { x: ((i % ALONG) - (ALONG - 1) / 2) * GAP, y: TOP + 0.17, z: z + (i < ALONG ? -0.3 : 0.3) };
        const [u, v] = [1 / PER_TABLE, 1 / COLORS.length];
        // Pictures are stored bottom up.
        const face = new Vector4(kind * u, 1 - (color + 1) * v, (kind + 1) * u, 1 - color * v);
        const mesh = CreateBox("card", { width: 0.4, height: 0.27, depth: 0.02, faceUV: [face, face, face, face, face, face], wrap: true }, scope.scene);
        mesh.position.set(spot.x, spot.y, spot.z);
        mesh.isPickable = false;
        mesh.material = faces;
        scope.onDispose(() => mesh.dispose());
        cards.push({ spot, taken: false, color, symbol: Math.floor(kind / STRIPES.length), stripes: (kind % STRIPES.length) + 1, mesh });
      });
    });

    const real = cards[Math.floor(rng() * cards.length)]!;
    const stripes = `${["one", "two", "three"][real.stripes - 1]} stripe${real.stripes > 1 ? "s" : ""}`;
    const wanted = `LOST\n${COLORS[real.color]!.name} card\n${SYMBOLS[real.symbol]}\n${stripes}`;
    const posters = [
      { at: { x: -2.3, y: 1.6, z: 2.6 }, facing: 0 },
      { at: { x: 2.3, y: 1.6, z: 2.6 }, facing: 0 },
      { at: { x: 0, y: 1.7, z: 21.98 }, facing: 0 },
      { at: { x: -6.98, y: 1.7, z: 10 }, facing: -Math.PI / 2 },
      { at: { x: 6.98, y: 1.7, z: 13.4 }, facing: Math.PI / 2 },
    ];
    posters.forEach((place, i) => {
      new TextPanel(scope, `poster-${i}`, { width: 1.3, height: 1.2, size: 0.14, background: "#f7efd8", ...place }).set(wanted, "#3a2a1c");
      if (i < 2) {
        const { x, z } = place.at;
        scope.box("board", { minX: x - 0.7, maxX: x + 0.7, minY: 0, maxY: 2.25, minZ: z + 0.01, maxZ: z + 0.07 }, "#8a6a48");
      }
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
      wanted,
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
