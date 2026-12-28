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
    line(p, [56, 38], [70, 46], [74, 90]);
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

/** What someone in an office portrait looks like. */
export interface Face {
  glasses: boolean;
  hat: boolean;
  mustache: boolean;
}

function drawFace(p: Pen, { glasses, hat, mustache }: Face): void {
  shape(p, "#3a8fb7", [[14, 100], [24, 82], [76, 82], [86, 100]]);
  oval(p, "#e8c9a0", 50, 52, 26, 32);
  if (hat) {
    box(p, INK, 14, 28, 72, 7);
    box(p, "#8c3f4f", 28, 4, 44, 24);
  } else {
    // A big curl of hair, so no hat is as easy to see as a hat.
    shape(p, "#6b4a30", [[22, 46], [20, 20], [38, 8], [64, 6], [82, 22], [78, 46], [68, 28], [40, 28]]);
  }
  for (const x of [38, 62]) {
    dot(p, x, 50, 3.5);
    if (glasses) oval(p, null, x, 50, 11);
  }
  if (glasses) line(p, [49, 50], [51, 50]);
  if (mustache) shape(p, INK, [[50, 64], [70, 62], [78, 72], [50, 71], [22, 72], [30, 62]]);
  line(p, [42, 77], [50, 79], [58, 77]);
}

/** Something to show on a sign: a picture, a face, or a few letters or digits. */
export type Mark = { picture: Picture } | { face: Face } | { text: string };

/** Draws a mark into a square. */
export function drawMark(pen: Pen, mark: Mark, x: number, y: number, size: number): void {
  pen.save();
  pen.translate(x, y);
  pen.scale(size / 100, size / 100);
  pen.strokeStyle = INK;
  pen.lineWidth = 4;
  pen.lineJoin = pen.lineCap = "round";
  if ("picture" in mark) DRAW[mark.picture](pen);
  else if ("face" in mark) drawFace(pen, mark.face);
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
