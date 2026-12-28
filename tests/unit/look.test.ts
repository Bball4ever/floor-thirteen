import { describe, expect, it } from "vitest";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { SILENT } from "../../src/audio/sound";
import { CONFIG } from "../../src/config";
import { FLOORS } from "../../src/floors";
import { hangPosters } from "../../src/floors/kit";
import { LOST_LINES, RIDE_LINES } from "../../src/game/game";
import { overlaps } from "../../src/core/physics";
import { Scope } from "../../src/core/scope";
import { makeGame } from "./harness";
import { readFileSync, readdirSync } from "node:fs";

const words = (text: string): number => text.split(/\s+/).filter(Boolean).length;
const office = FLOORS.find((floor) => floor.id === "nobody-here")!;

describe("what the building says", () => {
  const posters = readdirSync("src/floors")
    .flatMap((file) => [...readFileSync(`src/floors/${file}`, "utf8").matchAll(/wall: "\w+", along: [-\d.]+, text: "(.*?)"/g)])
    .map((found) => found[1]!.replace(/\\n/g, " "))
    // And what it says when a hiding place is empty.
    .concat(FLOORS.flatMap((floor) => makeGame([floor]).game.instance.hunt?.jokes ?? []));

  it("stays under 15 words and never repeats a poster", () => {
    expect(posters.length).toBeGreaterThan(15);
    for (const line of [...posters, ...RIDE_LINES, ...LOST_LINES]) expect(words(line), line).toBeLessThan(15);
    expect(new Set(posters).size).toBe(posters.length);
  });

  it("writes short notes, whether they matter or not", () => {
    for (const floor of FLOORS) {
      for (let i = 0; i < 5; i++) {
        const { hunt } = makeGame([floor], { seed: `notes-${i}` }).game.instance;
        for (const note of hunt?.spares ?? []) for (const line of note.split("\n")) expect(words(line), line).toBeLessThan(15);
      }
    }
  });

  it("changes each time the doors close without you", () => {
    const h = makeGame([office]);
    const lines = new Set<string>();
    for (let i = 0; i < LOST_LINES.length; i++) {
      lines.add(h.game.lostLine);
      h.game.losses++;
    }
    expect(lines.size).toBe(LOST_LINES.length);
  });
});

describe("the look", () => {
  it("hangs posters where they can be read, flat on a wall", () => {
    const h = makeGame([office]);
    const scope = new Scope(h.scene, h.world);
    const bounds = { minX: -6, maxX: 6, maxZ: 20 };
    const before = h.world.solids.size;
    hangPosters(scope, bounds, "#ffffff", [
      { wall: "door", along: 3, text: "a" }, { wall: "left", along: 9, text: "b" }, { wall: "right", along: 9, text: "c" },
    ]);
    const at = h.scene.meshes.slice(-3).map((mesh) => mesh.position);
    expect(at[0]!.x).toBe(3);
    expect(at[0]!.z).toBeGreaterThan(0);
    expect(at[1]!.x).toBeGreaterThan(-6);
    expect(at[2]!.x).toBeLessThan(6);
    // Nothing to bump into.
    expect(h.world.solids.size).toBe(before);
  });

  it("draws furniture right side out, and never hangs a shadow over a hole", () => {
    const h = makeGame([office]);
    const scope = new Scope(h.scene, h.world);
    scope.detail({ minX: 0, maxX: 1, minY: 0, maxY: 1, minZ: 0, maxZ: 1 }, "#ffffff");
    scope.round({ x: 3, z: 3, minY: 0, maxY: 1, low: 0.3, high: 0.2 }, "#ffffff");
    scope.finishDetails();
    const drawn = h.scene.meshes.at(-1) as Mesh;
    // One of the engine's own boxes shows which way round is out.
    const own = scope.box("own", { minX: 0, maxX: 1, minY: 0, maxY: 1, minZ: 0, maxZ: 1 }, "#ffffff", { solid: false });
    const facing = (mesh: Mesh): number[] => {
      const [at, normals, order] = [mesh.getVerticesData("position")!, mesh.getVerticesData("normal")!, mesh.getIndices()!];
      const sides: number[] = [];
      for (let i = 0; i < order.length; i += 3) {
        const [p, q, r] = [0, 1, 2].map((k) => Vector3.FromArray(at, order[i + k]! * 3));
        const across = Vector3.Cross(q!.subtract(p!), r!.subtract(p!));
        sides.push(Math.sign(Vector3.Dot(across, Vector3.FromArray(normals, order[i]! * 3))));
      }
      return sides;
    };
    const out = facing(own)[0]!;
    expect(facing(drawn).length).toBeGreaterThan(12);
    expect(new Set(facing(drawn))).toEqual(new Set([out]));

    const shadows = (): number => h.scene.meshes.filter((mesh) => mesh.name === "shadows").length;
    const before = shadows();
    scope.solid({ minX: 0, maxX: 1, minY: 0, maxY: 1, minZ: 0, maxZ: 1 });
    scope.finishShadows(3, () => false);
    expect(shadows()).toBe(before);
    scope.solid({ minX: 0, maxX: 1, minY: 0, maxY: 1, minZ: 0, maxZ: 1 });
    scope.finishShadows(3, () => true);
    expect(shadows()).toBe(before + 1);
  });

  it("dims the ceiling lamps with the lights", () => {
    const h = makeGame([office]);
    h.open();
    const lamp = h.scene.getMeshByName("lamp")!.material as StandardMaterial;
    h.game.shine(1);
    const full = lamp.emissiveColor.r;
    h.game.shine(0.25);
    expect(full).toBeGreaterThan(0.9);
    expect(lamp.emissiveColor.r).toBeCloseTo(full / 4, 5);
  });
});

