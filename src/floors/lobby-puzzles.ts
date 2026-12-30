import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import { CONFIG } from "../config";
import { Motions } from "../core/motions";
import { TextPanel } from "../core/text-panel";
import { pick } from "../core/rng";
import type { PerkId } from "../game/perks";
import { KEYS, flip, makeKeyOrder, makeBellVerse, makeBulbs, makeClockNotes, type KeyColor, type KeyOrder, type BellVerse, type ClockNotes } from "../puzzles/lobby";
import { beside, cluster, fixed, onLeft, treasure } from "./fixtures";
import { shape } from "./shapes";
import type { FloorContext, Notebook, Usable } from "./types";

/** Where the lobby's plants stand. One has the porter's note behind it. */
export const PLANTS = [1.2, CONFIG.lobby.exit - 0.8].flatMap((z) => [-1, 1].map((side) => ({ x: side * 6.2, z })));
/** The bell and the guest book, on the front desk. */
export const BELL = { x: 3.5, z: 7.4 };
export const BOOK = { x: 4.95, z: 7.42 };

/** Two armchairs by the front doors. Somebody left a newspaper on the first one. */
export const CHAIRS = [{ x: -4.6, z: 10.9 }, { x: -3.2, z: 10.9 }] as const;
/** The grandfather clock, against the right wall, and the coffee machine further along. */
const CLOCK = { x: 6.6, z: 3.2 };
export const COFFEE = { x: 6.55, z: 9.8 };

/** The bell on the desk. Ring it as often as the guest book says, and it gets answered. */
class Bell {
  solved = false;
  read = false;
  private rings = 0;
  private quiet = 0;
  readonly verse: BellVerse;
  private readonly bell: Usable;
  private readonly book: Usable;

  constructor(private readonly ctx: FloorContext) {
    this.verse = makeBellVerse(ctx.riddleRng, CONFIG.lobby.mostRings);
    const self = this;
    this.bell = {
      spot: { ...BELL, y: 1.27 },
      get label() {
        return self.rings ? `Ring the bell again (${self.rings} so far)` : "Ring the bell";
      },
      use: () => {
        this.rings++;
        this.quiet = 0;
        ctx.sound.ding();
      },
    };
    this.book = {
      spot: { ...BOOK, y: 1.23 },
      label: "Read the guest book",
      use: () => {
        this.read = true;
        ctx.sound.pickup();
      },
    };
  }

  get usables(): readonly Usable[] {
    return this.solved ? [] : this.read ? [this.bell] : [this.bell, this.book];
  }

  /** Whoever is listening waits until the ringing stops. */
  update(dt: number): void {
    if (!this.rings || this.solved) return;
    this.quiet += dt;
    if (this.quiet < CONFIG.lobby.bellWait) return;
    this.solved = this.rings === this.verse.rings;
    this.rings = 0;
    if (this.solved) {
      this.ctx.sound.doors();
      this.ctx.say("Someone answers, at last. The first hit is on us.");
    } else {
      this.ctx.sound.thud();
      this.ctx.say(this.read ? "Nobody comes. Count again." : "Nobody comes. The guest book might say why.");
    }
  }

  get notebook(): Notebook | null {
    if (!this.read) return null;
    return { title: this.solved ? "The bell was answered." : "The guest book", heading: "", lines: this.verse.lines, enough: false };
  }
}

/** Four room keys, each in its own little lock. The night porter wrote down the order. */
class Keys {
  solved = false;
  read = false;
  readonly answer: KeyOrder;
  private turned: KeyColor[] = [];
  private readonly motions = new Motions();
  private readonly keys: readonly { readonly name: KeyColor; readonly mesh: Mesh; readonly usable: Usable }[];
  private readonly shoes: { find(): void };
  private readonly door: Mesh;
  private readonly plants: readonly Usable[];
  private readonly searched = new Set<Usable>();

