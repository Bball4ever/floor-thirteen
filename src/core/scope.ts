import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import type { Scene } from "@babylonjs/core/scene";
import "@babylonjs/core/Meshes/thinInstanceMesh";
import { CONFIG } from "../config";
import { drawPaint, fitPaint, type Paint } from "./paint";
import { overlaps, type Box, type Vec3, type World } from "./physics";

/** Something round, standing up. */
export interface Round {
  x: number;
  z: number;
  minY: number;
  maxY: number;
  low: number;
  high: number;
}

/** Owns everything built for one place. Disposing the scope removes all of it. */
export class Scope {
  private readonly cleanups: (() => void)[] = [];
  private readonly materials = new Map<string, StandardMaterial>();
  /** Glowing things that shine as brightly as the room is lit. */
  private readonly lit: { material: StandardMaterial; color: Color3 }[] = [];
  /** Ceiling lamps waiting for the rest of the room, so they can keep out of its way. */
  private hanging: { mesh: Mesh; color: string; places: readonly Vec3[]; reach: Vec3 } | null = null;

  /** Small still parts, waiting to be drawn together, by how much they glow. The colors are painted on the corners, so everything else fits in one drawing. */
  private details = new Map<number, { positions: number[]; normals: number[]; colors: number[]; indices: number[] }>();

  /** Solid things that never move. */
  private readonly standing: Box[] = [];

  constructor(readonly scene: Scene, readonly world: World) {}

  /** Run something when this place is torn down. */
  onDispose(cleanup: () => void): void {
    this.cleanups.push(cleanup);
  }

  material(color: string, glow = 0, paint?: Paint): StandardMaterial {
    const key = [color, glow, ...(paint ? Object.values(paint) : [])].join("/");
    let material = this.materials.get(key);
    if (!material) {
      material = new StandardMaterial(key, this.scene);
      material.diffuseColor = Color3.FromHexString(color);
      material.specularColor = Color3.Black();
      material.emissiveColor = Color3.FromHexString(color).scale(glow);
      const pattern = paint && drawPaint(this.scene, color, paint);
      if (pattern) {
        material.diffuseTexture = pattern;
        material.diffuseColor = Color3.White();
      }
      this.materials.set(key, material);
      const made = material;
      this.onDispose(() => made.dispose(true, true));
    }
    return material;
  }

  /** A box you can see. It is also solid unless `solid` is false. Set `moves` if it will be moved later. */
  box(name: string, box: Box, color: string, options: { solid?: boolean; glow?: number; moves?: boolean; paint?: Paint } = {}): Mesh {
    const mesh = CreateBox(
      name,
      { width: box.maxX - box.minX, height: box.maxY - box.minY, depth: box.maxZ - box.minZ },
      this.scene,
    );
    mesh.position.set((box.minX + box.maxX) / 2, (box.minY + box.maxY) / 2, (box.minZ + box.maxZ) / 2);
    mesh.material = this.material(color, options.glow, options.paint);
    if (options.paint) fitPaint(mesh, options.paint);
    mesh.isPickable = false;
    if (!options.moves) mesh.freezeWorldMatrix();
    this.onDispose(() => mesh.dispose());
    if (options.solid !== false) this.solid(box, !options.moves);
    return mesh;
  }

  /** Take ownership of a mesh built some other way. */
  own(mesh: Mesh, color: string, glow = 0): Mesh {
    mesh.material = this.material(color, glow);
    mesh.isPickable = false;
    this.onDispose(() => mesh.dispose());
    return mesh;
  }

  /** Many copies of one shape, drawn in one go. `flip` turns a copy upside down. */
  copies(mesh: Mesh, color: string, places: readonly { x: number; y: number; z: number; flip?: boolean }[], glow = 0): Mesh {
    this.own(mesh, color, glow);
    if (!places.length) {
      mesh.setEnabled(false);
      return mesh;
    }
    const matrices = new Float32Array(places.length * 16);
    places.forEach(({ x, y, z, flip }, i) => {
      // Half a turn around x keeps the shape the right way out.
      const s = flip ? -1 : 1;
      matrices.set([1, 0, 0, 0, 0, s, 0, 0, 0, 0, s, 0, x, y, z, 1], i * 16);
    });
    mesh.thinInstanceSetBuffer("matrix", matrices, 16, true);
    mesh.freezeWorldMatrix();
    return mesh;
  }

