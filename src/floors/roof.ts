import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import { CreateSphere } from "@babylonjs/core/Meshes/Builders/sphereBuilder";
import { CONFIG } from "../config";
import { buildFigure, FIGURE_LIFT } from "../entities/figure";
import { guestComes, TOTALS } from "../puzzles/story";
import { sitCat } from "./cat";
import type { Scope } from "../core/scope";
import { buildShell, ELEVATOR_FRONT } from "./kit";
import { buildWayBack, Staff } from "./night-shift";
import { RoofEscape } from "./escape";
import { Machine } from "./machine";
import { Portraits } from "./portraits";
import { shade } from "./shapes";
import { DAY, hangSky, NIGHT, type Look } from "./sky";
import type { FloorContext, FloorDef, FloorInstance, Usable, PlaceProgress } from "./types";

/** How high the sky goes. */
const HEIGHT = 9;
const WIDE = 7;
const GAP = 1.4;
/** How far down the way off the roof has rails. */
const RAILS_TO = CONFIG.roof.edge + CONFIG.nightShift.walk;

/** The top of the building, with a way off it at the far side. */
function buildRoof(scope: Scope, look: Look): FloorInstance["bounds"] {
  const { edge } = CONFIG.roof;
  const { glow } = look;
  const bounds = { minX: -WIDE, maxX: WIDE, maxZ: edge + 12 };
  const slab = (name: string, minX: number, maxX: number, minY: number, maxY: number, minZ: number, maxZ: number, color: string, options = {}) =>
    scope.box(name, { minX, maxX, minY, maxY, minZ, maxZ }, color, options);
  buildShell(scope, bounds, HEIGHT, { floor: look.sky, wall: look.sky, ceiling: look.skyTop, accent: "#e8b04a", ground: "tiles", indoors: false });
  const [deck, brick] = glow < 1 ? ["#4b4a55", "#4a2f2c"] : ["#c9bda5", "#a8553f"];
  slab("deck", -WIDE, WIDE, 0, 0.01, 0, edge, deck, { solid: false, glow: 0.1 * glow, paint: { pattern: "tiles", accent: "#8a7a62" } });
  slab("walkway", -1.1, 1.1, 0.01, 0.02, 0.2, RAILS_TO, look.wood, { solid: false, glow: 0.15 * glow });
  for (const side of [-1, 1]) {
    const span = (a: number, b: number) => [a * side, b * side].sort((m, n) => m - n) as [number, number];
    slab("parapet", side * WIDE - 0.12, side * WIDE + 0.12, 0, 0.9, 0, edge, brick, { glow: 0.08 * glow });
    slab("parapet", ...span(GAP, WIDE), 0, 0.9, edge - 0.12, edge + 0.12, brick, { glow: 0.08 * glow });
    slab("coping", ...span(GAP, WIDE), 0.9, 0.97, edge - 0.17, edge + 0.17, shade(brick, 0.25), { solid: false });
    slab("rail", ...span(GAP - 0.06, GAP + 0.02), 0, 1.05, edge + 0.12, RAILS_TO, "#7a6a55", { glow: 0.1 * glow });
    slab("shed", ...span(ELEVATOR_FRONT.halfWidth, 2.1), 0, 3.1, 0, 0.12, brick, { solid: false });
    // Air from somewhere below, and a chimney nobody lit.
    scope.round({ x: side * 5.2, z: 1.3, minY: 0, maxY: 1.9, low: 0.34, high: 0.28 }, brick);
    scope.solid({ minX: side * 5.2 - 0.3, maxX: side * 5.2 + 0.3, minY: 0, maxY: 1.9, minZ: 1, maxZ: 1.6 });
    // A string of lights over the way out.
    for (let z = 2; z < edge; z += 1.6) scope.round({ x: side * 1.55, z, minY: 2.95, maxY: 3.07, low: 0.03, high: 0.07 }, "#fff0c0", 1);
    scope.detail({ minX: side * 1.55 - 0.01, maxX: side * 1.55 + 0.01, minY: 3.07, maxY: 3.09, minZ: 0.1, maxZ: edge }, "#3a2a1c");
    for (const z of [0.1, edge]) scope.detail({ minX: side * 1.55 - 0.04, maxX: side * 1.55 + 0.04, minY: 0, maxY: 3.1, minZ: z - 0.04, maxZ: z + 0.04 }, look.wood);
  }
  // Too tall to climb, like everything up here. Otherwise it is a way around the gate.
  slab("vent", 3.6, 4.4, 0, 0.95, 6.8, 7.6, "#8d9694");
  scope.detail({ minX: 3.68, maxX: 4.32, minY: 0.3, maxY: 0.36, minZ: 6.78, maxZ: 6.8 }, "#465152");
  slab("shed-top", -2.1, 2.1, ELEVATOR_FRONT.height, 3.1, 0, 0.12, brick, { solid: false });
  // Other buildings, far enough away to look normal.
  const far = glow < 1 ? "#1a2138" : "#8fb4c8";
  for (const [x, wide, tall] of [[-6, 0.9, 1.7], [-4.2, 0.7, 2.6], [-2.6, 0.6, 1.4], [3.1, 0.8, 1.9], [4.7, 0.6, 2.9], [6.2, 0.7, 1.6]] as const) {
    scope.detail({ minX: x - wide, maxX: x + wide, minY: 0, maxY: tall, minZ: bounds.maxZ - 0.5, maxZ: bounds.maxZ - 0.2 }, far, 0.35 * glow + 0.1, "swue");
    for (let y = 0.5; y < tall - 0.2; y += 0.45) for (const dx of [-0.35, 0, 0.35]) scope.detail({ minX: x + dx - 0.06, maxX: x + dx + 0.06, minY: y, maxY: y + 0.16, minZ: bounds.maxZ - 0.52, maxZ: bounds.maxZ - 0.5 }, "#ffe9a8", glow < 1 ? 0.9 : 0.4, "s");
  }
  hangSky(scope, look, bounds.maxZ);
  return bounds;
}

