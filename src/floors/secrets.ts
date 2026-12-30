import type { GameSound } from "../audio/sound";
import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { VertexBuffer } from "@babylonjs/core/Buffers/buffer";
import { CONFIG } from "../config";
import { NavGrid } from "../core/nav";
import { overlaps, sightBlocked, type Box, type Vec3 } from "../core/physics";
import type { Rng } from "../core/rng";
import type { Scope } from "../core/scope";
import { TextPanel } from "../core/text-panel";
import { shuffled } from "../puzzles/card-choice";
import type { Mark } from "../puzzles/art";
import { PictureSheet } from "../puzzles/pictures";
import { makeTeaser, type Teaser } from "../puzzles/teasers";
import { makeHalf, type Half } from "../puzzles/halves";
import { CAT, INK, STASH, THANKS, type Finds, type Hiding } from "../puzzles/story";
import { sitCat } from "./cat";
import { ELEVATOR_FRONT } from "./kit";
import type { FloorInstance, Usable } from "./types";

interface WallSpot extends Vec3 {
  /** Which way someone looks to face it. */
  readonly facing: number;
}

const HALF = 0.3;
const DEEP = 0.25;
const LIT = "#ffc861";

/** The room a thing on the wall needs in front of it. */
function around({ x, y, z, facing }: WallSpot): Box {
  const [into, along] = [{ x: -Math.sin(facing), z: -Math.cos(facing) }, { x: Math.abs(Math.cos(facing)), z: Math.abs(Math.sin(facing)) }];
  const ends = (at: number, out: number, wide: number): [number, number] => {
    const all = [at - wide * HALF + out * 0.012, at + wide * HALF + out * 0.012, at - wide * HALF + out * DEEP, at + wide * HALF + out * DEEP];
    return [Math.min(...all), Math.max(...all)];
  };
  const [minX, maxX] = ends(x, into.x, along.x);
  const [minZ, maxZ] = ends(z, into.z, along.z);
  return { minX, maxX, minY: y - HALF, maxY: y + HALF, minZ, maxZ };
}

/** Is anything drawn inside this box? Parts drawn together are checked one triangle at a time. */
function drawnIn(box: Box, meshes: readonly AbstractMesh[]): boolean {
  const hits = (low: Vector3, high: Vector3): boolean =>
    overlaps(box, { minX: low.x, maxX: high.x, minY: low.y, maxY: high.y, minZ: low.z, maxZ: high.z });
  return meshes.some((mesh) => {
    if (mesh.name === "shadows") return false;
    const { minimumWorld, maximumWorld } = mesh.getBoundingInfo().boundingBox;
    if (!hits(minimumWorld, maximumWorld)) return false;
    if (mesh.hasThinInstances) {
      const { vectors } = mesh.getBoundingInfo().boundingBox;
      const own = (mesh as Mesh).rawBoundingInfo?.boundingBox.vectors ?? vectors;
      return (mesh as Mesh).thinInstanceGetWorldMatrices().some((matrix) => {
        const corners = own.map((corner) => Vector3.TransformCoordinates(corner, matrix));
        return hits(corners.reduce((a, b) => Vector3.Minimize(a, b)), corners.reduce((a, b) => Vector3.Maximize(a, b)));
      });
    }
    if (mesh.name !== "details") return true;
    const at = mesh.getVerticesData(VertexBuffer.PositionKind)!;
    const corners = mesh.getIndices()!;
    // Thousands of triangles, so nothing is made along the way.
    const apart = (axis: number, low: number, high: number, i: number): boolean => {
      const [a, b, c] = [at[corners[i]! * 3 + axis]!, at[corners[i + 1]! * 3 + axis]!, at[corners[i + 2]! * 3 + axis]!];
      return Math.max(a, b, c) <= low || Math.min(a, b, c) >= high;
    };
    for (let i = 0; i < corners.length; i += 3) {
      if (!apart(0, box.minX, box.maxX, i) && !apart(2, box.minZ, box.maxZ, i) && !apart(1, box.minY, box.maxY, i)) return true;
    }
    return false;
  });
}

