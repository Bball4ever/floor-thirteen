import { SILENT } from "../../src/audio/sound";
import { CONFIG } from "../../src/config";
import { NavGrid } from "../../src/core/nav";
import { sightBlocked } from "../../src/core/physics";
import { makeRng } from "../../src/core/rng";
import type { FloorDef } from "../../src/floors/types";
import { makeGame } from "./harness";
import { mayMisread, READS, Study } from "./reading";

export interface BotResult {
  cleared: boolean;
  hits: number;
  /** Hits taken while carrying the card home. */
  hitsGoingHome: number;
  secondsLeft: number;
}

export interface BotStyle {
  /** Goes straight to the card without having found it. */
  knowsSpot: boolean;
  /** Chance of turning around when it notices a warning. 0 never looks back. */
  looksBack: number;
  /** Carries the card home walking backward, so everything ahead stays in view. */
  backsOut?: boolean;
}

/** The clock the Department Store gets as one of the last two floors. */
const SECONDS = CONFIG.run.tiers.at(-1)!.seconds + CONFIG.mannequins.timeBonus;

const REACTION = 0.25;
const TURN_SPEED = 5;
const DT = 1 / 30;

/**
 * Plays one floor with a player's limits: it has to find the card, turns at a human speed,
 * reacts late, misses some warnings, and has a normal sprint bar.
 */
export function playFloor(floor: FloorDef, seed: string, style: BotStyle, spot?: number, seconds: number = SECONDS): BotResult {
  const rng = makeRng(`bot/${seed}`);
  let warning = { level: 0, pan: 0 };
  const h = makeGame([floor], { seed, sound: { ...SILENT, scrape: (level, pan) => (warning = { level, pan }) } });
  const { game, player, world } = h;
  if (spot !== undefined) game.cardSpot = game.instance.cardSpots[spot]!;
  h.open();
  game.timer.reset(seconds);

  mayMisread(h, makeRng(`misread/${seed}`));
  const study = new Study(h);
  const reads = game.instance.clue ? READS : 0;
  const { bounds, cardSpots } = game.instance;
  const unsearched = new Set(cardSpots);
  const heard: { level: number; pan: number }[] = [];
  let found = style.knowsSpot;
  let glance = { until: -1, yaw: 0 };
  let nextGlance = 0;
  let replanAt = 0;
  let grid!: NavGrid;
  let field!: Int16Array;
  let goal = cardSpots[0]!;
  let hitsGoingHome = 0;

  /** The next sign or thing to press, before the card. */
  const errand = () => (game.hasCard ? null : (study.goal ?? game.instance.nextStep?.()?.spot ?? null));

  for (let t = 0; game.phase === "floor"; t += DT) {
    const { x, z } = player.pos;
    const eye = player.eye();
    const inView = (p: { x: number; y: number; z: number }): boolean => {
      const angle = wrap(Math.atan2(p.x - x, p.z - z) - player.yaw);
      return Math.abs(angle) < 0.7 && Math.hypot(p.x - x, p.z - z) < 12 && !sightBlocked(eye, p, world);
    };
    if (inView(game.cardSpot)) found = true;
    for (const candidate of unsearched) if (candidate !== game.cardSpot && inView(candidate)) unsearched.delete(candidate);

    if (t >= replanAt) {
      replanAt = t + 0.3;
      grid = new NavGrid(bounds, [...world.solids, ...world.movers], CONFIG.player.halfWidth + 0.04);
      const chore = errand();
      if (chore) goal = chore;
      else if (game.hasCard) goal = { x: 0, y: 0, z: 0.25 };
      else if (found) goal = game.cardSpot;
      else goal = [...unsearched].sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0]!;
      field = grid.fieldTo(goal.x, goal.z);
    }

    let to = z < 0.1 ? { x: 0, z: 0.75 } : (grid.next(field, x, z) ?? goal);
    if (game.hasCard && Math.abs(x) < 0.4 && z < 0.9) to = { x: 0, z: -2 };
    const heading = Math.atan2(to.x - x, to.z - z);

    heard.push({ ...warning });
    const noticed = heard.length > REACTION / DT ? heard.shift()! : { level: 0, pan: 0 };
    if (noticed.level > 0.4 && t > nextGlance) {
      nextGlance = t + 1;
      if (rng() < style.looksBack) {
        const side = Math.asin(Math.max(-1, Math.min(1, noticed.pan)));
        glance = { until: t + 0.8, yaw: player.yaw + Math.PI - side };
      }
    }

    const aim = errand() ?? (found ? game.cardSpot : null);
    const nearCard = !game.hasCard && aim && Math.hypot(aim.x - x, aim.z - z) < 1.7;
    let wantYaw = nearCard ? Math.atan2(aim.x - x, aim.z - z) : heading;
    if (style.backsOut && game.hasCard) wantYaw = heading + Math.PI;
    if (t < glance.until) wantYaw = glance.yaw;
    const turn = TURN_SPEED * DT;
    player.yaw += Math.max(-turn, Math.min(turn, wrap(wantYaw - player.yaw)));
    player.pitch = nearCard ? Math.atan2(eye.y - aim.y, Math.hypot(aim.x - x, aim.z - z)) : 0;

    // Keeps walking the same way in the world while looking somewhere else.
    const relative = heading - player.yaw;
    const intent = { forward: Math.cos(relative), strafe: Math.sin(relative), sprint: true };
    const [carrying, before] = [game.hasCard, h.pops.length];
    const step = study.goal ? null : game.instance.nextStep?.();
    const still = study.reading(DT) || t < reads;
    h.run(DT, still ? {} : intent, step ? game.canUse(step) : game.canTakeCard(), 1 / DT);
    if (carrying) hitsGoingHome += h.pops.length - before;
  }
  const hits = h.pops.filter((pop) => pop === "-10").length;
  return { cleared: (game.phase as string) === "closing", hits, hitsGoingHome, secondsLeft: game.timer.left };
}

function wrap(angle: number): number {
  return Math.atan2(Math.sin(angle), Math.cos(angle));
}
