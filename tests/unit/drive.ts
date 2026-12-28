import { CONFIG } from "../../src/config";
import { NavGrid } from "../../src/core/nav";
import { makeRng, type Rng } from "../../src/core/rng";
import type { FloorDef, FloorInstance } from "../../src/floors/types";
import type { StackedRule } from "../../src/rules/types";
import { makeGame, turnTo, type Harness } from "./harness";
import { mayMisread, READS, Study } from "./reading";
import { watchFor, withInstincts } from "./instincts";

/** What a bot decides to do next. */
export interface Plan {
  /** Where to head. Left out: the card, then the elevator. */
  goal?: { x: number; z: number };
  /** Places it refuses to walk. */
  avoid?: (x: number, z: number) => boolean;
  /** Stand still. */
  wait?: boolean;
  sprint?: boolean;
  jump?: boolean;
  /** Doesn't notice holes in the floor. */
  blind?: boolean;
  /** Solids it doesn't need to walk around right now. */
  through?: Iterable<object>;
  /** Stands still when everywhere it could go is a place to avoid. */
  patient?: boolean;
  /** Doesn't look out for mannequins or copies. */
  oblivious?: boolean;
  /** Looks this far to one side of where it walks, in radians. Pi is backward. */
  turn?: number;
  /** Looks up (below 0) or down. */
  pitch?: number;
}

export interface Drive<T extends FloorInstance> {
  h: Harness;
  floor: T;
  rng: Rng;
  time: number;
}

export interface Result {
  cleared: boolean;
  hits: number;
  mistakes: number;
  secondsLeft: number;
  /** Seconds played before the floor ended. */
  took: number;
}

/** Anything a test wants on top of the floor itself. */
export interface Extra {
  rules?: readonly StackedRule[];
  seconds?: number;
}

const DT = 1 / 30;
/** Every decision is acted on this much later, like a person's would be. */
const THINK = 0.25;

/** Plays one floor from the doors opening until it ends, with a brain that sees the floor's own state. */
export function drive<T extends FloorInstance>(
  floor: FloorDef,
  options: { seed: string; seconds: number; spot?: number; rules?: readonly StackedRule[] },
  makeBrain: (drive: Drive<T>) => () => Plan,
): Result {
  const h = makeGame([floor], { seed: options.seed, rules: options.rules });
  const { game, player, world } = h;
  if (options.spot !== undefined) game.cardSpot = game.instance.cardSpots[options.spot]!;
  h.open();
  game.timer.reset(options.seconds);
  const state: Drive<T> = { h, floor: game.instance as T, rng: makeRng(`drive/${options.seed}`), time: 0 };
  const misread = mayMisread(h, makeRng(`misread/${options.seed}`));
  const study = new Study(h);
  const reads = game.instance.clue ? READS : 0;
  const brain = makeBrain(state);
  let coming = brain();
  let plan: Plan = { wait: true };
  let grid!: NavGrid;
  let field!: Int16Array;
  let goal = { x: 0, z: 0 };
  let thinkAt = 0;

  while (game.phase === "floor") {
    const { x, z } = player.pos;
    // Whatever has to be pressed comes before the card.
    const step = game.instance.nextStep?.() ?? null;
    const sign = game.hasCard ? null : study.goal;
    // Anyone busy getting away has no time to read.
    const reading = !!sign && !plan.goal && study.reading(DT);
    const aim = sign ?? step?.spot ?? game.cardSpot;
    if (state.time >= thinkAt) {
      thinkAt = state.time + THINK;
      plan = coming;
      coming = brain();
      if (!coming.oblivious) coming = withInstincts(h, coming);
      const skip = new Set(plan.through);
      const solids = [...world.solids, ...world.movers].filter((solid) => !skip.has(solid));
      const avoid = plan.avoid ?? (() => false);
      grid = new NavGrid(game.instance.bounds, solids, CONFIG.player.halfWidth + 0.05, (cx, cz) => !avoid(cx, cz) && (plan.blind || (game.instance.ground?.(cx, cz) ?? true)));
      goal = plan.goal ?? (game.hasCard ? { x: 0, z: 0.25 } : aim);
      field = grid.fieldTo(goal.x, goal.z);
    }
    let to = z < 0.1 ? { x: 0, z: 0.75 } : (grid.next(field, x, z) ?? goal);
    if (game.hasCard && !plan.goal && Math.abs(x) < 0.4 && z < 0.9) to = { x: 0, z: -2 };
    const near = !game.hasCard && Math.hypot(aim.x - x, aim.z - z) < 1.7;
    const heading = Math.atan2(to.x - x, to.z - z);
    if (near) turnTo(player, aim.x, aim.y, aim.z);
    else [player.yaw, player.pitch] = [plan.turn !== undefined ? heading + plan.turn : ((plan.oblivious ? null : watchFor(h, heading)) ?? heading), plan.pitch ?? 0];
    const relative = heading - player.yaw;
    // Boxed in by places it refuses to go: better to stand than to walk into one.
    const cutOff = plan.patient && plan.avoid && z > 0.5 && field[grid.cell(x, z)] === -1 && !plan.avoid(x, z);
    const still = state.time < reads || reading || plan.wait || cutOff || (Math.hypot(to.x - x, to.z - z) < 0.15 && to === goal);
    h.run(
      DT,
      still ? {} : { forward: Math.cos(relative), strafe: Math.sin(relative) * player.gravity, sprint: plan.sprint ?? false, jump: plan.jump ?? false },
      !sign && (step ? game.canUse(step) : game.canTakeCard()),
      1 / DT,
    );
    state.time += DT;
  }
  return {
    cleared: (game.phase as string) === "closing",
    hits: h.pops.filter((pop) => pop === `-${CONFIG.floor.hitCost}`).length,
    mistakes: h.pops.filter((pop) => pop === `-${CONFIG.floor.mistakeCost}`).length - misread,
    secondsLeft: game.timer.left,
    took: state.time,
  };
}

/** Plays one card spot many times and adds it up. */
export function tally(runs: number, spot: number, play: (seed: string, spot: number) => Result) {
  const all = Array.from({ length: runs }, (_, i) => play(`${spot}-${i}`, spot));
  const share = (test: (result: Result) => boolean): number => all.filter(test).length / runs;
  const wins = all.filter((r) => r.cleared);
  return {
    cleared: share((r) => r.cleared),
    unhurt: share((r) => r.cleared && r.hits === 0),
    hits: all.reduce((sum, r) => sum + r.hits, 0) / runs,
    mistakes: all.reduce((sum, r) => sum + r.mistakes, 0) / runs,
    took: wins.reduce((sum, r) => sum + r.took, 0) / Math.max(1, wins.length),
  };
}

/** Plays every card spot with several seeds and adds it all up. */
export function sweepSpots(count: number, runs: number, play: (seed: string, spot: number) => Result) {
  const all: Result[] = [];
  for (let spot = 0; spot < count; spot++) for (let i = 0; i < runs; i++) all.push(play(`${spot}-${i}`, spot));
  const share = (test: (result: Result) => boolean): number => all.filter(test).length / all.length;
  return {
    cleared: share((r) => r.cleared),
    unhurt: share((r) => r.cleared && r.hits === 0),
    hits: all.reduce((sum, r) => sum + r.hits, 0) / all.length,
    took: all.filter((r) => r.cleared).reduce((sum, r) => sum + r.took, 0) / Math.max(1, all.filter((r) => r.cleared).length),
  };
}