/** Clear bits of wall, not far in, that can be walked up to and touched, one for each height. Works for any floor, without the floor knowing. */
export function findWallSpots(scope: Scope, floor: FloorInstance, meshes: readonly AbstractMesh[], rng: Rng, heights: readonly number[]): WallSpot[] {
  const { from, to, apart, clear, stand } = CONFIG.secrets;
  const { minX, maxX, maxZ } = floor.bounds;
  const places: WallSpot[] = [];
  // Things that open or drop by themselves are not in the way for good.
  const solids = [...scope.world.solids].filter((box) => !floor.gates?.includes(box));
  for (let z = from; z <= maxZ - 1; z += apart) {
    // The first real wall on each side of the middle. Some floors have walls inside their walls.
    const walls = solids.filter((box) => box.minY <= 0 && box.maxY >= floor.height - 0.01 && box.minZ <= z - HALF && box.maxZ >= z + HALF);
    const left = Math.max(minX, ...walls.filter((box) => box.maxX <= 0).map((box) => box.maxX));
    const right = Math.min(maxX, ...walls.filter((box) => box.minX >= 0).map((box) => box.minX));
    places.push({ x: left + 0.02, y: 0, z, facing: -Math.PI / 2 }, { x: right - 0.02, y: 0, z, facing: Math.PI / 2 });
  }
  for (let x = ELEVATOR_FRONT.halfWidth + 0.6; x < maxX - 0.6; x += apart) places.push({ x, y: 0, z: 0.02, facing: Math.PI });
  for (let x = -ELEVATOR_FRONT.halfWidth - 0.6; x > minX + 0.6; x -= apart) places.push({ x, y: 0, z: 0.02, facing: Math.PI });

  const grid = new NavGrid(floor.bounds, solids, CONFIG.player.halfWidth + 0.05, floor.ground);
  const field = grid.fieldTo(0, 0.7);
  const busy = [
    ...floor.cardSpots, ...(floor.cardGroups ?? []).flat(), ...(floor.decoys ?? []).map(({ spot }) => spot),
    ...(floor.usables ?? []).map(({ spot }) => spot), ...(floor.trail?.spots ?? []),
    // Pictures swing down once they are solved, so what is right under them is taken too.
    ...(floor.trail?.spots ?? []).map((spot) => ({ ...spot, y: spot.y - 1 })),
  ];
  // Things that can move are only put in place when they are first drawn.
  for (const mesh of meshes) if (!mesh.isWorldMatrixFrozen) mesh.computeWorldMatrix(true);
  const good: WallSpot[] = [];
  // Farther in only once the places near the elevator run out.
  const mixed = shuffled(rng, places);
  const tried = [...mixed.filter(({ z }) => z <= to), ...mixed.filter(({ z }) => z > to)];
  for (const y of heights) {
    for (const place of tried) {
      const spot = { ...place, y };
      if (floor.slides?.(spot.z)) continue;
      const at = { x: spot.x - Math.sin(spot.facing) * stand, y: CONFIG.player.eyeHeight, z: spot.z - Math.cos(spot.facing) * stand };
      const cell = grid.cell(at.x, at.z);
      if (!grid.free[cell] || (field[cell] ?? -1) < 0) continue;
      if ([...busy, ...good].some((one) => Math.hypot(one.x - spot.x, one.y - spot.y, one.z - spot.z) < clear)) continue;
      const front = { ...spot, x: spot.x - Math.sin(spot.facing) * 0.05, z: spot.z - Math.cos(spot.facing) * 0.05 };
      if (sightBlocked(at, front, scope.world) || drawnIn(around(spot), meshes)) continue;
      good.push(spot);
      break;
    }
  }
  return good;
}

export interface SecretParts {
  readonly scope: Scope;
  readonly tools: { readonly flashlight: boolean; readonly screwdriver: boolean };
  /** How many of each kind this run has found, so the story is always told in order. */
  readonly found: Finds;
  readonly rng: Rng;
  readonly sound: GameSound;
  say(text: string): void;
  /** A wrong answer. */
  mistake(): void;
  onFound(kind: Hiding): void;
}

/** What is on the walls for the curious: a page in lemon juice, a loose panel, a safe, the cat, or a puzzle only half done. */
export class Secrets {
  readonly all: readonly { readonly kind: Hiding; readonly usables: readonly Usable[]; readonly spot: WallSpot }[];
  /** The question on this floor's safe. */
  teaser: Teaser | null = null;
  /** What the last guest left half done here. */
  half: Half | null = null;
  private readonly tried = new Set<Usable>();
  private readonly done = new Set<Hiding>();

