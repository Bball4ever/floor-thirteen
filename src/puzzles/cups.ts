import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import { CONFIG } from "../config";
import { pick, type Rng } from "../core/rng";
import { TextPanel } from "../core/text-panel";
import { shape } from "../floors/shapes";
import type { Puzzle } from "../floors/suite";
import type { FloorContext, Usable } from "../floors/types";

/** The top of the counter. */
const TOP = 1;

/** Two places whose cups trade. */
type Swap = readonly [number, number];

/** Trades, one after another. Never the same two twice in a row, which would look like nothing happened. */
export function makeSwaps(rng: Rng, places: number, many: number): Swap[] {
  const every = Array.from({ length: places }, (_, a) => Array.from({ length: places - a - 1 }, (_, i): Swap => [a, a + i + 1])).flat();
  const swaps: Swap[] = [];
  while (swaps.length < many) {
    const last = swaps.at(-1);
    swaps.push(pick(rng, every.filter((one) => one !== last)));
  }
  return swaps;
}

/** Where something ends up that starts at one place. */
export const follows = (from: number, swaps: readonly Swap[]): number => swaps.reduce((at, [a, b]) => (at === a ? b : at === b ? a : at), from);

type State = "wait" | "show" | "mix" | "pick" | "reveal";

/** A ball under one of several cups that trade places. The last round happens behind a curtain, and only a sign says how. */
export class Cups implements Puzzle {
  round = 0;
  state: State = "wait";
  done = false;
  /** Where the ball is now. */
  ball = 0;
  private time = 0;
  private swaps: Swap[] = [];
  private shuffled = 0;
  private lifted = -1;
  private right = false;
  /** Which cup stands at each place. */
  private standing: number[];
  private readonly cups: readonly Mesh[];
  private readonly prize: Mesh;
  private readonly curtain: Mesh;
  private readonly sign: TextPanel;
  private readonly all: readonly Usable[];

  constructor(private readonly ctx: FloorContext, private readonly z: number, /** Nobody starts before somebody is this far in. */ private readonly from: number) {
    const { scope } = ctx;
    const { places, apart } = CONFIG.suite.cups;
    const wide = (places * apart) / 2 + 0.2;
    shape(scope, "counter", { minX: -wide, maxX: wide, minY: 0, maxY: TOP, minZ: z - 0.45, maxZ: z + 0.75 }, "#a8442f");
    // Striped cloth down the front, and a number for every place.
    for (let i = 0; i < 16; i++) {
      const x = -wide + (i * wide) / 8;
      scope.detail({ minX: x, maxX: x + wide / 8, minY: 0.12, maxY: TOP - 0.3, minZ: z - 0.47, maxZ: z - 0.45 }, i % 2 ? "#fffaf0" : "#d8605a", 0.08);
    }
    this.standing = Array.from({ length: places }, (_, i) => i);
    this.standing.forEach((i) => new TextPanel(scope, "place", { width: 0.3, height: 0.24, size: 0.8, background: "#e8b04a", at: { x: this.x(i), y: TOP - 0.15, z: z - 0.48 }, facing: 0 }).set(String(i + 1), "#3a2a1c"));
    this.cups = this.standing.map((i) => scope.cluster("cup", { x: this.x(i), y: TOP, z }, () => {
      const at = { x: this.x(i), z };
      scope.round({ ...at, minY: TOP, maxY: TOP + 0.05, low: 0.25, high: 0.25 }, "#e8b04a", 0.15, 16);
      scope.round({ ...at, minY: TOP + 0.05, maxY: TOP + 0.44, low: 0.23, high: 0.16 }, "#4f86b8", 0.15, 16);
      scope.round({ ...at, minY: TOP + 0.24, maxY: TOP + 0.3, low: 0.2, high: 0.19 }, "#fffaf0", 0.15, 16);
    }));
    this.prize = scope.cluster("ball", { x: 0, y: TOP, z }, () => {
      for (const [minY, maxY, low, high] of [[0, 0.05, 0.05, 0.11], [0.05, 0.17, 0.11, 0.11], [0.17, 0.22, 0.11, 0.05]] as const) scope.round({ x: 0, z, minY: TOP + minY, maxY: TOP + maxY, low, high }, "#e8402f", 0.5, 12);
    });
    this.curtain = scope.cluster("curtain", { x: 0, y: TOP, z: z - 0.42 }, () => {
      for (let i = 0; i < 20; i++) {
        const x = -wide + (i * wide) / 10;
        scope.detail({ minX: x, maxX: x + wide / 10, minY: TOP, maxY: TOP + 0.62, minZ: z - (i % 2 ? 0.44 : 0.4), maxZ: z - 0.38 }, i % 2 ? "#8f2f2a" : "#b0413a", 0.1);
      }
    });
    for (const x of [-wide + 0.05, wide - 0.05]) scope.detail({ minX: x - 0.04, maxX: x + 0.04, minY: TOP, maxY: 2.75, minZ: z + 0.6, maxZ: z + 0.68 }, "#7a4a30");
    this.sign = new TextPanel(scope, "cups-sign", { width: wide * 2 - 0.3, height: 1.15, size: 0.125, background: "#fbf3dc", frame: "#d8605a", at: { x: 0, y: 2.18, z: z + 0.58 }, facing: 0 });
    this.all = this.standing.map((i) => ({ spot: { x: this.x(i), y: TOP + 0.25, z: z - 0.2 }, label: `Lift cup ${i + 1}`, use: () => this.lift(i) }));
    this.begin();
  }