describe.each(FLOORS.map((floor) => [floor.name, floor] as const))("%s", (_name, floor) => {
  it("has no lamp or poster cutting into anything solid", () => {
    const h = makeGame([floor]);
    const things = [...h.world.solids, ...h.world.movers];
    const clash = (x: number, y: number, z: number, wide: number, tall: number, deep: number): boolean =>
      things.some((box) => overlaps({ minX: x - wide, maxX: x + wide, minY: y - tall, maxY: y, minZ: z - deep, maxZ: z + deep }, box));
    const { lamps, poster } = CONFIG.look;
    const lamp = h.scene.getMeshByName("lamp") as Mesh | null;
    for (const at of lamp?.thinInstanceGetWorldMatrices() ?? []) {
      const { x, y, z } = at.getTranslation();
      expect(clash(x, y - 0.02, z, lamps.width / 2, 0.02, lamps.depth / 2), `lamp ${x},${z}`).toBe(false);
    }
    for (const mesh of h.scene.meshes.filter((one) => one.name.startsWith("poster-") && one.position.y === poster.eyeLine)) {
      const { x, y, z } = mesh.position;
      const side = Math.abs(Math.sin(mesh.rotation.y)) > 0.5;
      expect(clash(x, y + poster.height / 2, z, side ? 0.01 : poster.width / 2, poster.height, side ? poster.width / 2 : 0.01), `poster ${x},${z}`).toBe(false);
    }
  });
});

describe("the sounds of moving around", () => {
  const listen = () => {
    const heard: string[] = [];
    let ambience = [0, 0];
    const sound = { ...SILENT, step: (fast: boolean) => heard.push(fast ? "run" : "walk"), land: () => heard.push("land"), ambience: (music: number, hum: number) => (ambience = [music, hum]) };
    const h = makeGame([office], { sound });
    return { h, heard, ambience: () => ambience };
  };

  it("has one footstep for every stride, and none standing still", () => {
    const { h, heard } = listen();
    h.open();
    h.run(1);
    heard.length = 0;
    h.run(1);
    expect(heard).toEqual([]);
    h.player.place(0, 0, 0.5, Math.PI / 2);
    h.run(0.2);
    heard.length = 0;
    const from = h.player.pos.x;
    h.run(1.5, { forward: 1 });
    const strides = (h.player.pos.x - from) / CONFIG.audio.stride;
    expect(Math.abs(heard.length - strides)).toBeLessThanOrEqual(1);
    expect(new Set(heard)).toEqual(new Set(["walk"]));
  });

  it("lands once after a jump, with no steps in the air", () => {
    const { h, heard } = listen();
    h.open();
    h.run(0.5);
    heard.length = 0;
    h.run(1 / 60, { jump: true });
    h.run(2);
    expect(heard).toEqual(["land"]);
  });

  it("makes no landing sound when a run starts or a hit sends you back", () => {
    const { h, heard } = listen();
    h.open();
    h.player.place(0, 0, 9, 0);
    h.run(CONFIG.floor.safeStart + 0.5);
    h.game.hit();
    h.run(0.5);
    expect(h.pops).toEqual(["-10"]);
    expect(heard).not.toContain("land");
  });

  it("plays music in the elevator, louder on the way up, and hums out on the floor", () => {
    const { h, ambience } = listen();
    h.run(0.5);
    expect(ambience()).toEqual([CONFIG.audio.music, 0]);
    h.open();
    expect(ambience()).toEqual([CONFIG.audio.musicWaiting, 0]);
    h.player.place(0, 0, 1, 0);
    h.run(0.1);
    expect(ambience()).toEqual([0, CONFIG.audio.hum]);
  });
});
