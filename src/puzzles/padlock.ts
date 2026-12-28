import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import { CreateTorus } from "@babylonjs/core/Meshes/Builders/torusBuilder";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import { CONFIG } from "../config";
import type { Vec3 } from "../core/physics";
import { pick, type Rng } from "../core/rng";
import type { FloorContext, Usable } from "../floors/types";
import type { Picture } from "./art";
import { PictureSheet } from "./pictures";
import { OBJECTS } from "./riddles";
import { nameOf, Things } from "./things";

/** One big padlock that keeps every stand shut, and the things that might open it. */
export class Padlock {
  /** Is it shutting anything right now? */
  shut = false;
  readonly wish: Picture;
  readonly clue: string;
  readonly things: Things;
  /** Where it hangs. */
  readonly usable: Usable;
  private readonly shown: Mesh[];

  constructor(private readonly ctx: FloorContext, rng: Rng, accent: string, at: Vec3, items: readonly { picture: Picture; home: Vec3 }[], stands: readonly Vec3[], private readonly onOpen: () => void) {
    const { scope } = ctx;
    this.wish = pick(rng, items).picture;
    this.clue = `For the padlock: ${pick(rng, OBJECTS[this.wish]!)}`;
    this.things = new Things(ctx, items);
    const sign = new PictureSheet(scope, [{ text: "LOCK" }], accent).cube(0, { ...at, y: at.y + 1.1 }, 0.7);
    const body = scope.own(CreateBox("padlock", { width: 0.4, height: 0.34, depth: 0.16 }, scope.scene), "#d9a441", 0.3);
    body.position.set(at.x, at.y, at.z);
    const loop = scope.own(CreateTorus("padlock", { diameter: 0.26, thickness: 0.06, tessellation: 20 }, scope.scene), "#8d8f8a", 0.2);
    loop.rotation.x = Math.PI / 2;
    loop.position.set(at.x, at.y + 0.2, at.z);
    const glass = stands.map(({ x, y, z }) => {
      const mesh = scope.own(CreateBox("case", { size: CONFIG.puzzle.caseSize }, scope.scene), "#a9d8e0", 0.2);
      mesh.material!.alpha = 0.35;
      mesh.position.set(x, y, z);
      return mesh;
    });
    this.shown = [sign, body, loop, ...glass];
    const { things } = this;
    this.usable = {
      spot: at,
      get label() {
        return `Try the ${things.carrying ? nameOf(things.carrying) : ""}`;
      },
      use: () => this.try(),
    };
    this.show(false);
  }

  private show(on: boolean): void {
    this.shut = on;
    this.things.letGo();
    for (const mesh of [...this.shown, ...this.things.all.map((thing) => thing.mesh)]) mesh.setEnabled(on);
  }

  lock(): void {
    this.show(true);
  }

  /** Puts everything away, solved or not. */
  remove(): void {
    this.show(false);
  }

  private try(): void {
    if (this.things.carrying === this.wish) {
      this.remove();
      this.onOpen();
      this.ctx.sound.ding();
      return this.ctx.say("Everything just unlocked.");
    }
    this.things.letGo();
    this.ctx.mistake();
    this.ctx.say("The padlock isn't impressed.");
  }

  get usables(): readonly Usable[] {
    // Nothing on a table can be reached from the ceiling.
    if (!this.shut || this.ctx.player.gravity < 0) return [];
    return this.things.held ? [...this.things.usables, this.usable] : this.things.usables;
  }

  /** The next right thing to press. */
  get step(): Usable | null {
    if (!this.shut) return null;
    return this.things.carrying === this.wish ? this.usable : this.things.find(this.wish).usable;
  }
}
