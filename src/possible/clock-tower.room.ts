import { CONFIG } from "../config";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import { wallText } from "../floors/chambers";
import { beside, fixed, loose, onFar, onLeft, onRight, type WallAt } from "../floors/fixtures";
import type { FloorContext, Usable } from "../floors/types";
import { TOWER_RULES, towerBoard } from "../puzzles/boards";
import { shuffled } from "../puzzles/card-choice";
import { makeLevers, makeTime } from "../puzzles/truths";
import { WallGrid } from "../puzzles/wall-grid";
import { boardRoom, chamber, HALF, possibleRoom } from "./parts";

/** Clocks in a row, and levers that never move only one of them. */
function leverRoom(ctx: FloorContext, z: number) {
  const { scope, sound, riddleRng } = ctx;
  const { moves, start, pulls } = makeLevers(riddleRng, CONFIG.possible.clocks);
  const turns = [...start];
  const left = [...pulls];
  const apart = 0.95;
  const at = onLeft(-HALF, z, 2.1);
  const grid = new WallGrid(ctx, { at, columns: turns.length, rows: 1, cell: apart, start: turns, faces: [0, 1, 2, 3].map((turn) => ({ color: turn ? "#c9a878" : "#e8c860", glow: turn ? 0.1 : 0.4, mark: { hands: [turn * 3 || 12, 12] as const } })) });
  const usables = moves.map((some, i): Usable => {
    const place = beside(at, (i - (moves.length - 1) / 2) * apart, -0.95);
    fixed(scope, place, [-0.16, 0.16, -0.22, 0.22, 0, 0.04], "#6b4a30");
    const lever = loose(scope, place, [-0.04, 0.04, -0.02, 0.26, 0.05, 0.12], "#d9b05a", 0.2, "lever");
    // Under each lever: which clocks it moves.
    wallText(ctx, beside(place, 0, -0.38), turns.map((_, clock) => (some.includes(clock) ? "●" : "○")).join(""), 0.6, 0.2, 0.6);
    return {
      spot: beside(place, 0, 0.05, 0.1), label: "Pull this lever",
      use() {
        for (const clock of some) {
          turns[clock] = (turns[clock]! + 1) % 4;
          grid.show(clock, turns[clock]!);
        }
        left[i] = (left[i]! + 3) % 4;
        lever.position.y = beside(place, 0, 0.12).y - (left[i]! % 2) * 0.12;
        sound.creak();
      },
    };
  });
  return {
    usables,
    get done() { return turns.every((turn) => turn === 0); },
    get step() { return usables[left.findIndex((n) => n > 0)] ?? null; },
  };
}

/** One big clock, two hands to push, and a bell to ask with. */
function bigClock(ctx: FloorContext, at: WallAt, wanted: { short: number; long: number }) {
  const { scope, sound } = ctx;
  let done = false;
  fixed(scope, at, [-1.02, 1.02, -1.02, 1.02, 0, 0.03], "#6b4a30");
  fixed(scope, at, [-0.96, 0.96, -0.96, 0.96, 0.03, 0.04], "#fbf3dc", 0.25);
  for (let i = 1; i <= 12; i++) {
    const angle = (i * Math.PI) / 6;
    wallText(ctx, beside(at, Math.sin(angle) * 0.8, Math.cos(angle) * 0.8, 0.03), String(i), 0.24, 0.22, 0.75);
  }
  const hand = (long: number, wide: number, color: string, out: number): ((to: number) => void) => {
    const mesh: Mesh = loose(scope, at, [-wide, wide, -long / 2, long / 2, out, out + 0.02], color, 0.1, "hand");
    const [x, y] = [mesh.position.x, mesh.position.y];
    return (to) => {
      const angle = (to * Math.PI) / 6;
      mesh.position.x = x + (Math.sin(angle) * long) / 2;
      mesh.position.y = y + (Math.cos(angle) * long) / 2;
      mesh.rotation.z = -angle;
    };
  };
  const time = { short: 12, long: 12 };
  const show = { short: hand(0.42, 0.05, "#3a2a1c", 0.08), long: hand(0.62, 0.028, "#b0413a", 0.11) };
  show.short(12);
  show.long(12);
  const push = (which: "short" | "long", right: number, label: string): Usable => {
    const place = beside(at, right, -0.65);
    fixed(scope, place, [-0.14, 0.14, -0.14, 0.14, 0, 0.08], which === "short" ? "#3a2a1c" : "#b0413a", 0.1);
    return {
      spot: beside(place, 0, 0, 0.1), label,
      use() {
        time[which] = (time[which] % 12) + 1;
        show[which](time[which]);
        sound.tick();
      },
    };
  };
  const bellAt = beside(at, 1.35, 0.1);
  fixed(scope, bellAt, [-0.14, 0.14, -0.12, 0.14, 0, 0.16], "#d9b05a", 0.3);
  const right = (): boolean => time.short === wanted.short && time.long === wanted.long;
  const bell: Usable = {
    spot: beside(bellAt, 0, 0, 0.18), label: "Ring the bell",
    use() {
      if (right()) return void (done = true);
      sound.thud();
      ctx.say("The bell only clears its throat. That isn't the time.");
    },
  };
  const usables = [push("short", -1.35, "Push the short hand"), push("long", 1.35, "Push the long hand"), bell];
  return {
    usables,
    get done() { return done; },
    get step() { return done ? null : time.short !== wanted.short ? usables[0]! : time.long !== wanted.long ? usables[1]! : bell; },
  };
}

