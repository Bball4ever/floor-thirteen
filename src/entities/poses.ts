import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Scope } from "../core/scope";

type Point = readonly [x: number, y: number, z: number];

/** Where the joints are, in meters, facing +z. Pairs are left, then right. */
export interface Pose {
  name: string;
  /** The middle of the shoulders. */
  chest: Point;
  head: Point;
  /** Radians. Tilt is ear to shoulder, turn is a look to the side, nod is chin down. */
  tilt?: number;
  turn?: number;
  nod?: number;
  elbows: readonly [Point, Point];
  hands: readonly [Point, Point];
}

/**
 * How they stand. Everything stays inside the footprint and height a plain one has, because
 * the game only checks that space when it decides whether you can see one.
 */
export const POSES: readonly Pose[] = [
  // Used when one is close behind you.
  { name: "reaching", chest: [0, 1.38, -0.1], head: [0, 1.63, -0.02], nod: 0.25, elbows: [[-0.24, 1.2, 0], [0.24, 1.24, 0]], hands: [[-0.1, 1.42, 0.27], [0.1, 1.5, 0.27]] },
  { name: "broken neck", chest: [0, 1.42, 0], head: [0.1, 1.64, 0], tilt: -0.75, elbows: [[-0.24, 1.14, 0], [0.24, 1.14, 0]], hands: [[-0.23, 0.86, 0.04], [0.23, 0.86, 0.04]] },
  { name: "not looking", chest: [0, 1.42, -0.04], head: [0, 1.65, 0], nod: 0.3, elbows: [[-0.24, 1.24, 0.12], [0.24, 1.24, 0.12]], hands: [[-0.06, 1.66, 0.17], [0.06, 1.66, 0.17]] },
  { name: "hunched", chest: [0, 1.24, 0.08], head: [0, 1.42, 0.17], nod: -0.2, tilt: 0.2, elbows: [[-0.25, 0.95, 0.1], [0.25, 0.95, 0.1]], hands: [[-0.2, 0.62, 0.18], [0.2, 0.55, 0.18]] },
  { name: "wrong way round", chest: [0, 1.42, 0], head: [0, 1.68, 0], turn: Math.PI, elbows: [[-0.24, 1.14, 0], [0.24, 1.14, 0]], hands: [[-0.23, 0.86, 0.04], [0.23, 0.86, 0.04]] },
  { name: "hush", chest: [0, 1.42, -0.04], head: [0, 1.67, -0.02], tilt: 0.25, elbows: [[-0.24, 1.15, -0.02], [0.23, 1.24, 0.12]], hands: [[-0.12, 0.98, -0.2], [0.02, 1.58, 0.17]] },
  { name: "waving", chest: [0, 1.4, 0], head: [0.03, 1.64, 0], tilt: -0.35, elbows: [[-0.27, 1.45, 0.05], [0.24, 1.12, 0]], hands: [[-0.25, 1.75, 0.08], [0.22, 0.85, 0.04]] },
];

/** One gray figure made of boxes, standing like this. Hidden: mannequins are cheap copies of it. */
export function buildPose(scope: Scope, pose: Pose): Mesh {
  const box = (width: number, height: number, depth: number, at: Point): Mesh => {
    const mesh = CreateBox("part", { width, height, depth }, scope.scene);
    mesh.position.set(...at);
    return mesh;
  };
  const limb = (from: Point, to: Point, width: number, depth = width): Mesh => {
    const [a, b] = [new Vector3(...from), new Vector3(...to)];
    const along = b.subtract(a);
    const middle = a.add(b).scaleInPlace(0.5);
    const mesh = box(width, along.length(), depth, [middle.x, middle.y, middle.z]);
    mesh.rotationQuaternion = Quaternion.FromUnitVectorsToRef(Vector3.Up(), along.normalize(), new Quaternion());
    return mesh;
  };
  const [x, y, z] = pose.chest;
  const parts = [box(0.5, 0.05, 0.5, [0, 0.025, 0]), limb([0, 0.86, 0], [x, y + 0.06, z], 0.34, 0.2), limb([x, y, z], pose.head, 0.09)];
  for (const [i, side] of [-1, 1].entries()) {
    parts.push(limb([side * 0.1, 0.04, 0], [side * 0.09, 0.9, 0], 0.13, 0.15));
    parts.push(limb([x + side * 0.21, y + 0.02, z], pose.elbows[i]!, 0.08), limb(pose.elbows[i]!, pose.hands[i]!, 0.07));
  }
  const head = box(0.2, 0.27, 0.22, pose.head);
  const nose = box(0.05, 0.07, 0.05, [0, -0.01, 0.13]);
  nose.parent = head;
  head.rotation.set(pose.nod ?? 0, pose.turn ?? 0, pose.tilt ?? 0);
  // Merging uses where each part really is, so the nose has to know the head has turned.
  head.computeWorldMatrix(true);
  nose.computeWorldMatrix(true);
  const model = Mesh.MergeMeshes([...parts, head, nose], true)!;
  model.name = "mannequin-model";
  model.material = scope.material("#d2d2d2");
  model.isVisible = false;
  scope.onDispose(() => model.dispose());
  return model;
}
