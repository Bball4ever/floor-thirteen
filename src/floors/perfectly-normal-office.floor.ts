import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import { CONFIG } from "../config";
import type { Box } from "../core/physics";
import { pick } from "../core/rng";
import { TextPanel } from "../core/text-panel";
import { canSee } from "../core/view";
import { buildShell } from "./kit";
import type { FloorDef } from "./types";

const DESKS = [
  [-5.5, 6], [0, 6], [5.5, 6],
  [-5.5, 11.5], [0, 11.5], [5.5, 11.5],
  [-5.5, 17], [0, 17], [5.5, 17],
] as const;

const SIGNS = [
  "NOTHING HAS HAPPENED HERE\nin 0 days",
  "Please do not look behind you.\nThere is no reason to.",
  "This floor is safe.\nThank you for asking.",
  "Reminder: the noise is normal.",
] as const;

const office: FloorDef = {
  id: "perfectly-normal-office",
  number: 4,
  name: "Perfectly Normal Office",
  riddle: "You won't see it coming.",
  accent: "#d9a441",
  allows: [],
  build(ctx) {
    const { scope, player, rng, sound } = ctx;
    const { flicker, shadow } = CONFIG.office;
    const bounds = { minX: -9, maxX: 9, maxZ: 22 };
    buildShell(scope, bounds, 3, { floor: "#8f8a78", wall: "#cfc7ae", ceiling: "#e6e0cf", accent: "#d9a441", ground: "carpet" });

    const chairs: { mesh: Mesh; box: Box }[] = [];
    const cardSpots = DESKS.map(([x, z], i) => {
      const box = (name: string, minX: number, maxX: number, minY: number, maxY: number, minZ: number, maxZ: number, color: string, solid = true) =>
        scope.box(name, { minX: x + minX, maxX: x + maxX, minY, maxY, minZ: z + minZ, maxZ: z + maxZ }, color, { solid });
      box("divider", -1.7, 1.7, 0, 1.45, 0.9, 1, "#8fa39a");
      box("divider", i % 2 ? -1.7 : 1.6, i % 2 ? -1.6 : 1.7, 0, 1.45, -0.9, 0.9, "#8fa39a");
      box("desk", -1, 1, 0, 0.75, 0.1, 0.8, "#7a5638");
      box("monitor", -0.75, -0.15, 0.8, 1.2, 0.5, 0.58, "#2c2c2c", false);
      box("mug", 0.72, 0.82, 0.75, 0.87, 0.3, 0.4, "#d9a441", false);

      const seat: Box = { minX: x - 0.24, maxX: x + 0.24, minY: 0, maxY: 0.9, minZ: z - 0.74, maxZ: z - 0.26 };
      // A mover, because a solid would hide the chair from its own check for being watched.
      scope.world.movers.add(seat);
      scope.onDispose(() => scope.world.movers.delete(seat));
      const mesh = scope.box("chair", { ...seat, minY: 0.4, maxY: 0.5 }, "#3f4a52", { solid: false, moves: true });
      for (const [name, w, minY, maxY, dz] of [["leg", 0.05, -0.45, -0.05, 0], ["back", 0.22, 0.05, 0.5, -0.21]] as const) {
        const part = scope.box(name, { minX: -w, maxX: w, minY, maxY, minZ: dz - 0.03, maxZ: dz + 0.03 }, "#3f4a52", { solid: false, moves: true });
        part.parent = mesh;
      }
      chairs.push({ mesh, box: seat });
      return { x: x + 0.35, y: 1.05, z: z + 0.45 };
    });

    const first = Math.floor(rng() * SIGNS.length);
    [
      { at: { x: -4.5, y: 1.9, z: 21.98 }, facing: 0 },
      { at: { x: 4.5, y: 1.9, z: 21.98 }, facing: 0 },
      { at: { x: -8.98, y: 1.9, z: 9 }, facing: -Math.PI / 2 },
      { at: { x: 8.98, y: 1.9, z: 14 }, facing: Math.PI / 2 },
    ].forEach((place, i) => {
      const sign = new TextPanel(scope, `sign-${i}`, { width: 2.2, height: 0.9, size: 0.15, background: "#f2ead2", ...place });
      sign.set(SIGNS[(first + i) % SIGNS.length]!, "#4a3b2a");
    });

    let next: number = CONFIG.office.firstNoise;
    let time = 0;
    /** What's going on right now, and for how long. */
    let act: { kind: "flicker" | "shadow"; left: number; pan: number } | null = null;
    const events = [
      () => sound.phone(),
      () => sound.knock(),
      () => sound.creak(),
      () => sound.warning(),
      () => void (act = { kind: "flicker", left: CONFIG.office.flicker.seconds, pan: 0 }),
      () => void (act = { kind: "shadow", left: CONFIG.office.shadow.seconds, pan: rng() < 0.5 ? -1 : 1 }),
      () => {
        // A chair turns to face the player, but only while nobody is looking at it.
        const hidden = chairs.filter(({ box, mesh }) => {
          const far = Math.hypot(mesh.position.x - player.pos.x, mesh.position.z - player.pos.z) > CONFIG.office.chairDistance;
          return far && !canSee(player, box, ctx.aspect(), scope.world);
        });
        if (!hidden.length) return sound.creak();
        const { mesh } = pick(rng, hidden);
        mesh.rotation.y = Math.atan2(player.pos.x - mesh.position.x, player.pos.z - mesh.position.z);
        sound.creak();
      },
    ];

    const instance = {
      bounds,
      height: 3,
      cardSpots,
      chairs,
      update(dt: number) {
        time += dt;
        if (time >= next) {
          const [least, most] = CONFIG.office.noiseGap;
          next = time + least! + rng() * (most! - least!);
          pick(rng, events)();
        }
        ctx.setLight(1);
        if (!act) return;
        act.left -= dt;
        // Two slow dips a second at most. Nothing on this floor ever does anything worse.
        if (act.kind === "flicker") ctx.setLight(1 - flicker.depth * (1 - Math.cos(act.left * Math.PI * 2 * flicker.perSecond)));
        else ctx.warn(Math.sin(Math.min(1, act.left / shadow.seconds) * Math.PI) * shadow.strength, act.pan);
        if (act.left <= 0) act = null;
      },
    };
    return instance;
  },
};

export default office;
