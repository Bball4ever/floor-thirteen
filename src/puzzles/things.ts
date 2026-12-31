import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { CONFIG } from "../config";
import type { Vec3 } from "../core/physics";
import type { FloorContext, Usable } from "../floors/types";
import type { Picture } from "./art";
import { PictureSheet } from "./pictures";

/** What each thing is called when its picture's name isn't good enough. */
const NAMES: Partial<Record<Picture, string>> = { teddy: "teddy bear" };
export const nameOf = (picture: Picture): string => NAMES[picture] ?? picture;

export interface Thing {
  readonly picture: Picture;
  readonly home: Vec3;
  readonly mesh: Mesh;
  /** Picks it up. */
  readonly usable: Usable;
  /** Where it is lying, or null while it is carried or used up. */
  at: Vec3 | null;
}

/** A place that takes one thing. */
export interface Slot {
  readonly spot: Vec3;
  readonly usable: Usable;
  thing: Thing | null;
}

/** Things to find, carry one at a time, and put somewhere. Nothing can get lost: whatever you let go of goes back home. */
export class Things {
  readonly all: readonly Thing[];
  readonly slots: readonly Slot[];
  held: Thing | null = null;
  /** Called whenever something was put down or picked up. */
  changed?: () => void;

  /** `worn` moves a thing within its slot, like a hat up to a head. */
  constructor(private readonly ctx: FloorContext, items: readonly { picture: Picture; home: Vec3 }[], slots: readonly Vec3[] = [], private readonly worn?: (picture: Picture, slot: Vec3) => Vec3) {
    const sheet = new PictureSheet(ctx.scope, items.map(({ picture }) => ({ picture })), "", null);
    this.all = items.map(({ picture, home }, i) => {
      const mesh = sheet.flat(i, home, 0, CONFIG.puzzle.thing);
      // Paper cutouts that always face you.
      mesh.billboardMode = Mesh.BILLBOARDMODE_Y;
      const thing: Thing = {
        picture, home, mesh, at: home,
        usable: { get spot() { return thing.at ?? home; }, label: `Pick up the ${nameOf(picture)}`, use: () => this.take(thing) },
      };
      return thing;
    });
    const inHand = (): string => (this.held ? nameOf(this.held.picture) : "");
    this.slots = slots.map((spot) => {
      const slot: Slot = {
        spot, thing: null,
        usable: { spot, get label() { return `Put the ${inHand()} here`; }, use: () => this.put(slot) },
      };
      return slot;
    });
  }

  /** Shown on the screen. */
  get carrying(): Picture | null {
    return this.held?.picture ?? null;
  }

  find(picture: Picture): Thing {
    return this.all.find((thing) => thing.picture === picture)!;
  }

  /** Everything the key can do right now. */
  get usables(): readonly Usable[] {
    const filled = this.slots.map(({ thing }) => thing);
    // With something in hand, a full slot swaps instead.
    const lying = this.all.filter((thing) => thing.at && !(this.held && filled.includes(thing))).map(({ usable }) => usable);
    return this.held ? [...lying, ...this.slots.map(({ usable }) => usable)] : lying;
  }

  private lay(thing: Thing, at: Vec3 | null): void {
    thing.at = at;
    thing.mesh.setEnabled(at !== null);
    if (at) thing.mesh.position.set(at.x, at.y, at.z);
  }

  take(thing: Thing): void {
    this.letGo();
    const slot = this.slots.find((one) => one.thing === thing);
    if (slot) slot.thing = null;
    this.lay(thing, null);
    this.held = thing;
    this.ctx.sound.pickup();
    this.changed?.();
  }

  /** Whatever is in hand goes back where it came from. */
  letGo(): void {
    if (this.held) this.lay(this.held, this.held.home);
    this.held = null;
  }

  /** Uses up what is in hand. */
  spend(): void {
    this.held = null;
  }

  private put(slot: Slot): void {
    if (!this.held) return;
    if (slot.thing) this.lay(slot.thing, slot.thing.home);
    slot.thing = this.held;
    this.lay(this.held, slot.spot);
    if (this.worn) {
      const { x, y, z } = this.worn(this.held.picture, slot.spot);
      this.held.mesh.position.set(x, y, z);
    }
    this.held = null;
    this.ctx.sound.flip();
    this.changed?.();
  }

  /** Takes everything off the slots again, except what should stay. */
  clear(stays?: (slot: Slot, i: number) => boolean): void {
    for (const [i, slot] of this.slots.entries()) {
      if (stays?.(slot, i)) continue;
      if (slot.thing) this.lay(slot.thing, slot.thing.home);
      slot.thing = null;
    }
  }

  get full(): boolean {
    return this.slots.every(({ thing }) => thing);
  }

  holds(wanted: readonly Picture[]): boolean {
    return this.slots.every(({ thing }, i) => thing?.picture === wanted[i]);
  }

  /** The next right thing to do to fill the slots like this, or null when it's done. */
  stepToward(wanted: readonly Picture[]): Usable | null {
    const i = this.slots.findIndex(({ thing }, n) => thing?.picture !== wanted[n]);
    if (i < 0) return null;
    return this.carrying === wanted[i] ? this.slots[i]!.usable : this.find(wanted[i]!).usable;
  }
}