  private x(place: number): number {
    const { places, apart } = CONFIG.suite.cups;
    return (place - (places - 1) / 2) * apart;
  }

  private get now() {
    return CONFIG.suite.cups.rounds[Math.min(this.round, CONFIG.suite.cups.rounds.length - 1)]!;
  }

  private get hidden(): boolean {
    return "hidden" in this.now;
  }

  private begin(): void {
    const { cups, swaps } = this.now;
    this.state = "wait";
    this.time = 0;
    this.shuffled = 0;
    this.lifted = -1;
    this.standing = this.cups.map((_, i) => i);
    this.cups.forEach((cup, i) => cup.setEnabled(i < cups));
    this.ball = Math.floor(this.ctx.riddleRng() * cups);
    this.swaps = makeSwaps(this.ctx.riddleRng, cups, swaps);
    this.sign.set(`ROUND ${this.round + 1}\n${this.hidden ? "Watch the ball. Then read." : "Keep your eye on the ball."}`, "#3a2a1c");
    this.draw();
  }

  private lift(place: number): void {
    if (this.state !== "pick") return;
    const { sound } = this.ctx;
    this.lifted = place;
    this.right = place === this.ball;
    this.state = "reveal";
    this.time = 0;
    if (this.right) return sound.pickup();
    sound.thud();
    this.ctx.say(`Only air. It was under cup ${this.ball + 1}. Round ${this.round + 1} starts again.`);
  }

  update(dt: number): void {
    const { wait, show, reveal, rounds } = CONFIG.suite.cups;
    const { x, z } = this.ctx.player.pos;
    if (this.done || (this.state === "wait" && (z < this.from || Math.abs(x) > 4.5))) return;
    this.time += dt;
    const next = (state: State): void => {
      this.state = state;
      this.time = 0;
    };
    if (this.state === "wait" && this.time > wait) next("show");
    else if (this.state === "show" && this.time > show) {
      next("mix");
      if (this.hidden) this.sign.set(`BEHIND THE CURTAIN\n${this.swaps.map(([a, b], i) => `${i ? "Then" : "First,"} the cups at ${a + 1} and ${b + 1} trade.`).join("\n")}`, "#3a2a1c");
    } else if (this.state === "mix" && this.time > this.now.seconds) {
      this.trade();
      this.ctx.sound.tick();
      if (this.shuffled === this.swaps.length) next("pick");
      else this.time = 0;
    } else if (this.state === "reveal" && this.time > reveal) {
      if (this.right) this.round++;
      if (this.round >= rounds.length) this.done = true;
      else this.begin();
    }
    this.draw();
  }

  private trade(): void {
    const [a, b] = this.swaps[this.shuffled++]!;
    [this.standing[a], this.standing[b]] = [this.standing[b]!, this.standing[a]!];
    this.ball = this.ball === a ? b : this.ball === b ? a : this.ball;
  }

  private draw(): void {
    const { lift, show, swing } = CONFIG.suite.cups;
    // Up while the ball is shown, and down again before anything moves.
    const up = this.state === "show" ? Math.sin(Math.min(1, this.time / show) * Math.PI) : 0;
    this.standing.forEach((cup, place) => this.cups[cup]!.position.set(this.x(place), TOP + (this.state === "reveal" && (place === this.lifted || place === this.ball) ? lift : place === this.ball ? up * lift : 0), this.z));
    if (this.state === "mix" && !this.hidden) {
      const [a, b] = this.swaps[this.shuffled]!;
      const t = Math.min(1, this.time / this.now.seconds);
      const [middle, half, angle] = [(this.x(a) + this.x(b)) / 2, (this.x(b) - this.x(a)) / 2, t * Math.PI];
      for (const [place, side] of [[a, -1], [b, 1]] as const) this.cups[this.standing[place]!]!.position.set(middle + side * half * Math.cos(angle), TOP, this.z + side * swing * Math.sin(angle));
    }
    this.curtain.setEnabled(this.hidden && (this.state === "mix" || this.state === "pick"));
    this.prize.position.x = this.x(this.ball);
    this.prize.setEnabled(this.state === "show" || this.state === "reveal");
  }

  get usables(): readonly Usable[] {
    return this.state === "pick" ? this.all.slice(0, this.now.cups) : [];
  }

  get step(): Usable | null {
    return this.state === "pick" ? this.all[this.ball]! : null;
  }

  skip(): void {
    this.done = true;
  }
}