export default possibleRoom({
  id: "clock-tower", number: 8, name: "Clock Tower", accent: "#d9b05a",
  riddle: "It's always almost time.\nNobody says for what.",
  look: { floor: "#6d5842", wall: "#a89476", ceiling: "#cbbd9f", trim: "#7d5f3c", wood: "#5f4630", ground: "planks" },
  many: 3, deep: 7, finish: "Right on time. Take the card, before it's late.", locked: "Locked. It's not time yet.",
  rooms(ctx, middle, end) {
    const { scope, riddleRng } = ctx;
    // Gears as big as doors, on the walls nobody needs.
    const gear = (at: WallAt, size: number, color: string): void => {
      for (const [w, h] of [[1, 0.42], [0.42, 1], [0.78, 0.78]] as const) fixed(scope, at, [-w * size, w * size, -h * size, h * size, 0, 0.05], color, 0.08);
      fixed(scope, at, [-0.3 * size, 0.3 * size, -0.3 * size, 0.3 * size, 0.05, 0.08], "#5f4630");
      fixed(scope, at, [-0.1 * size, 0.1 * size, -0.1 * size, 0.1 * size, 0.08, 0.12], "#e8c860", 0.3);
    };
    gear(onRight(HALF, middle(2) - 1.6, 1.4), 1, "#b98a4a");
    gear(onRight(HALF, middle(2) + 0.35, 1.95), 0.7, "#8f8a7c");
    gear(onRight(HALF, middle(2) + 1.9, 1.3), 0.85, "#a8713e");
    gear(onLeft(-HALF, middle(2) - 1, 1.6), 0.95, "#a8713e");
    gear(onLeft(-HALF, middle(2) + 0.9, 1.2), 0.75, "#b98a4a");
    const levers = chamber(leverRoom(ctx, middle(0)), {
      title: "Four clocks", clue: "Every clock here should strike noon. No lever minds its own business.",
      heading: "Written on the machine:", lines: ["Each pull moves its clocks a quarter turn.", "Under each lever are four dots, one for each clock.", "A full dot moves. An empty one doesn't."], after: "Twelve, twelve, twelve, twelve. The wall drops, right on time.",
    });
    const town = boardRoom(ctx, middle(1), (rng) => towerBoard(rng, 4), (rng) => towerBoard(rng, 3), TOWER_RULES, {
      title: "The view", clue: "A tower only counts if somebody can see it.", after: "What a view. The wall ducks, so you can see it.",
    }, 0.4);
    const { time, lines } = makeTime(riddleRng, CONFIG.possible.timeNotes);
    const hung = shuffled(riddleRng, lines.map((_, i) => i)).slice(0, 2);
    [onRight(HALF, middle(0), 1.6), onLeft(-HALF, middle(1) + 2.4, 1.6)].forEach((at, i) => wallText(ctx, at, `It stopped on a day like this.\n${lines[hung[i]!]}`, 1.7, 0.8, 0.16));
    // To the left of the card, so nobody has to lean over the counter.
    const clock = chamber(bigClock(ctx, onFar(-2.7, end, 1.6), time), {
      title: "The big clock", clue: "It stopped once, and everybody remembers something about when.", heading: "Set it to when it stopped, and ring the bell:",
      lines: [...lines.filter((_, i) => !hung.includes(i)), "Two people wrote theirs on the walls behind you."], after: "The bell rings once. Somewhere, somebody is late.",
    });
    return [levers, town, clock];
  },
});