  constructor(private readonly ctx: FloorContext) {
    const { scope, sound, riddleRng } = ctx;
    this.answer = makeKeyOrder(riddleRng);
    const { x, z, apart, y } = CONFIG.lobby.keys;
    const middle = onLeft(x, z + ((KEYS.length - 1) / 2) * apart, y);
    // A board with the keys on it, and a cupboard above.
    fixed(scope, middle, [-1.1, 1.1, -0.36, 0.3, 0, 0.04], "#5f3d26");
    fixed(scope, middle, [-1.15, 1.15, 0.3, 0.35, 0, 0.07], "#8a5a3c");
    const cupboard = beside(middle, 0, 0.62);
    fixed(scope, cupboard, [-0.4, 0.4, -0.24, 0.26, 0, 0.05], "#2f2018");
    for (const side of [[-0.4, -0.35, -0.24, 0.26], [0.35, 0.4, -0.24, 0.26], [-0.4, 0.4, -0.24, -0.19], [-0.4, 0.4, 0.21, 0.26]] as const) fixed(scope, cupboard, [...side, 0.05, 0.22], "#8a5a3c");
    this.shoes = treasure(scope, this.motions, "shoe", beside(cupboard, 0, -0.05, 0.36));
    new TextPanel(scope, "keys-sign", { width: 0.9, height: 0.16, size: 0.7, background: "#f7efd8", at: beside(middle, 0, 0.21, 0.05), facing: middle.facing }).set("ROOM KEYS", "#3a2a1c");
    this.door = cluster(scope, cupboard, [
      [[-0.4, 0.4, -0.24, 0.26, 0.22, 0.26], "#8a5a3c"], [[-0.33, 0.33, -0.17, 0.19, 0.26, 0.27], "#a8713f"], [[0.24, 0.3, -0.03, 0.05, 0.27, 0.31], "#d9b05a", 0.2],
    ], "cupboard");
    this.keys = KEYS.map(({ name, color }, i) => {
      const at = beside(onLeft(x, z + i * apart, y), 0);
      fixed(scope, at, [-0.09, 0.09, -0.09, 0.09, 0.04, 0.06], "#d9b05a", 0.15);
      // A colored head with a hole in it, and the teeth in the lock.
      const mesh = cluster(scope, at, [
        [[-0.03, 0.03, -0.05, 0.05, 0.06, 0.12], "#d9b05a", 0.15], [[-0.02, 0.02, -0.17, -0.1, 0.12, 0.14], "#d9b05a", 0.15], [[-0.1, 0.1, -0.1, 0.1, 0.12, 0.15], color, 0.25], [[-0.035, 0.035, -0.035, 0.035, 0.15, 0.155], "#2f2018"],
      ], "room-key");
      new TextPanel(scope, "key-name", { width: 0.42, height: 0.14, size: 0.7, background: "#f7efd8", at: beside(at, 0, -0.24, 0.05), facing: at.facing }).set(name.toUpperCase(), "#3a2a1c");
      return { name, mesh, usable: { spot: beside(at, 0, 0, 0.14), label: `Turn the ${name} key`, use: () => this.turn(name) } };
    });
    const hiding = pick(riddleRng, PLANTS);
    this.plants = PLANTS.map((plant) => {
      const usable: Usable = {
        spot: { x: plant.x - Math.sign(plant.x) * 0.4, y: 0.9, z: plant.z },
        label: "Look behind the plant",
        use: () => {
          this.searched.add(usable);
          if (plant === hiding) {
            this.read = true;
            sound.pickup();
            ctx.say("A note from the night porter, about the keys.");
          } else {
            sound.creak();
            ctx.say("Just a plant. It enjoyed the company.");
          }
        },
      };
      return usable;
    });
  }

  get usables(): readonly Usable[] {
    if (this.solved) return [];
    const plants = this.read ? [] : this.plants.filter((plant) => !this.searched.has(plant));
    return [...plants, ...this.keys.filter(({ name }) => !this.turned.includes(name)).map(({ usable }) => usable)];
  }

  private turn(name: KeyColor): void {
    const { ctx, answer, motions } = this;
    this.turned.push(name);
    ctx.sound.creak();
    motions.move(this.keys.find((key) => key.name === name)!.mesh, [0, 0, 0], [Math.PI / 4, 0, 0]);
    if (this.turned.length < KEYS.length) return;
    this.solved = this.turned.every((key, i) => key === answer.order[i]);
    if (this.solved) {
      ctx.sound.ding();
      // The door slides along, over the wall and nothing else.
      motions.move(this.door, [0.02, 0, -0.82]);
      this.shoes.find();
      ctx.say("The cupboard opens. Good shoes, in your size.");
      return;
    }
    this.turned = [];
    for (const { mesh } of this.keys) motions.move(mesh, [0, 0, 0], [-Math.PI / 4, 0, 0]);
    ctx.sound.thud();
    ctx.say(this.read ? "They all turn back. Not in that order." : "They all turn back. The porter kept a note by a plant.");
  }

