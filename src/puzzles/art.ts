import { legalMoves, type Kind } from "../entities/chess";

/** Every picture in the building, drawn in code on a 100 by 100 square. */
type Pen = CanvasRenderingContext2D;

const INK = "#33241a";

function shape(pen: Pen, fill: string | null, points: readonly (readonly [number, number])[], open = false): void {
  pen.beginPath();
  points.forEach(([x, y], i) => (i ? pen.lineTo(x, y) : pen.moveTo(x, y)));
  if (!open) pen.closePath();
  if (fill) {
    pen.fillStyle = fill;
    pen.fill();
  }
  pen.stroke();
}
function oval(pen: Pen, fill: string | null, x: number, y: number, rx: number, ry = rx, from = 0, to = Math.PI * 2): void {
  pen.beginPath();
  pen.ellipse(x, y, rx, ry, 0, from, to);
  if (fill) {
    pen.fillStyle = fill;
    pen.fill();
  }
  pen.stroke();
}
const box = (pen: Pen, fill: string | null, x: number, y: number, w: number, h: number): void => shape(pen, fill, [[x, y], [x + w, y], [x + w, y + h], [x, y + h]]);
const line = (pen: Pen, ...points: [number, number][]): void => shape(pen, null, points, true);
function dot(pen: Pen, x: number, y: number, r = 3): void {
  pen.fillStyle = INK;
  pen.beginPath();
  pen.arc(x, y, r, 0, Math.PI * 2);
  pen.fill();
}
/** The foot every chess piece stands on. */
const foot = (pen: Pen): void => {
  box(pen, "#e9d9a8", 24, 80, 52, 10);
  shape(pen, "#e9d9a8", [[32, 80], [40, 48], [60, 48], [68, 80]]);
};

