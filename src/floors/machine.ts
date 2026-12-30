import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import { CONFIG } from "../config";
import type { Box } from "../core/physics";
import { TextPanel } from "../core/text-panel";
import { makeOrder, type Order } from "../puzzles/keepsakes";
import { Things } from "../puzzles/things";
import { shape } from "./shapes";
import type { FloorContext, Usable } from "./types";

/** The middle of the machine's front, and how far apart its trays are. */
const AT = { x: -4, z: 6.3 };
const APART = 0.62;
const TABLE = { from: 2.3, z: 11.2, y: 1.07, apart: 0.68 };

/** The lock on the way off the roof. It wants the keepsakes the elevator never had a use for, and the tools from the hatches help with it. */
export class Machine {
  open: boolean;
  /** It has everything it asked for. */
  fed = false;
  readonly crankTurns: number;
  tries = 0;
  readonly order: Order;
  private readonly things: Things;
  private readonly plates: readonly TextPanel[];
  private readonly handle: Mesh;
  private readonly crank: Usable;
  private readonly extras: readonly { readonly read: boolean; readonly usable: Usable }[];
  private readonly gate: { box: Box; meshes: Mesh[] };
  /** The crank does nothing until everything else up here is solved. */
  ready = false;
  private turns = 0;
  private quiet = 0;
  private slid = 0;

  constructor(private readonly ctx: FloorContext) {
    const { scope, spare, riddleRng, sound } = ctx;
    // Whatever it wants is always here, even in a run too short for the hatches.
    const keepsakes = [...new Set([...ctx.kept, ...spare])];
    const { edge, wants } = CONFIG.roof;
    this.order = makeOrder(riddleRng, spare, wants);
    this.open = !this.order.wanted.length;
    this.crankTurns = this.order.crank?.number ?? 0;

    // Everything you brought, laid out on both sides of the way off.
    const homes = keepsakes.map((_, i) => ({ x: (i % 2 ? 1 : -1) * (TABLE.from + Math.floor(i / 2) * TABLE.apart), y: TABLE.y, z: TABLE.z }));
    for (const side of [-1, 1]) {
      const [minX, maxX] = [side * 2, side * 6.1].sort((a, b) => a - b) as [number, number];
      shape(scope, "table", { minX, maxX, minY: 0, maxY: 0.84, minZ: TABLE.z - 0.28, maxZ: TABLE.z + 0.28 }, "#8a5a3c");
    }

    const { x, z } = AT;
    scope.box("machine", { minX: x - 1.45, maxX: x + 1.45, minY: 0, maxY: 0.95, minZ: z, maxZ: z + 0.8 }, "#6f7f86");
    scope.box("machine-back", { minX: x - 1.3, maxX: x + 1.3, minY: 0.95, maxY: 1.75, minZ: z + 0.5, maxZ: z + 0.75 }, "#5b6a72", { solid: false });
    for (const dx of [-1.1, 0, 1.1]) scope.round({ x: x + dx, z: z + 0.62, minY: 1.75, maxY: 2.05 + Math.abs(dx) * 0.3, low: 0.1, high: 0.08 }, "#c99a3f");
    scope.detail({ minX: x - 1.35, maxX: x + 1.35, minY: 0.2, maxY: 0.26, minZ: z - 0.015, maxZ: z }, "#c99a3f");
    const slots = this.order.wanted.map((_, i) => ({ x: x - 0.2 + (i - (this.order.wanted.length - 1) / 2) * APART, y: 1.17, z: z + 0.25 }));
    this.things = new Things(ctx, keepsakes.map(({ picture }, i) => ({ picture, home: homes[i]! })), slots);
    this.plates = slots.map((slot, i) => {
      scope.detail({ minX: slot.x - 0.24, maxX: slot.x + 0.24, minY: 0.95, maxY: 0.98, minZ: slot.z - 0.2, maxZ: slot.z + 0.2 }, "#c99a3f");
      const plate = new TextPanel(scope, `plate-${i}`, { width: 0.3, height: 0.26, size: 0.7, background: "#17120e", at: { x: slot.x, y: 1.58, z: z + 0.49 }, facing: 0 });
      plate.set("?", "#ffc861");
      return plate;
    });
    const hub = { x: x + 1.2, y: 1.15 };
    scope.detail({ minX: hub.x - 0.05, maxX: hub.x + 0.05, minY: hub.y - 0.05, maxY: hub.y + 0.05, minZ: z - 0.02, maxZ: z + 0.5 }, "#c99a3f");
    this.handle = scope.box("crank", { minX: hub.x - 0.03, maxX: hub.x + 0.03, minY: hub.y - 0.24, maxY: hub.y + 0.24, minZ: z - 0.07, maxZ: z - 0.02 }, "#c9502f", { solid: false, moves: true });
    const self = this;
    this.crank = {
      spot: { ...hub, z: z - 0.05 },
      get label() {
        return self.turns ? `Turn the crank again (${self.turns} so far)` : "Turn the crank";
      },
      use: () => {
        this.turns++;
        this.quiet = 0;
        this.handle.rotation.z -= Math.PI / 4;
        sound.tick();
      },
    };

    // Two shortcuts, for whoever opened the hatches.
    const first = this.order.wanted[0];
    this.extras = first
      ? [
          this.extra(-0.75, "blank label", "Shine a light on the blank label", () => ctx.tools.flashlight, "It's blank. It smells a little of lemon.", `LEFT:\nTHE ${first.name.toUpperCase()}`, true),
          this.extra(0.45, "side plate", "Unscrew the side plate", () => ctx.tools.screwdriver, "Four screws. Fingers won't do it.", `CRANK:\n${this.crankTurns} TURNS`, false),
        ]
      : [];

    const half = 1.36;
    const box = { minX: -half, maxX: half, minY: 0, maxY: 2.4, minZ: edge - 0.06, maxZ: edge + 0.06 };
    const bars = Array.from({ length: 7 }, (_, i) => -half + 0.1 + (i * (2 * half - 0.2)) / 6);
    const meshes = [
      ...bars.map((bar) => scope.box("gate", { minX: bar - 0.035, maxX: bar + 0.035, minY: 0.05, maxY: 2.3, minZ: edge - 0.035, maxZ: edge + 0.035 }, "#3a4248", { solid: false, moves: true })),
      ...[0.5, 1.3, 2.1].map((y) => scope.box("gate", { minX: -half, maxX: half, minY: y, maxY: y + 0.07, minZ: edge - 0.05, maxZ: edge + 0.05 }, "#4d575e", { solid: false, moves: true })),
    ];
    this.gate = { box, meshes };
    if (this.open) for (const mesh of meshes) mesh.setEnabled(false);
    else scope.solid(box, false);
  }