  update(dt: number): void {
    this.motions.update(dt);
  }

  get notebook(): Notebook | null {
    if (!this.read) return null;
    return { title: this.solved ? "The cupboard is open." : "The porter's note", heading: "Turn all four, one at a time.", lines: this.answer.notes.map(({ text }) => text), enough: false };
  }
}

/** The clock stopped. Yesterday's paper says when, the long way around. */
class Clock {
  solved = false;
  read = false;
  readonly notes: ClockNotes;
  private hour: number;
  private quiet = -1;
  private readonly started: number;
  private readonly face: TextPanel;
  private readonly wind: Usable;
  private readonly paper: Usable;

  constructor(private readonly ctx: FloorContext) {
    const { scope, riddleRng } = ctx;
    this.notes = makeClockNotes(riddleRng);
    // It never starts out right.
    this.started = this.hour = ((this.notes.hour + 2 + Math.floor(riddleRng() * 8)) % 12) + 1;
    const { x, z } = CLOCK;
    scope.box("clock", { minX: x - 0.25, maxX: x + 0.3, minY: 0, maxY: 2.2, minZ: z - 0.35, maxZ: z + 0.35 }, "#5f3d26");
    scope.box("clock-top", { minX: x - 0.31, maxX: x + 0.3, minY: 2.2, maxY: 2.3, minZ: z - 0.42, maxZ: z + 0.42 }, "#8a5a3c", { solid: false });
    scope.box("pendulum", { minX: x - 0.27, maxX: x - 0.25, minY: 0.35, maxY: 1.2, minZ: z - 0.04, maxZ: z + 0.04 }, "#d9b05a", { solid: false, glow: 0.2 });
    this.face = new TextPanel(scope, "clock-face", { width: 0.56, height: 0.42, size: 0.5, background: "#f7efd8", frame: "#d9b05a", at: { x: x - 0.27, y: 1.7, z }, facing: Math.PI / 2 });
    this.face.set(`${this.hour}:00`, "#3a2a1c");
    const self = this;
    this.wind = {
      spot: { x: x - 0.3, y: 1.6, z },
      get label() {
        return `Wind the clock (${self.hour} o'clock)`;
      },
      use: () => {
        this.hour = (this.hour % 12) + 1;
        this.quiet = 0;
        this.face.set(`${this.hour}:00`, "#3a2a1c");
        ctx.sound.tick();
      },
    };
    const chair = CHAIRS[0];
    this.paper = {
      spot: { x: chair.x, y: 0.75, z: chair.z - 0.1 },
      label: "Read yesterday's paper",
      use: () => {
        this.read = true;
        ctx.sound.pickup();
        ctx.say("Yesterday's paper. The date says tomorrow.");
      },
    };
    scope.detail({ minX: chair.x - 0.18, maxX: chair.x + 0.18, minY: 0.495, maxY: 0.51, minZ: chair.z - 0.28, maxZ: chair.z + 0.02 }, "#f2ead2", 0.3);
  }

  get usables(): readonly Usable[] {
    return this.solved ? [] : this.read ? [this.wind] : [this.wind, this.paper];
  }

  /** It only starts if you leave it alone. */
  update(dt: number): void {
    if (this.quiet < 0 || this.solved) return;
    this.quiet += dt;
    if (this.quiet < CONFIG.lobby.bellWait) return;
    this.quiet = -1;
    const { sound } = this.ctx;
    if (this.hour === this.notes.hour) {
      this.solved = true;
      sound.ding();
      this.ctx.say("It ticks again. The doors will wait for you, once.");
    } else {
      this.hour = this.started;
      this.face.set(`${this.hour}:00`, "#3a2a1c");
      sound.thud();
      this.ctx.say(this.read ? "The hands slide back. Not then." : "The hands slide back. The paper might say when.");
    }
  }

  get notebook(): Notebook | null {
    if (!this.read) return null;
    return { title: this.solved ? "The clock is running." : "Yesterday's paper", heading: "", lines: this.notes.lines, enough: false };
  }
}

/** Six bulbs on a coffee machine. Every switch flips its own, and its neighbors'. */
class CoffeeMachine {
  solved = false;
  bulbs: readonly boolean[];
  private readonly lit: readonly { readonly on: Mesh; readonly off: Mesh }[];
  private readonly switches: readonly Usable[];