const DRAW = {
  // Objects for "what am I?" riddles.
  clock(p) {
    oval(p, "#fff8e6", 50, 50, 36);
    for (let i = 0; i < 12; i++) dot(p, 50 + Math.sin((i * Math.PI) / 6) * 29, 50 - Math.cos((i * Math.PI) / 6) * 29, 2);
    line(p, [50, 50], [50, 28]);
    line(p, [50, 50], [65, 58]);
  },
  candle(p) {
    box(p, "#f4ecdc", 38, 40, 24, 46);
    line(p, [50, 40], [50, 31]);
    shape(p, "#e8a13a", [[50, 8], [58, 22], [50, 32], [42, 22]]);
  },
  umbrella(p) {
    oval(p, "#c2477f", 50, 48, 38, 36, Math.PI, Math.PI * 2);
    line(p, [12, 48], [88, 48]);
    line(p, [50, 12], [50, 82]);
    oval(p, null, 58, 82, 8, 8, 0, Math.PI);
  },
  comb(p) {
    box(p, "#3a8fb7", 12, 28, 76, 18);
    for (let x = 16; x < 88; x += 9) line(p, [x, 46], [x, 74]);
  },
  needle(p) {
    shape(p, "#cfd3d6", [[18, 88], [72, 20], [82, 16], [82, 28]]);
    oval(p, "#fff8e6", 76, 23, 3, 3);
    line(p, [76, 23], [90, 40], [70, 52], [88, 68], [62, 82]);
  },
  egg(p) {
    p.beginPath();
    p.moveTo(50, 12);
    p.bezierCurveTo(74, 14, 84, 58, 76, 72);
    p.bezierCurveTo(66, 92, 34, 92, 24, 72);
    p.bezierCurveTo(16, 58, 26, 14, 50, 12);
    p.fillStyle = "#fff8e6";
    p.fill();
    p.stroke();
  },
  bottle(p) {
    shape(p, "#4f9a6a", [[42, 10], [58, 10], [58, 34], [70, 48], [70, 90], [30, 90], [30, 48], [42, 34]]);
    box(p, "#fff8e6", 30, 56, 40, 20);
  },
  chair(p) {
    box(p, "#8a5a3c", 26, 10, 48, 34);
    box(p, "#8a5a3c", 20, 52, 60, 10);
    line(p, [30, 44], [30, 52]);
    line(p, [70, 44], [70, 52]);
    for (const x of [24, 36, 64, 76]) line(p, [x, 62], [x, x === 24 || x === 76 ? 92 : 82]);
  },
  book(p) {
    shape(p, "#b0413a", [[14, 24], [50, 32], [86, 24], [86, 78], [50, 86], [14, 78]]);
    shape(p, "#fff8e6", [[20, 20], [50, 30], [50, 78], [20, 70]]);
    shape(p, "#fff8e6", [[80, 20], [50, 30], [50, 78], [80, 70]]);
  },
  shoe(p) {
    shape(p, "#2f6f73", [[16, 30], [40, 30], [48, 50], [82, 60], [88, 76], [16, 76]]);
    box(p, INK, 14, 76, 76, 7);
    for (const i of [0, 1, 2]) line(p, [40 + i * 8, 42 + i * 5], [52 + i * 8, 38 + i * 6]);
  },
  coin(p) {
    oval(p, "#d9a441", 50, 50, 36);
    oval(p, null, 50, 50, 28);
    oval(p, "#e8c46a", 50, 42, 8, 10);
    oval(p, "#e8c46a", 50, 68, 16, 12, Math.PI, Math.PI * 2);
  },
  balloon(p) {
    oval(p, "#c9502f", 50, 36, 25, 29);
    shape(p, "#c9502f", [[50, 65], [55, 72], [45, 72]]);
    line(p, [50, 72], [56, 80], [46, 88], [52, 96]);
  },
  // Things to carry.
  key(p) {
    oval(p, "#e8b04a", 26, 50, 18);
    oval(p, "#fff8e6", 26, 50, 7);
    shape(p, "#e8b04a", [[43, 45], [90, 45], [90, 66], [80, 66], [80, 55], [72, 55], [72, 64], [63, 64], [63, 55], [43, 55]]);
  },
  fuse(p) {
    box(p, "#cfe3e8", 26, 36, 48, 28);
    line(p, [30, 50], [42, 44], [50, 56], [58, 44], [70, 50]);
    box(p, "#a9adb0", 10, 32, 18, 36);
    box(p, "#a9adb0", 72, 32, 18, 36);
  },
  scissors(p) {
    shape(p, "#cfd3d6", [[46, 56], [72, 8], [76, 20], [54, 60]]);
    shape(p, "#cfd3d6", [[54, 56], [28, 8], [24, 20], [46, 60]]);
    for (const x of [34, 66]) {
      oval(p, "#c2477f", x, 76, 14, 16);
      oval(p, "#fff8e6", x, 76, 6, 8);
    }
    dot(p, 50, 54);
  },
  hammer(p) {
    box(p, "#a8713f", 44, 34, 12, 60);
    shape(p, "#8d9599", [[26, 12], [70, 12], [88, 30], [66, 32], [62, 38], [26, 38]]);
  },
  saw(p) {
    shape(p, "#cfd3d6", [[6, 40], [64, 32], [64, 62], ...Array.from({ length: 11 }, (_, i): [number, number] => [60 - i * 5, i % 2 ? 62 : 54]), [6, 52]]);
    shape(p, "#a8713f", [[62, 26], [90, 30], [94, 66], [82, 74], [62, 66]]);
    oval(p, "#fff8e6", 78, 49, 7, 10);
  },
  ladder(p) {
    box(p, "#c98f4e", 24, 6, 9, 88);
    box(p, "#c98f4e", 67, 6, 9, 88);
    for (const y of [16, 34, 52, 70]) box(p, "#e0b04a", 33, y, 34, 7);
  },
  hat(p) {
    box(p, "#3a4f7a", 28, 18, 44, 50);
    box(p, "#c9502f", 28, 54, 44, 12);
    oval(p, "#3a4f7a", 50, 72, 42, 9);
  },
  scarf(p) {
    shape(p, "#c9502f", [[52, 44], [72, 40], [80, 88], [58, 92]]);
    line(p, [58, 60], [75, 57]);
    line(p, [60, 72], [78, 69]);
    shape(p, "#e07b39", [[14, 22], [50, 34], [86, 22], [88, 42], [50, 56], [12, 42]]);
  },
  tie(p) {
    shape(p, "#4f7a9a", [[42, 26], [58, 26], [68, 74], [50, 94], [32, 74]]);
    shape(p, "#3a5f7a", [[38, 8], [62, 8], [58, 26], [42, 26]]);
    line(p, [38, 48], [60, 38]);
    line(p, [35, 64], [64, 52]);
  },
  glasses(p) {
    line(p, [6, 36], [14, 42]);
    line(p, [94, 36], [86, 42]);
    for (const x of [28, 72]) oval(p, "#cfe3e8", x, 50, 18, 16);
    line(p, [46, 46], [54, 46]);
  },
  teddy(p) {
    for (const x of [30, 70]) oval(p, "#a8713f", x, 16, 10);
    for (const x of [22, 78]) oval(p, "#a8713f", x, 60, 11, 9);
    for (const x of [32, 68]) oval(p, "#a8713f", x, 88, 12, 8);
    oval(p, "#a8713f", 50, 68, 24, 23);
    oval(p, "#e8c9a0", 50, 70, 13, 13);
    oval(p, "#a8713f", 50, 32, 23, 20);
    oval(p, "#e8c9a0", 50, 39, 9, 7);
    dot(p, 41, 28);
    dot(p, 59, 28);
    dot(p, 50, 36);
  },
  blanket(p) {
    shape(p, "#4f7a9a", [[10, 30], [70, 18], [92, 34], [92, 74], [32, 88], [10, 72]]);
    shape(p, "#7fb3c9", [[10, 30], [70, 18], [92, 34], [32, 46]]);
    line(p, [32, 46], [32, 88]);
    line(p, [32, 60], [92, 46]);
    line(p, [32, 74], [92, 60]);
  },
  bone(p) {
    for (const [x, y] of [[22, 38], [22, 60], [78, 38], [78, 60]] as const) oval(p, "#fff8e6", x, y, 12);
    p.fillStyle = "#fff8e6";
    p.fillRect(22, 40, 56, 19);
    line(p, [32, 41], [68, 41]);
    line(p, [32, 58], [68, 58]);
  },
  // Things that belong in a story.
  bowl(p) {
    for (const x of [36, 50, 64]) line(p, [x, 34], [x - 5, 24], [x + 5, 16], [x, 6]);
    oval(p, "#4f7a9a", 50, 46, 40, 40, 0, Math.PI);
    oval(p, "#f0dcae", 50, 46, 40, 9);
    box(p, "#3a5f7a", 34, 84, 32, 7);
  },
  brick(p) {
    shape(p, "#d9694a", [[8, 40], [28, 24], [94, 24], [74, 40]]);
    shape(p, "#a8412f", [[74, 40], [94, 24], [94, 60], [74, 78]]);
    box(p, "#c2553a", 8, 40, 66, 38);
    for (const x of [24, 41, 58]) oval(p, "#8a3426", x, 59, 5, 9);
  },
  slipper(p) {
    shape(p, "#cfeaf2", [[12, 26], [30, 24], [48, 50], [78, 58], [92, 70], [84, 78], [46, 76], [28, 56], [24, 88], [14, 88]]);
    line(p, [22, 34], [40, 60], [70, 68]);
    for (const [x, y] of [[84, 30], [62, 18]] as const) shape(p, "#fff8e6", [[x, y - 11], [x + 4, y - 3], [x + 11, y], [x + 4, y + 3], [x, y + 11], [x - 4, y + 3], [x - 11, y], [x - 4, y - 3]]);
  },
  basket(p) {
    oval(p, null, 50, 48, 32, 38, Math.PI, Math.PI * 2);
    shape(p, "#fff8e6", [[20, 48], [34, 34], [50, 44], [66, 34], [80, 48]]);
    shape(p, "#c98f4e", [[12, 48], [88, 48], [78, 90], [22, 90]]);
    for (const y of [62, 76]) line(p, [16, y], [84, y]);
    for (const x of [34, 50, 66]) line(p, [x, 48], [x, 90]);
  },
  apple(p) {
    p.beginPath();
    p.moveTo(50, 30);
    p.bezierCurveTo(26, 14, 6, 38, 18, 66);
    p.bezierCurveTo(28, 92, 40, 92, 50, 86);
    p.bezierCurveTo(60, 92, 72, 92, 82, 66);
    p.bezierCurveTo(94, 38, 74, 14, 50, 30);
    p.fillStyle = "#c93a32";
    p.fill();
    p.stroke();
    line(p, [50, 32], [54, 10]);
    shape(p, "#5f9a4a", [[54, 18], [70, 6], [78, 14], [66, 22]]);
  },
  beans(p) {
    for (const [x, y, color] of [[30, 34, "#7fb35a"], [68, 28, "#c2477f"], [36, 70, "#e8b04a"], [72, 66, "#4f7a9a"]] as const) {
      oval(p, color, x, y, 19, 13);
      oval(p, "#fff8e6", x, y - 5, 5, 3);
    }
  },
  gingerbread(p) {
    for (const [x, y] of [[20, 48], [80, 48], [36, 86], [64, 86]] as const) oval(p, "#b0733c", x, y, 11, 10);
    p.fillStyle = "#b0733c";
    p.fillRect(20, 42, 60, 14);
    oval(p, "#b0733c", 50, 62, 20, 25);
    oval(p, "#b0733c", 50, 24, 19);
    for (const x of [43, 57]) dot(p, x, 20);
    oval(p, null, 50, 24, 9, 9, 0.3, Math.PI - 0.3);
    for (const y of [54, 66, 78]) oval(p, "#fff8e6", 50, y, 3.5);
  },
  medal(p) {
    shape(p, "#4f7a9a", [[24, 4], [44, 4], [58, 44], [44, 48]]);
    shape(p, "#c9502f", [[76, 4], [56, 4], [42, 44], [56, 48]]);
    oval(p, "#e8b04a", 50, 68, 27);
    oval(p, "#f4d48a", 50, 68, 19);
    line(p, [44, 62], [51, 56], [51, 80]);
  },
  // Chess pieces.
  king(p) {
    foot(p);
    shape(p, "#e9d9a8", [[32, 26], [68, 26], [62, 48], [38, 48]]);
    line(p, [50, 26], [50, 6]);
    line(p, [42, 14], [58, 14]);
  },
  queen(p) {
    foot(p);
    shape(p, "#e9d9a8", [[36, 48], [26, 16], [40, 30], [50, 12], [60, 30], [74, 16], [64, 48]]);
    for (const [x, y] of [[26, 14], [50, 10], [74, 14]] as const) dot(p, x, y, 4);
  },
  rook(p) {
    foot(p);
    shape(p, "#e9d9a8", [[30, 48], [30, 18], [38, 18], [38, 26], [46, 26], [46, 18], [54, 18], [54, 26], [62, 26], [62, 18], [70, 18], [70, 48]]);
  },
  bishop(p) {
    foot(p);
    oval(p, "#e9d9a8", 50, 33, 14, 18);
    oval(p, "#e9d9a8", 50, 11, 4);
    line(p, [54, 38], [62, 24]);
  },
  knight(p) {
    box(p, "#e9d9a8", 24, 80, 52, 10);
    shape(p, "#e9d9a8", [[34, 80], [40, 54], [30, 58], [20, 50], [38, 26], [42, 12], [50, 22], [68, 34], [72, 80]]);
    dot(p, 42, 34);
  },
  pawn(p) {
    foot(p);
    oval(p, "#e9d9a8", 50, 36, 14);
  },
  // Who to walk like.
  crab(p) {
    for (const s of [-1, 1]) {
      for (const y of [58, 66, 74]) line(p, [50 + s * 20, y - 4], [50 + s * 36, y - 4], [50 + s * 42, y + 10]);
      line(p, [50 + s * 20, 48], [50 + s * 34, 34]);
      oval(p, "#c9502f", 50 + s * 34, 24, 10, 11);
      shape(p, "#fff8e6", [[50 + s * 34, 24], [50 + s * 30, 10], [50 + s * 38, 10]]);
      line(p, [50 + s * 8, 48], [50 + s * 8, 36]);
      dot(p, 50 + s * 8, 34, 4);
    }
    oval(p, "#c9502f", 50, 60, 27, 17);
  },
  frog(p) {
    // All four legs show, because the hallway asks about them.
    line(p, [54, 62], [66, 80], [50, 90], [70, 95]);
    line(p, [26, 60], [12, 68], [2, 66]);
    line(p, [62, 62], [82, 76], [60, 88], [84, 94]);
    line(p, [36, 62], [24, 80], [12, 78]);
    oval(p, "#4f9a4a", 48, 48, 28, 19);
    for (const x of [26, 40]) {
      oval(p, "#fff8e6", x, 28, 8);
      dot(p, x - 2, 28, 3.5);
    }
    line(p, [22, 46], [32, 52], [44, 48]);
    for (const x of [20, 44, 68]) line(p, [x, 98], [x + 10, 98]);
  },
  rower(p) {
    // The boat's pointed end is on the left, and the rower's face is on the right.
    shape(p, "#8a5a3c", [[4, 60], [92, 60], [84, 78], [22, 78]]);
    line(p, [50, 60], [46, 38]);
    oval(p, "#e8c9a0", 46, 27, 10);
    dot(p, 51, 25, 2);
    line(p, [47, 44], [64, 48], [76, 42]);
    line(p, [76, 42], [48, 92]);
    line(p, [6, 88], [18, 84], [30, 88]);
    line(p, [66, 90], [78, 86], [90, 90]);
  },
  giraffe(p) {
    // The far pair of legs first, behind the near one.
    shape(p, "#b98a36", [[42, 68], [50, 68], [50, 88], [43, 88]]);
    shape(p, "#b98a36", [[70, 58], [78, 62], [80, 88], [73, 88]]);
    shape(p, "#e0b04a", [[30, 92], [30, 62], [50, 56], [62, 22], [74, 22], [70, 62], [68, 92], [60, 92], [58, 72], [40, 72], [38, 92]]);
    shape(p, "#e0b04a", [[60, 24], [62, 12], [78, 8], [90, 14], [88, 22], [74, 26]]);
    dot(p, 72, 15);
    for (const [x, y] of [[65, 36], [62, 50], [44, 64], [56, 64]] as const) dot(p, x, y, 4);
    oval(p, "#4f9a4a", 90, 6, 12, 7);
  },
  ostrich(p) {
    oval(p, "#4a4038", 36, 42, 24, 17);
    line(p, [32, 58], [30, 90]);
    line(p, [42, 58], [44, 90]);
    // The neck has its own color, or it looks like a third leg.
    shape(p, "#e8b7a0", [[55, 33], [74, 41], [79, 88], [71, 88], [67, 48], [55, 44]]);
    line(p, [6, 90], [94, 90]);
    shape(p, "#e0b04a", [[62, 90], [74, 78], [86, 90]]);
    shape(p, "#fff8e6", [[14, 38], [2, 26], [6, 44], [0, 54]]);
  },
  // Plain signs.
  moon(p) {
    p.beginPath();
    p.arc(50, 50, 36, Math.PI * 0.35, Math.PI * 1.65);
    p.quadraticCurveTo(34, 50, 66, 82);
    p.closePath();
    p.fillStyle = "#e8b04a";
    p.fill();
    p.stroke();
  },
  star(p) {
    shape(p, "#e8b04a", Array.from({ length: 10 }, (_, i): [number, number] => {
      const [r, a] = [i % 2 ? 17 : 40, (i / 10) * Math.PI * 2 - Math.PI / 2];
      return [50 + Math.cos(a) * r, 53 + Math.sin(a) * r];
    }));
  },
  bolt(p) {
    shape(p, "#e8b04a", [[58, 6], [22, 56], [46, 56], [38, 94], [78, 40], [54, 40]]);
  },
  heart(p) {
    p.beginPath();
    p.moveTo(50, 88);
    p.bezierCurveTo(-10, 46, 24, -6, 50, 28);
    p.bezierCurveTo(76, -6, 110, 46, 50, 88);
    p.fillStyle = "#e8b04a";
    p.fill();
    p.stroke();
  },
  eye(p) {
    p.beginPath();
    p.moveTo(6, 50);
    p.quadraticCurveTo(50, 4, 94, 50);
    p.quadraticCurveTo(50, 96, 6, 50);
    p.fillStyle = "#fff8e6";
    p.fill();
    p.stroke();
    oval(p, "#e8b04a", 50, 50, 17);
    dot(p, 50, 50, 8);
  },
  /** Swims to the left. */
  fish(p) {
    shape(p, "#e07b39", [[70, 50], [94, 28], [94, 72]]);
    oval(p, "#e07b39", 42, 50, 34, 20);
    oval(p, "#fff8e6", 24, 45, 5);
    dot(p, 23, 45, 2.5);
    line(p, [52, 44], [62, 50], [52, 56]);
  },
  mug(p) {
    oval(p, null, 70, 54, 14, 16);
    box(p, "#d9a441", 24, 30, 44, 52);
  },
  plant(p) {
    for (const [x, y] of [[26, 26], [50, 10], [74, 26]] as const) {
      line(p, [50, 60], [x, y + 8]);
      oval(p, "#4f9a4a", x, y + 6, 11, 14);
    }
    shape(p, "#b8573a", [[30, 58], [70, 58], [64, 92], [36, 92]]);
  },
} satisfies Record<string, (pen: Pen) => void>;