  constructor(parts: SecretParts, kinds: readonly Hiding[], spots: readonly WallSpot[]) {
    this.all = kinds.slice(0, spots.length).map((kind, i) => {
      const spot = spots[i]!;
      const touch = { x: spot.x - Math.sin(spot.facing) * 0.05, y: spot.y, z: spot.z - Math.cos(spot.facing) * 0.05 };
      return { kind, spot, usables: kind === "safe" ? this.vault(parts, spot, touch) : kind === "cat" ? [this.cat(parts, spot)] : kind === "half" ? this.unfinished(parts, spot, touch) : [kind === "ink" ? this.page(parts, spot, touch) : this.panel(parts, spot, touch)] };
    });
  }

  get usables(): readonly Usable[] {
    return this.all.filter(({ kind }) => !this.done.has(kind)).flatMap(({ usables }) => usables).filter((usable) => !this.tried.has(usable));
  }

  /** Everything on the walls here that asks something, until it has been answered. */
  get questions(): readonly { spot: Vec3; title: string; question: string }[] {
    return this.all.filter(({ kind }) => !this.done.has(kind)).flatMap(({ kind, spot }) =>
      kind === "safe" && this.teaser ? [{ spot, title: "A safe. It allows one guess.", question: this.teaser.question }]
        : kind === "half" && this.half ? [{ spot, title: "The last guest never finished this.", question: this.half.question }] : []);
  }

  /** A paper with a puzzle on it, and four pieces under it. */
  private unfinished(parts: SecretParts, at: WallSpot, touch: Vec3): Usable[] {
    const { scope, sound } = parts;
    const half = (this.half = makeHalf(parts.rng, parts.found.half));
    const [c, s] = [Math.cos(at.facing), Math.sin(at.facing)];
    const beside = (along: number, up: number, out = 0): Vec3 => ({ x: touch.x + c * along - s * out, y: at.y + up, z: touch.z - s * along - c * out });
    const paper = new TextPanel(scope, "half-done", { width: 0.58, height: 0.38, size: half.text.includes("\n") ? 0.26 : 0.34, background: "#fbf6e6", frame: "#d8cba6", at: beside(0, 0.09), facing: at.facing });
    paper.set(half.text || " ", "#3a2a1c");
    const marks: Mark[] = half.row.length ? [...half.row.map((picture) => ({ picture })), { text: "?" }] : [];
    const row = marks.length ? new PictureSheet(scope, marks, "", null) : null;
    const drawn = marks.map((_, i) => row!.flat(i, beside((i - 2.5) * 0.09, 0.09, 0.01), at.facing, 0.085));
    const pieces = new PictureSheet(scope, half.choices.map(({ mark }) => mark), "#4d7fa8");
    const usables: Usable[] = half.choices.map(({ name }, i) => {
      const spot = beside((i - 1.5) * 0.145, -0.2);
      const piece = pieces.flat(i, spot, at.facing, 0.13);
      piece.name = "half-piece";
      return {
        spot, label: `Finish it with ${name}`,
        use: () => {
          if (this.done.has("half") || this.tried.has(usables[i]!)) return;
          if (i !== half.right) {
            this.tried.add(usables[i]!);
            piece.setEnabled(false);
            sound.thud();
            parts.mistake();
            return parts.say("It doesn't fit. The last guest tried that one, too.");
          }
          this.done.add("half");
          for (const mesh of drawn) mesh.setEnabled(false);
          paper.set("THANK\nYOU", "#a8742a");
          parts.say(THANKS[parts.found.half]!);
          parts.onFound("half");
        },
      };
    });
    return usables;
  }

