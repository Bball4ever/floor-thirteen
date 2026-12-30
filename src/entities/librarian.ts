import { CONFIG } from "../config";
import type { FloorContext, FloorInstance } from "../floors/types";
import { buildFigure } from "./figure";
import { Stalker } from "./stalker";

/** A noise meter, and who comes when it fills. Works on any floor, not just the library. */
export class Librarian {
  /** 0 is silent. At 1 she comes, and she only gives up at 0. */
  noise = 0;
  chasing = false;
  /** On a break: she stays where she is, and touches nobody. The noise still dies down. */
  resting = false;
  readonly stalker: Stalker;
  private quietFor = 0;

  /** `desks` are where she may come from. She picks one far from the player. */
  constructor(private readonly ctx: FloorContext, bounds: FloorInstance["bounds"], private readonly desks: readonly { x: number; z: number }[], /** Where running makes no sound. */ private readonly soft: (x: number, z: number) => boolean = () => false) {
    const mesh = buildFigure(ctx.scope, "librarian", "#2f2a35", { eyes: "#e8b04a" });
    mesh.scaling.setAll(1.12);
    this.stalker = new Stalker(ctx, bounds, mesh, CONFIG.library);
    this.reset();
  }

  /** `extra` is noise from anything but the player's own feet. */
  update(dt: number, extra = 0): void {
    const { player, sound } = this.ctx;
    const c = CONFIG.library;
    let made = extra;
    if (player.sprinting && !this.soft(player.pos.x, player.pos.z)) made += dt / c.sprintFills;
    if (player.jumped) made += c.jump;
    this.quietFor = made > 0 ? 0 : this.quietFor + dt;
    const before = this.noise;
    if (made > 0) this.noise = Math.min(1, this.noise + made);
    else if (this.quietFor > c.drainDelay) this.noise = Math.max(0, this.noise - dt / c.drains);
    if (before <= c.loud && this.noise > c.loud) sound.hush();
    this.ctx.meter("Noise", this.noise);

    if (!this.chasing && this.noise >= 1) this.arrive();
    if (!this.chasing) return;
    if (this.noise === 0) {
      this.leave();
      return;
    }
    if (this.resting || !this.ctx.canBeHit()) return;
    this.stalker.chase(dt);
    this.stalker.warn();
    if (this.stalker.touching()) this.ctx.hit();
  }

  /** Silence, and nobody coming. */
  reset(): void {
    this.noise = 0;
    this.leave();
  }

  private arrive(): void {
    const { stalker } = this;
    this.chasing = true;
    this.ctx.sound.hush();
    const far = this.desks.map((desk) => ({ desk, away: stalker.distanceFrom(desk.x, desk.z) }));
    const fair = far.filter(({ away }) => away >= CONFIG.library.startsAway).sort((a, b) => a.away - b.away)[0];
    const { desk } = fair ?? far.sort((a, b) => b.away - a.away)[0]!;
    stalker.place(desk.x, desk.z);
    stalker.mesh.setEnabled(true);
  }

  private leave(): void {
    this.chasing = false;
    this.stalker.mesh.setEnabled(false);
  }
}