export type Picture = keyof typeof DRAW;
export const PICTURES = Object.keys(DRAW) as Picture[];

/** How a chess piece moves, on five squares by five with the piece in the middle. */
function drawMoves(p: Pen, kind: Kind): void {
  const piece = { kind, col: 2, row: 2 };
  const reached = legalMoves(piece, [piece]);
  p.lineWidth = 2;
  for (let col = 0; col < 5; col++) {
    for (let row = 0; row < 5; row++) box(p, (col + row) % 2 ? "#e6d6b4" : "#a08a72", col * 20, row * 20, 20, 20);
  }
  for (const { to } of reached) if (to.col < 5 && to.row < 5) oval(p, "#c9502f", to.col * 20 + 10, 90 - to.row * 20, 6);
  box(p, INK, 43, 43, 14, 14);
}

function drawPipe(p: Pen, sides: number): void {
  // Up to the very edge, and never into the picture beside it.
  p.beginPath();
  p.rect(-9.5, -9.5, 119, 119);
  p.clip();
  for (const [width, color] of [[34, INK], [22, "#5f7f92"]] as const) {
    p.strokeStyle = color;
    p.lineWidth = width;
    p.beginPath();
    [[50, -8], [108, 50], [50, 108], [-8, 50]].forEach(([x, y], side) => {
      if (!(sides & (1 << side))) return;
      p.moveTo(50, 50);
      p.lineTo(x!, y!);
    });
    p.stroke();
  }
}