/** The way off, by day: a basket to step into, and a lot of hot air. */
function buildBalloon({ scope, metGuest, finds }: FloorContext): { rise(y: number): void } {
  const z = CONFIG.roof.balloon;
  const parts: Mesh[] = [];
  const wicker = (name: string, minX: number, maxX: number, minY: number, maxY: number, minZ: number, maxZ: number, solid = true): void =>
    void parts.push(scope.box(name, { minX, maxX, minY, maxY, minZ, maxZ }, "#b98552", { solid, moves: true, glow: 0.1 }));
  wicker("basket", -1, 1, 0.02, 0.06, z - 0.9, z + 0.9, false);
  for (const side of [-1, 1]) {
    wicker("basket", side * 1 - 0.06, side * 1 + 0.06, 0.06, 1, z - 0.9, z + 0.9);
    for (const near of [-0.85, 0.85]) parts.push(scope.box("rope", { minX: side * 0.95 - 0.02, maxX: side * 0.95 + 0.02, minY: 1, maxY: 3.4, minZ: z + near - 0.02, maxZ: z + near + 0.02 }, "#e6d9b8", { solid: false, moves: true }));
  }
  wicker("basket", -1, 1, 0.06, 1, z + 0.84, z + 0.96);
  // Red all over, with a pale belt that only shows around the middle.
  for (const [wide, tall, color] of [[5.2, 5.4, "#b0413a"], [5.32, 1.9, "#f3e3c0"]] as const) {
    const ball = scope.own(CreateSphere("balloon", { diameterX: wide, diameterZ: wide, diameterY: tall, segments: 10 }, scope.scene), color, 0.25);
    ball.position.set(0, 5.9, z);
    parts.push(ball);
  }
  // Whoever sewed it has been waiting for somebody to finish the list.
  if (guestComes(metGuest, finds)) {
    const guest = buildFigure(scope, "last-guest", "#4d7fa8", { eyes: "#fff6e0" });
    guest.position.set(0.55, FIGURE_LIFT, z + 0.45);
    guest.rotation.y = Math.PI;
    parts.push(guest);
  }
  if (finds.cat >= CONFIG.roof.catComes) {
    // Its own detail, so that it can go up with the rest.
    const before = new Set(scope.scene.meshes);
    scope.finishDetails();
    const others = new Set(scope.scene.meshes);
    sitCat(scope, -0.6, 0.06, z + 0.5, 0);
    scope.finishDetails();
    for (const mesh of scope.scene.meshes) if (!before.has(mesh) && !others.has(mesh)) parts.push(mesh as Mesh);
    for (const mesh of parts) mesh.unfreezeWorldMatrix();
  }
  const from = parts.map((part) => part.position.y);
  return { rise: (y) => parts.forEach((part, i) => (part.position.y = from[i]! + y)) };
}