  constructor(ctx: FloorContext) {
    const { scope, sound } = ctx;
    const { x, z } = COFFEE;
    const count = CONFIG.lobby.bulbs;
    this.bulbs = makeBulbs(ctx.riddleRng, count);
    shape(scope, "counter", { minX: x - 0.3, maxX: x + 0.35, minY: 0, maxY: 0.9, minZ: z - 0.85, maxZ: z + 0.85 }, "#8a5a3c");
    scope.box("coffee-machine", { minX: x - 0.12, maxX: x + 0.33, minY: 0.9, maxY: 1.75, minZ: z - 0.75, maxZ: z + 0.75 }, "#7f8c8c", { solid: false });
    new TextPanel(scope, "coffee-sign", { width: 1.1, height: 0.2, size: 0.42, background: "#f7efd8", at: { x: x - 0.13, y: 1.05, z }, facing: Math.PI / 2 }).set("All lights on = coffee", "#3a2a1c");
    this.lit = this.bulbs.map((_, i) => {
      const at = z + (i - (count - 1) / 2) * 0.23;
      const bulb = (color: string, glow: number): Mesh => scope.box("bulb", { minX: x - 0.18, maxX: x - 0.1, minY: 1.52, maxY: 1.64, minZ: at - 0.06, maxZ: at + 0.06 }, color, { solid: false, glow });
      scope.detail({ minX: x - 0.17, maxX: x - 0.12, minY: 1.27, maxY: 1.37, minZ: at - 0.04, maxZ: at + 0.04 }, "#2a2320");
      return { on: bulb("#ffd45a", 1), off: bulb("#4a4238", 0) };
    });
    this.switches = this.bulbs.map((_, i) => ({
      spot: { x: x - 0.18, y: 1.4, z: z + (i - (count - 1) / 2) * 0.23 },
      label: `Flip switch ${count - i}`,
      use: () => {
        this.bulbs = flip(this.bulbs, i);
        sound.tick();
        this.show();
        if (!this.bulbs.every(Boolean)) return;
        this.solved = true;
        sound.ding();
        ctx.say("Coffee. It's older than the building, and it works.");
      },
    }));
    this.show();
  }

  private show(): void {
    this.lit.forEach(({ on, off }, i) => {
      on.setEnabled(this.bulbs[i]!);
      off.setEnabled(!this.bulbs[i]);
    });
  }

  get usables(): readonly Usable[] {
    return this.solved ? [] : this.switches;
  }
}

/** Four things to work out before the first floor, for anyone who isn't in a hurry. Each is worth a perk for the run. */
export class LobbyPuzzles {
  readonly bell: Bell;
  readonly keys: Keys;
  readonly clock: Clock;
  readonly coffee: CoffeeMachine;

  constructor(private readonly ctx: FloorContext) {
    this.bell = new Bell(ctx);
    this.keys = new Keys(ctx);
    this.clock = new Clock(ctx);
    this.coffee = new CoffeeMachine(ctx);
  }

  update(dt: number): void {
    this.bell.update(dt);
    this.keys.update(dt);
    this.clock.update(dt);
  }

  get usables(): readonly Usable[] {
    return [this.bell, this.keys, this.clock, this.coffee].flatMap(({ usables }) => usables);
  }

  /** The note for whatever the player is standing next to, if they found it. */
  get notebook(): Notebook | null {
    const { x, z } = this.ctx.player.pos;
    const { keys, near } = CONFIG.lobby;
    if (Math.hypot(x - BELL.x, z - BELL.z) < near) return this.bell.notebook;
    if (Math.hypot(x - keys.x, z - (keys.z + keys.apart * 1.5)) < near) return this.keys.notebook;
    if ([CLOCK, CHAIRS[0]].some((at) => Math.hypot(x - at.x, z - at.z) < near)) return this.clock.notebook;
    return null;
  }

  /** Somebody has found something to read. */
  get read(): boolean {
    return this.bell.read || this.keys.read || this.clock.read || this.gifts.length > 0;
  }

  get gifts(): PerkId[] {
    const { bell, keys, clock, coffee } = this;
    return ([[bell, "thick-skin"], [keys, "good-shoes"], [clock, "door-stop"], [coffee, "coffee"]] as const).filter(([puzzle]) => puzzle.solved).map(([, perk]) => perk);
  }
}
