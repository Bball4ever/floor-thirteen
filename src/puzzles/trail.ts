import { CONFIG } from "../config";
import type { Vec3 } from "../core/physics";
import type { Player } from "../core/player";
import type { FloorContext, Notebook, Usable } from "../floors/types";

/** One part of a room's puzzle. Solving it leads to the next. */
export interface Link {
  /** At the top of the screen while this is what comes next. Under 15 words, one line. */
  readonly clue: string;
  /** In plain words: the place to go, and what to do there. The clue says what the answer is about. In the notebook, for free. */
  readonly where: string;
  /** What getting this far has told them. It stays in the notebook. */
  readonly note?: string;
  /** Everything that belongs to this part and can be pressed. All of it from the start, so nothing else gets hung too close. */
  readonly usables?: readonly Usable[];
  /** Nothing here works until the part before it is solved, because that is what puts it there. */
  readonly placed?: boolean;
  /** The next right thing to press, or null when it takes something else. */
  readonly step?: Usable | null;
  /** For parts that are solved by looking, not pressing. The floor decides when they have seen it. */
  readonly look?: { readonly spot: Vec3; see(): void };
  /** Something to stand still and work out. This close to it, in meters, nothing hunts you for a while. */
  readonly calm?: number;
  /** Where to stand for that, if not at everything this part has to press. */
  readonly calmAt?: readonly Vec3[];
  /** What size to be, or which way up, for its steps to work. The Master key sees to that. */
  readonly needs?: { readonly size?: number; readonly gravity?: 1 | -1 };
  /** From a nudge to the plain answer. */
  readonly hints: readonly string[];
}

/** A room's puzzle from the first clue to the keycard. Every part leads to the next, and what is solved stays solved. */
export class Trail {
  /** Which part comes next. */
  at = 0;

  /** Where any of it is, so a hidden safe or cat never ends up on top of it. */
  readonly spots: readonly Vec3[];

  constructor(readonly links: readonly Link[], private readonly heading = "") {
    this.spots = links.flatMap(({ usables = [], look }) => [...usables.map(({ spot }) => spot), ...(look ? [look.spot] : [])]);
  }

  /** Part `i` is solved. Solving a later one first counts for everything before it. */
  solve(i: number): void {
    this.at = Math.max(this.at, Math.min(this.links.length - 1, i + 1));
  }

  private get now(): Link {
    return this.links[this.at]!;
  }

  /** Nothing left but the last part, which is usually the keycard. */
  get done(): boolean {
    return this.at === this.links.length - 1;
  }

  get clue(): string {
    return this.now.clue;
  }

  get where(): string {
    return this.now.where;
  }

  get hints(): readonly string[] {
    return this.now.hints;
  }

  get step(): Usable | null {
    return this.now.step ?? null;
  }

  /** Does the rest of this part by itself. False if there is nothing left that a key could open. */
  unlock(player: Player): boolean {
    if (this.done) return false;
    const from = this.at;
    const { size, gravity } = player;
    const { needs = {} } = this.now;
    player.size = needs.size ?? size;
    player.gravity = needs.gravity ?? gravity;
    for (let i = 0; this.at === from && i < CONFIG.loop.mostSteps; i++) {
      if (this.step) this.step.use();
      else if (this.look) this.look.see();
      else break;
    }
    player.size = size;
    player.gravity = gravity;
    return this.at > from;
  }

  get look(): Link["look"] | null {
    return this.now.look ?? null;
  }

  /** Standing at a puzzle that has to be worked out on the spot. Only the one that comes next counts. */
  thinkingAt(x: number, z: number): boolean {
    const { calm, calmAt, usables = [], look } = this.now;
    if (!calm) return false;
    if (calmAt) return calmAt.some((spot) => Math.hypot(spot.x - x, spot.z - z) < calm);
    return [...usables.map(({ spot }) => spot), ...(look ? [look.spot] : [])].some((spot) => Math.hypot(spot.x - x, spot.z - z) < calm);
  }