function drawHands(p: Pen, [short, long]: readonly [number, number]): void {
  oval(p, "#fffaf0", 50, 50, 46);
  for (let i = 0; i < 12; i++) {
    const [x, y] = [Math.sin((i * Math.PI) / 6), -Math.cos((i * Math.PI) / 6)];
    box(p, INK, 50 + x * 38 - 2, 50 + y * 38 - 2, 4, 4);
  }
  for (const [at, far, width] of [[short, 20, 8], [long, 33, 4]] as const) {
    p.lineWidth = width;
    p.beginPath();
    p.moveTo(50, 50);
    p.lineTo(50 + Math.sin((at * Math.PI) / 6) * far, 50 - Math.cos((at * Math.PI) / 6) * far);
    p.stroke();
  }
}

export type Mark = { picture: Picture } | { moves: Kind } | { text: string } | /** A pipe, by its ends: 1 up, 2 right, 4 down, 8 left. */ { sides: number } | /** A clock, and which numbers its hands point at. */ { hands: readonly [short: number, long: number] };

/** Draws a mark into a square. */
export function drawMark(pen: Pen, mark: Mark, x: number, y: number, size: number): void {
  pen.save();
  pen.translate(x, y);
  pen.scale(size / 100, size / 100);
  pen.strokeStyle = INK;
  pen.lineWidth = 4;
  pen.lineJoin = pen.lineCap = "round";
  if ("picture" in mark) DRAW[mark.picture](pen);
  else if ("moves" in mark) drawMoves(pen, mark.moves);
  else if ("sides" in mark) drawPipe(pen, mark.sides);
  else if ("hands" in mark) drawHands(pen, mark.hands);
  else {
    pen.fillStyle = INK;
    const size = Math.min(74, 125 / mark.text.length);
    pen.font = `bold ${size}px Arial, Helvetica, sans-serif`;
    pen.textAlign = "center";
    pen.textBaseline = "alphabetic";
    // Digits sit exactly in the middle, so they turn into each other upside down.
    pen.fillText(mark.text, 50, 50 + size * 0.36);
  }
  pen.restore();
}