  private vault(parts: SecretParts, at: WallSpot, touch: Vec3): Usable[] {
    const { scope, sound } = parts;
    const teaser = (this.teaser = makeTeaser(parts.rng));
    const [c, s] = [Math.cos(at.facing), Math.sin(at.facing)];
    const beside = (along: number, up: number, out = 0): Vec3 => ({ x: touch.x + c * along - s * out, y: at.y + up, z: touch.z - s * along - c * out });
    const [wx, wz] = [Math.abs(c) * 0.3 + Math.abs(s) * 0.03, Math.abs(s) * 0.3 + Math.abs(c) * 0.03];
    scope.box("safe", { minX: at.x - wx, maxX: at.x + wx, minY: at.y - 0.28, maxY: at.y + 0.28, minZ: at.z - wz, maxZ: at.z + wz }, "#4d575e", { solid: false });
    const screen = new TextPanel(scope, "safe-screen", { width: 0.52, height: 0.26, size: 0.17, background: "#17120e", at: beside(0, 0.1), facing: at.facing });
    screen.set(teaser.question, LIT);
    const keys = new PictureSheet(scope, teaser.choices.map((choice) => ({ text: String(choice) })), "#c99a3f");
    return teaser.choices.map((choice, i) => {
      const spot = beside((i - 1.5) * 0.135, -0.16);
      keys.flat(i, spot, at.facing, 0.12).name = "safe-key";
      return {
        spot, label: `Answer ${choice}`,
        use: () => {
          this.done.add("safe");
          if (choice === teaser.answer) {
            screen.set("OPEN", "#8fe08a");
            parts.say("The safe opens. It was only keeping time.");
            return parts.onFound("safe");
          }
          screen.set("NO", "#ff5a3c");
          sound.thud();
          parts.say("The safe sulks. It was hoping for someone else.");
        },
      };
    });
  }

  private cat(parts: SecretParts, at: WallSpot): Usable {
    sitCat(parts.scope, at.x - Math.sin(at.facing) * 0.24, 0, at.z - Math.cos(at.facing) * 0.24, at.facing);
    parts.scope.finishDetails();
    return {
      spot: { x: at.x - Math.sin(at.facing) * 0.24, y: 0.3, z: at.z - Math.cos(at.facing) * 0.24 }, label: "Pet the cat",
      use: () => {
        parts.say(CAT[parts.found.cat]!);
        this.done.add("cat");
        parts.onFound("cat");
      },
    };
  }

  private page(parts: SecretParts, at: WallSpot, spot: Vec3): Usable {
    const paper = new TextPanel(parts.scope, "blank-page", { width: 0.42, height: 0.54, size: 0.085, background: "#fbf6e6", frame: "#d8cba6", at, facing: at.facing });
    paper.set(" ", "#3a2a1c");
    return {
      spot, label: "Look at the blank page",
      use: () => {
        if (!parts.tools.flashlight) return parts.say("It's blank. It smells a little of lemon.");
        const line = INK[parts.found.ink]!;
        paper.set(line, "#a8742a");
        parts.say(line);
        this.done.add("ink");
        parts.onFound("ink");
      },
    };
  }

  private panel(parts: SecretParts, at: WallSpot, spot: Vec3): Usable {
    const { scope } = parts;
    const flat = (name: string, half: number, thick: number, color: string, dx = 0, dy = 0) => {
      const [c, s] = [Math.cos(at.facing), Math.sin(at.facing)];
      const middle = { x: at.x + c * dx, y: at.y + dy, z: at.z - s * dx };
      const [wx, wz] = [Math.abs(c) * half + Math.abs(s) * thick, Math.abs(s) * half + Math.abs(c) * thick];
      return scope.box(name, { minX: middle.x - wx, maxX: middle.x + wx, minY: middle.y - half, maxY: middle.y + half, minZ: middle.z - wz, maxZ: middle.z + wz }, color, { solid: false, moves: true });
    };
    const { picture, line } = STASH[parts.found.panel]!;
    const inside = new PictureSheet(scope, [{ picture }], "#3a2a1c", "#d9b98a").flat(0, { x: spot.x, y: spot.y, z: spot.z }, at.facing, 0.4);
    inside.setEnabled(false);
    const cover = [flat("panel", 0.25, 0.025, "#8d9694"), ...[[-1, -1], [1, -1], [1, 1]].map(([x, y]) => flat("screw", 0.025, 0.035, "#3a4248", x! * 0.19, y! * 0.19))];
    return {
      spot, label: "Try the loose panel",
      use: () => {
        if (!parts.tools.screwdriver) return parts.say("One screw is missing. The other three are staying.");
        for (const mesh of cover) mesh.setEnabled(false);
        inside.setEnabled(true);
        parts.say(line);
        this.done.add("panel");
        parts.onFound("panel");
      },
    };
  }
}