/** The end screen, for everything this run found out. The night shift has a goodbye of its own. */
export function sayGoodbye({ guest, metGuest, finds }: Pick<FloorContext, "guest" | "metGuest" | "finds">, plain: NonNullable<FloorDef["farewell"]>, named: boolean): NonNullable<FloorDef["farewell"]> {
  const name = guest[0] + guest.slice(1).toLowerCase();
  const met = guestComes(metGuest, finds);
  const whole = met && finds.ink === TOTALS.ink && finds.panel === TOTALS.panel;
  const night = plain === NIGHT_ROOF.farewell;
  const extra = [
    ...(whole ? [night ? `${name} hands you the whole story, and the staff take the night off.` : `${name}, you and forty hotel sheets. The building gets very small.`]
      : met ? [night ? `${name} saved you a seat in the staff room.` : `${name} unties the rope. It was made for two.`] : []),
    ...(named ? ["The manager waves."] : []),
    ...(finds.cat >= CONFIG.roof.catComes ? ["The cat came too."] : []),
  ];
  return { title: whole ? "Nobody left behind" : met && !night ? "Two guests checked out" : plain.title, text: [plain.text, ...extra].join(" ") };
}

/** The last guest, in person, for whoever finished all their puzzles. Always happy to give a nudge. */
class Greeter {
  private readonly mesh: Mesh;
  private met = false;
  private open = false;
  private gone = false;
  private readonly hello: Usable;

  constructor(private readonly ctx: FloorContext, nudge: () => string | undefined) {
    const { scope } = ctx;
    const { x, z } = CONFIG.roof.greeter;
    this.mesh = buildFigure(scope, "greeter", "#4d7fa8", { eyes: "#fff6e0" });
    this.mesh.position.set(x, FIGURE_LIFT, z);
    const self = this;
    const name = ctx.guest[0] + ctx.guest.slice(1).toLowerCase();
    this.hello = {
      spot: { x, y: 1.35, z },
      get label() {
        return self.open ? "Talk to the last guest" : self.met ? `Ask ${name} for a nudge` : "Say hello to the last guest";
      },
      use: () => {
        const line = this.open ? "It's open. After you. I'll catch up." : this.met ? nudge() : undefined;
        this.met = true;
        ctx.say(line ?? `${name}. You finished my puzzles. Let's finish one more, together.`);
      },
    };
    this.waiting(false);
  }

  /** By day they get into the balloon once the gate is open. */
  private waiting(open: boolean): void {
    const seat = this.ctx.scope.scene.getMeshByName("last-guest");
    seat?.setEnabled(open);
    this.open = open;
    this.gone = open && !!seat;
    this.mesh.setEnabled(!this.gone);
  }

  get usables(): readonly Usable[] {
    return this.gone ? [] : [this.hello];
  }

  update(open: boolean): void {
    const { x, z } = this.ctx.player.pos;
    this.mesh.rotation.y = Math.atan2(x - this.mesh.position.x, z - this.mesh.position.z);
    if (open !== this.open) this.waiting(open);
  }
}

