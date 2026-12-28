import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import { CONFIG } from "../config";
import { pick } from "../core/rng";
import type { PerkId } from "../game/perks";
import { BAGS, makeBagOrder, makeBellVerse, type Bag, type BagOrder, type BellVerse } from "../puzzles/lobby";
import { shade } from "./shapes";
import type { FloorContext, Notebook, Usable } from "./types";

/** Where the lobby's plants stand. One has the porter's note behind it. */
export const PLANTS = [1.2, CONFIG.lobby.exit - 0.8].flatMap((z) => [-1, 1].map((side) => ({ x: side * 6.2, z })));
/** The bell and the guest book, on the front desk. */
export const BELL = { x: 3.5, z: 7.4 };
export const BOOK = { x: 4.95, z: 7.42 };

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
      this.ctx.say("Someone answers, at last. Your first mistake is on us.");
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

/** Four suitcases nobody loaded. The porter wrote down the order. */
class Luggage {
  solved = false;
  read = false;
  readonly answer: BagOrder;
  private picked: Bag[] = [];
  private readonly bags: readonly { readonly name: Bag; readonly mesh: Mesh; readonly from: number; readonly usable: Usable }[];
  private readonly plants: readonly Usable[];
  private readonly searched = new Set<Usable>();

  constructor(private readonly ctx: FloorContext) {
    const { scope, sound, riddleRng } = ctx;
    this.answer = makeBagOrder(riddleRng);
    const { x, z, apart } = CONFIG.lobby.bags;
    this.bags = BAGS.map(({ name, color }, i) => {
      const at = z + i * apart;
      const tall = 0.62 + (i % 2) * 0.12;
      const mesh = scope.box("suitcase", { minX: x - 0.3, maxX: x + 0.12, minY: 0.02, maxY: tall, minZ: at - 0.21, maxZ: at + 0.21 }, color, { solid: false, moves: true, glow: 0.12 });
      const handle = scope.box("handle", { minX: x - 0.14, maxX: x - 0.04, minY: tall, maxY: tall + 0.07, minZ: at - 0.09, maxZ: at + 0.09 }, shade(color, -0.35), { solid: false, moves: true });
      handle.setParent(mesh);
      return {
        name, mesh, from: mesh.position.x,
        usable: { spot: { x: x + 0.14 + CONFIG.lobby.bags.out, y: tall, z: at }, label: `Load the ${name} suitcase`, use: () => this.load(name) },
      };
    });
    // One solid for the lot, as far out as a loaded one stands.
    scope.solid({ minX: x - 0.3, maxX: x + 0.12 + CONFIG.lobby.bags.out, minY: 0, maxY: 0.8, minZ: z - 0.25, maxZ: z + (BAGS.length - 1) * apart + 0.25 });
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
            ctx.say("A note from the porter, about the luggage.");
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
    return [...plants, ...this.bags.filter(({ name }) => !this.picked.includes(name)).map(({ usable }) => usable)];
  }

  private load(name: Bag): void {
    const { ctx, answer } = this;
    this.picked.push(name);
    ctx.sound.slide();
    if (this.picked.length === BAGS.length) {
      this.solved = this.picked.every((bag, i) => bag === answer.order[i]);
      if (this.solved) {
        ctx.sound.ding();
        ctx.say("One pops open. Good shoes, in your size.");
      } else {
        this.picked = [];
        ctx.sound.thud();
        ctx.say(this.read ? "They all slide off. Not in that order." : "They all slide off. The porter kept a note by a plant.");
      }
    }
    for (const bag of this.bags) bag.mesh.position.x = bag.from + (this.picked.includes(bag.name) ? CONFIG.lobby.bags.out : 0);
  }

  get notebook(): Notebook | null {
    if (!this.read) return null;
    return { title: this.solved ? "The luggage is loaded." : "The porter's note", heading: "One bag at a time.", lines: this.answer.notes.map(({ text }) => text), enough: false };
  }
}

/** Two more things to work out on the way past, for anyone who isn't in a hurry to leave. */
export class LobbyPuzzles {
  readonly bell: Bell;
  readonly luggage: Luggage;

  constructor(private readonly ctx: FloorContext) {
    this.bell = new Bell(ctx);
    this.luggage = new Luggage(ctx);
  }

  update(dt: number): void {
    this.bell.update(dt);
  }

  get usables(): readonly Usable[] {
    return [...this.bell.usables, ...this.luggage.usables];
  }

  /** The note for whatever the player is standing next to, if they found it. */
  get notebook(): Notebook | null {
    const { x, z } = this.ctx.player.pos;
    const { bags, near } = CONFIG.lobby;
    if (Math.hypot(x - BELL.x, z - BELL.z) < near) return this.bell.notebook;
    if (Math.hypot(x - bags.x, z - (bags.z + bags.apart * 1.5)) < near) return this.luggage.notebook;
    return null;
  }

  get gifts(): PerkId[] {
    return [...(this.bell.solved ? (["thick-skin"] as const) : []), ...(this.luggage.solved ? (["good-shoes"] as const) : [])];
  }
}