  /** Something on the front that only gives up what it says to the right tool. */
  private extra(dx: number, name: string, label: string, able: () => boolean, without: string, text: string, paper: boolean): { read: boolean; readonly usable: Usable } {
    const { scope, sound, say } = this.ctx;
    const panel = new TextPanel(scope, `machine-${name}`, { width: 0.85, height: 0.4, size: 0.34, background: paper ? "#f2ead2" : "#a9b4b8", at: { x: AT.x + dx, y: 0.58, z: AT.z - 0.02 }, facing: 0 });
    panel.set(" ", "#3a2a1c");
    // A metal plate, held on by a screw in every corner.
    const screws = paper ? [] : [-0.37, 0.37].flatMap((x) => [-0.15, 0.15].map((y) => scope.box("screw", { minX: AT.x + dx + x - 0.025, maxX: AT.x + dx + x + 0.025, minY: 0.58 + y - 0.025, maxY: 0.58 + y + 0.025, minZ: AT.z - 0.045, maxZ: AT.z - 0.02 }, "#4a5357", { solid: false })));
    const one = {
      read: false,
      usable: {
        spot: { x: AT.x + dx, y: 0.58, z: AT.z - 0.02 },
        get label() {
          return able() ? label : `Look at the ${name}`;
        },
        use: () => {
          if (!able()) {
            sound.thud();
            return say(without);
          }
          one.read = true;
          for (const screw of screws) screw.setEnabled(false);
          sound.pickup();
          panel.set(text, "#3a2a1c");
        },
      },
    };
    return one;
  }

  get usables(): readonly Usable[] {
    if (this.open) return [];
    const extras = this.extras.filter(({ read }) => !read).map(({ usable }) => usable);
    return [...(this.fed ? (this.ready ? [this.crank] : []) : this.things.usables), ...extras];
  }

  get carrying() {
    return this.things.carrying;
  }

  update(dt: number): void {
    const { sound, say, scope } = this.ctx;
    if (this.open) {
      if (this.slid >= 1) return;
      this.slid = Math.min(1, this.slid + dt);
      for (const mesh of this.gate.meshes) mesh.position.y += dt * 2.6;
      if (this.slid >= 1) for (const mesh of this.gate.meshes) mesh.setEnabled(false);
      return;
    }
    const wanted = this.order.wanted.map(({ picture }) => picture);
    if (!this.fed && this.things.full) {
      if (this.things.holds(wanted)) {
        this.fed = true;
        this.plates.forEach((plate, i) => plate.set(String(this.order.wanted[i]!.number), "#ffc861"));
        sound.ding();
        return say("It turned them over. There's a number on every back.");
      }
      this.tries++;
      const right = this.things.slots.filter(({ thing }, i) => thing?.picture === wanted[i]).length;
      const keep = this.tries >= CONFIG.roof.patience;
      this.things.clear(keep ? (slot, i) => slot.thing?.picture === wanted[i] : undefined);
      sound.thud();
      const count = ["None", "One", "Two", "Three"][right]!;
      return say(`${count} of them ${right === 1 ? "was" : "were"} in the right place. ${keep && right ? "It's holding on to that much." : "It gave them all back."}`);
    }
    if (!this.turns) return;
    this.quiet += dt;
    if (this.quiet < CONFIG.lobby.bellWait) return;
    if (this.turns === this.crankTurns) {
      this.open = true;
      scope.world.solids.delete(this.gate.box);
      sound.slide();
      say("The gate opens. It has never done that before.");
    } else {
      sound.thud();
      say("The crank spins back. That wasn't how many.");
    }
    this.turns = 0;
  }

  /** The next right thing to press. */
  get step(): Usable | null {
    if (this.open) return null;
    // After the last turn it takes a moment.
    if (this.fed) return this.ready && this.turns !== this.crankTurns ? this.crank : null;
    return this.things.stepToward(this.order.wanted.map(({ picture }) => picture));
  }

  /** Something hung on the gate goes up with it. */
  hang(meshes: readonly Mesh[]): void {
    this.gate.meshes.push(...meshes);
    for (const mesh of meshes) mesh.unfreezeWorldMatrix();
  }
}