  /** A flat piece of a detail, with its corners in order around the edge, seen from outside. */
  private facet(color: string, glow: number, corners: readonly (readonly [number, number, number])[], normal: readonly [number, number, number]): void {
    let part = this.details.get(glow);
    if (!part) this.details.set(glow, (part = { positions: [], normals: [], colors: [], indices: [] }));
    const { r, g, b } = Color3.FromHexString(color);
    const first = part.positions.length / 3;
    for (const corner of corners) {
      part.positions.push(...corner);
      part.normals.push(...normal);
      part.colors.push(r, g, b, 1);
    }
    for (let i = 2; i < corners.length; i++) part.indices.push(first, first + i, first + i - 1);
  }

  /** A still box that nobody bumps into, drawn together with all the others. `faces` leaves out the sides nobody can see: n is +z, e is +x, u is up. */
  detail({ minX: a, maxX: b, minY: c, maxY: d, minZ: e, maxZ: f }: Box, color: string, glow = 0, faces = "neswud"): void {
    if (faces.includes("s")) this.facet(color, glow, [[a, c, e], [a, d, e], [b, d, e], [b, c, e]], [0, 0, -1]);
    if (faces.includes("n")) this.facet(color, glow, [[b, c, f], [b, d, f], [a, d, f], [a, c, f]], [0, 0, 1]);
    if (faces.includes("w")) this.facet(color, glow, [[a, c, f], [a, d, f], [a, d, e], [a, c, e]], [-1, 0, 0]);
    if (faces.includes("e")) this.facet(color, glow, [[b, c, e], [b, d, e], [b, d, f], [b, c, f]], [1, 0, 0]);
    if (faces.includes("u")) this.facet(color, glow, [[a, d, e], [a, d, f], [b, d, f], [b, d, e]], [0, 1, 0]);
    if (faces.includes("d")) this.facet(color, glow, [[a, c, f], [a, c, e], [b, c, e], [b, c, f]], [0, -1, 0]);
  }