  /** Everything that isn't behind them. Clever people may try a later lock early. */
  get usables(): readonly Usable[] {
    return [...new Set(this.links.slice(this.at).flatMap(({ usables = [], placed }, i) => (placed && i ? [] : usables)))];
  }

  get notebook(): Notebook {
    const lines = this.links.slice(0, this.at + 1).flatMap(({ note }) => (note ? [note] : []));
    return { heading: this.heading, lines, enough: this.done };
  }
}

/** Room to think. Whatever hunts you takes a break when a clue is solved, and is patient for a while with anyone standing at the next wall puzzle. */
export class Breather {
  /** Seconds left of the break. */
  left = 0;
  /** Seconds left to stand at the next wall puzzle. */
  private patience: number;
  private seen: number;

  constructor(private readonly ctx: FloorContext, private readonly trail: Trail, /** Said as a break begins. */ private readonly begins: string | (() => string), /** Said when standing around has lasted too long. */ private readonly ends: string, private readonly breaks: number = CONFIG.breather.seconds, /** How long it waits for someone who stands and thinks. */ private readonly waits: number = CONFIG.breather.patience) {
    this.seen = trail.at;
    this.patience = waits;
  }

  /** After a hit there is time to think again. */
  again(): void {
    this.patience = this.waits;
  }

  /** Call every frame. True while nothing may hunt. The last part is the way home, and there is no break from that. */
  update(dt: number): boolean {
    const { trail, ctx } = this;
    if (trail.at > this.seen) {
      this.seen = trail.at;
      this.patience = this.waits;
      this.left = trail.done ? 0 : this.breaks;
      if (this.left) ctx.say(typeof this.begins === "string" ? this.begins : this.begins());
    }
    if (this.left > 0) {
      this.left -= dt;
      return true;
    }
    if (this.patience <= 0 || !trail.thinkingAt(ctx.player.pos.x, ctx.player.pos.z)) return false;
    this.patience -= dt;
    if (this.patience <= 0) ctx.say(this.ends);
    return true;
  }
}

/** Several things, and the clue fits one of them. A wrong one costs time, and isn't offered again. */
export class PickOne {
  solved = false;
  /** Every one of them, tried or not. */
  readonly all: readonly Usable[];
  private readonly tried = new Set<number>();

  constructor(ctx: FloorContext, options: readonly { readonly spot: Vec3; readonly label: string }[], private readonly right: number, onRight: () => void, wrong: string, onWrong = (): void => {}) {
    this.all = options.map(({ spot, label }, i) => ({
      spot, label,
      use: () => {
        if (this.solved || this.tried.has(i)) return;
        if (i === right) {
          this.solved = true;
          ctx.sound.creak();
          onRight();
          return;
        }
        this.tried.add(i);
        ctx.mistake();
        ctx.say(wrong);
        onWrong();
      },
    }));
  }

  /** What is left to try. */
  get usables(): readonly Usable[] {
    return this.solved ? [] : this.all.filter((_, i) => !this.tried.has(i));
  }

  get step(): Usable | null {
    return this.solved ? null : this.all[this.right]!;
  }
}

/** Adds everything the game asks a floor about its puzzle, straight from the trail. */
export function follow<T extends object>(trail: Trail, floor: T): T & { readonly trail: Trail; readonly clue: string; readonly notebook: Notebook; readonly hints: readonly string[]; readonly usables: readonly Usable[]; nextStep(): Usable | null } {
  const get = <V>(read: () => V): PropertyDescriptor => ({ get: read, enumerable: true, configurable: true });
  return Object.defineProperties(floor, {
    trail: { value: trail, enumerable: true },
    clue: get(() => trail.clue),
    notebook: get(() => trail.notebook),
    hints: get(() => trail.hints),
    usables: get(() => trail.usables),
    nextStep: { value: () => trail.step, enumerable: true, writable: true },
  }) as ReturnType<typeof follow<T>>;
}