/** The machine that keeps the gate shut, and everyone who works here, watching from the sides. Naming the right one is optional. */
function addPuzzles(ctx: FloorContext, farewell: NonNullable<FloorDef["farewell"]>, roof: FloorInstance, night = false): FloorInstance {
  const portraits = new Portraits(ctx, ctx.mystery);
  const machine = new Machine(ctx);
  // With nothing to feed it, the gate is open, and there is nothing to escape from.
  const escape = machine.open ? null : new RoofEscape(ctx, machine, night);
  const greeter = ctx.finds.half >= TOTALS.half ? new Greeter(ctx, () => (machine.open ? undefined : escape?.trail.hints[0])) : null;
  const writing = (): boolean => !!escape && !machine.open && (escape.busy || !portraits.faced);
  return {
    ...roof,
    portraits,
    machine,
    escape,
    get trail() {
      return writing() ? escape!.trail : undefined;
    },
    get clue() {
      return machine.open ? undefined : escape?.trail.clue;
    },
    get hints() {
      return machine.open ? undefined : escape?.trail.hints;
    },
    update(dt: number) {
      roof.update(dt);
      machine.update(dt);
      escape?.update(dt);
      greeter?.update(machine.open);
    },
    get progress() {
      return { solved: machine.open ? (escape?.trail.links.length ?? 0) : (escape?.trail.at ?? 0), named: portraits.named };
    },
    restore({ solved, named }: PlaceProgress) {
      for (const i of named) portraits.left.find((one) => one === portraits.usables[i])?.use();
      if (!escape) return;
      // Does every solved part again by itself, so everything looks and works the way it was left.
      const { trail } = escape;
      const step = 1 / 60;
      const behind = (): boolean => !machine.open && trail.at < solved;
      for (let i = 0; behind() && i < CONFIG.roof.mostRestoring; i++) {
        // The crank only wants a moment of rest after its last turn.
        if (trail.step) trail.step.use();
        else trail.look?.see();
        this.update!(step);
      }
      // Doors, drawers and the gate finish moving.
      for (let time = 0; time < CONFIG.roof.settle; time += step) this.update!(step);
    },
    nextStep: () => (machine.open ? null : (escape?.trail.step ?? null)),
    get carrying() {
      return machine.carrying;
    },
    get usables() {
      return [...machine.usables, ...(escape?.usables ?? []), ...(greeter?.usables ?? []), ...portraits.left];
    },
    get notebook() {
      return writing() ? escape!.notebook : portraits.notebook;
    },
    get gifts() {
      return portraits.firstTry ? (["door-stop"] as const) : [];
    },
    get farewell() {
      return sayGoodbye(ctx, farewell, !!portraits.found);
    },
  } as FloorInstance;
}

/** The way out. Not a floor: nothing here is broken, and it is never part of the shuffle. */
export const ROOF: FloorDef = {
  id: "roof",
  number: 0,
  name: "Roof",
  riddle: "",
  accent: "#e8b04a",
  allows: [],
  peaceful: true,
  farewell: { title: "You checked out", text: "Far below, the elevator dings. It would like you back." },
  build(ctx) {
    const bounds = buildRoof(ctx.scope, DAY);
    const balloon = buildBalloon(ctx);
    let up = 0;
    return addPuzzles(ctx, ROOF.farewell!, {
      bounds, height: HEIGHT, cardSpots: [], exit: CONFIG.roof.exit, update() {},
      leaving(dt) {
        up += dt * CONFIG.roof.rise;
        balloon.rise(up);
        ctx.player.pos.y = up;
      },
    });
  },
};

/** The same roof for anyone who has already left once. It isn't a way out anymore. */
export const NIGHT_ROOF: FloorDef = {
  ...ROOF,
  id: "night-roof",
  farewell: { title: "You got the job", text: "Nobody checks out twice. Your shift starts now." },
  build(ctx) {
    const bounds = buildRoof(ctx.scope, NIGHT);
    const lift = CONFIG.roof.edge + CONFIG.nightShift.walk;
    buildWayBack(ctx.scope, lift, { halfWidth: bounds.maxX, hedge: NIGHT.sky });
    const staff = new Staff(ctx);
    return addPuzzles(ctx, NIGHT_ROOF.farewell!, { bounds, height: HEIGHT, cardSpots: [], exit: lift + CONFIG.nightShift.stepIn, update: () => staff.update(), staff } as FloorInstance, true);
  },
};