  /** A still round post or cone: `low` and `high` are how wide it is at `minY` and `maxY`. */
  round({ x, z, minY, maxY, low, high }: Round, color: string, glow = 0, sides = 10): void {
    const ring = (y: number, radius: number): [number, number, number][] =>
      Array.from({ length: sides }, (_, i) => [x + Math.sin((i / sides) * Math.PI * 2) * radius, y, z + Math.cos((i / sides) * Math.PI * 2) * radius]);
    const [bottom, top] = [ring(minY, low), ring(maxY, high)];
    const slope = (low - high) / (maxY - minY);
    const size = Math.hypot(1, slope);
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides;
      const angle = ((i + 0.5) / sides) * Math.PI * 2;
      this.facet(color, glow, [bottom[j]!, top[j]!, top[i]!, bottom[i]!], [Math.sin(angle) / size, slope / size, Math.cos(angle) / size]);
    }
    if (high > 0) this.facet(color, glow, top, [0, 1, 0]);
    if (low > 0) this.facet(color, glow, bottom.reverse(), [0, -1, 0]);
  }

  /** Call once everything is built. */
  finishDetails(): void {
    for (const mesh of this.drawDetails("details")) mesh.freezeWorldMatrix();
  }

  /** Everything `draw` adds as details, as one thing that can be moved. `at` is the point it turns around. */
  cluster(name: string, at: Vec3, draw: () => void): Mesh {
    const still = this.details;
    this.details = new Map();
    draw();
    const [first, ...rest] = this.drawDetails(name, at);
    this.details = still;
    for (const mesh of rest) mesh.parent = first!;
    first!.position.set(at.x, at.y, at.z);
    return first!;
  }

  /** One mesh for each amount of glow. */
  private drawDetails(name: string, from: Vec3 = { x: 0, y: 0, z: 0 }): Mesh[] {
    const middle = [from.x, from.y, from.z];
    const meshes = [...this.details].map(([glow, { positions, normals, colors, indices }]) => {
      const mesh = new Mesh(name, this.scene);
      const data = new VertexData();
      Object.assign(data, { positions: positions.map((value, i) => value - middle[i % 3]!), normals, colors, indices });
      data.applyToMesh(mesh);
      return this.own(mesh, "#ffffff", glow);
    });
    this.details.clear();
    return meshes;
  }

  /** Call once everything is built. Soft shadows where things and walls meet the floor, and where walls meet the ceiling. */
  finishShadows(ceiling: number, ground: (x: number, z: number) => boolean): void {
    const { reach, dark, lift } = CONFIG.look.shadow;
    const [positions, colors, indices] = [[] as number[], [] as number[], [] as number[]];
    const ring = ({ minX, maxX, minZ, maxZ }: Box, y: number, up: boolean): void => {
      const first = positions.length / 3;
      // Dark at the foot of it, and gone at `reach` away.
      for (const [out, alpha] of [[0, dark], [reach, 0]] as const) {
        for (const [x, z] of [[minX - out, minZ - out], [maxX + out, minZ - out], [maxX + out, maxZ + out], [minX - out, maxZ + out]] as const) {
          positions.push(x, y, z);
          colors.push(0.08, 0.05, 0.04, alpha);
        }
      }
      // Underneath, too, because some of it is open: tables and desks.
      indices.push(first, first + 1, first + 2, first, first + 2, first + 3);
      for (let i = 0; i < 4; i++) {
        const [a, b] = [first + i, first + ((i + 1) % 4)];
        indices.push(...(up ? [a, b, b + 4, a, b + 4, a + 4] : [a, b + 4, b, a, a + 4, b + 4]));
      }
    };
    for (const box of this.standing) {
      const onFloor = Math.abs(box.minY) < 0.02 && box.maxY > 0.2;
      // Never hanging over a hole.
      const near = [box.minX - reach, box.maxX + reach].flatMap((x) => [box.minZ - reach, box.maxZ + reach].map((z) => [x, z] as const));
      if (onFloor && near.every(([x, z]) => ground(x, z))) ring(box, lift, true);
      if (box.maxY >= ceiling - 0.01 && box.minY < ceiling - 0.2) ring(box, ceiling - lift, false);
    }
    this.standing.length = 0;
    if (!indices.length) return;
    const mesh = new Mesh("shadows", this.scene);
    const data = new VertexData();
    Object.assign(data, { positions, colors, indices });
    data.applyToMesh(mesh);
    mesh.hasVertexAlpha = true;
    this.own(mesh, "#ffffff", 0);
    const material = (mesh.material = new StandardMaterial("shadows", this.scene));
    material.disableLighting = true;
    material.emissiveColor = Color3.White();
    material.backFaceCulling = false;
    this.onDispose(() => material.dispose());
    mesh.freezeWorldMatrix();
  }

  /** Lamps, all one shape. `reach` is how far each needs to be clear, from its middle, on each side. */
  hangLamps(mesh: Mesh, color: string, places: readonly Vec3[], reach: Vec3): void {
    this.hanging = { mesh, color, places, reach };
  }

  /** Call once everything else is built. Any lamp that would cut into something solid is left out. */
  finishLamps(): void {
    if (!this.hanging) return;
    const { mesh, color, places, reach } = this.hanging;
    this.hanging = null;
    const around = ({ x, y, z }: Vec3): Box => ({ minX: x - reach.x, maxX: x + reach.x, minY: y - reach.y, maxY: y, minZ: z - reach.z, maxZ: z + reach.z });
    const things = [...this.world.solids, ...this.world.movers];
    this.copies(mesh, color, places.filter((place) => !things.some((thing) => overlaps(around(place), thing))), 1);
    this.dimWithRoom(color, 1);
  }

  /** Makes everything with this glowing color go up and down with the lights. */
  dimWithRoom(color: string, glow: number): void {
    this.lit.push({ material: this.material(color, glow), color: Color3.FromHexString(color).scale(glow) });
  }

  /** 1 is fully lit. */
  shine(level: number): void {
    for (const { material, color } of this.lit) color.scaleToRef(level, material.emissiveColor);
  }

  /** Something to bump into. Anything that stays put gets a soft shadow on the floor around it. */
  solid(box: Box, still = true): void {
    this.world.solids.add(box);
    if (still) this.standing.push(box);
    this.onDispose(() => this.world.solids.delete(box));
  }

  dispose(): void {
    while (this.cleanups.length) this.cleanups.pop()!();
    this.materials.clear();
    this.lit.length = 0;
    this.details.clear();
    this.standing.length = 0;
    this.hanging = null;
  }
}
