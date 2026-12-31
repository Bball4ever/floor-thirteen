import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { FreeCamera } from "@babylonjs/core/Cameras/freeCamera";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Observable } from "@babylonjs/core/Misc/observable";
import { Scene } from "@babylonjs/core/scene";
import { SILENT, type GameSound } from "../../src/audio/sound";
import { CONFIG } from "../../src/config";
import { NavGrid } from "../../src/core/nav";
import { World } from "../../src/core/physics";
import { IDLE, Player, type Intent } from "../../src/core/player";
import type { RoofEscape } from "../../src/floors/escape";
import type { Machine } from "../../src/floors/machine";
import type { FloorDef } from "../../src/floors/types";
import type { StackedRule } from "../../src/rules/types";
import type { Difficulty } from "../../src/game/difficulty";
import { Game } from "../../src/game/game";
import type { PerkId } from "../../src/game/perks";
import type { SavedRun } from "../../src/game/saved-run";
import type { HudPort, HudState } from "../../src/ui/hud";

/** The real game, with no window, screen or speakers. */
export function makeGame(floors: readonly FloorDef[], options: { seed?: string; sound?: GameSound; aspect?: number; rules?: readonly StackedRule[]; ending?: FloorDef; lobby?: FloorDef; difficulty?: Difficulty; perks?: readonly PerkId[]; gifts?: readonly PerkId[] } = {}) {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  new FreeCamera("eyes", Vector3.Zero(), scene);
  const world = new World();
  const player = new Player();
  const pops: string[] = [];
  const lost: string[] = [];
  let won = 0;
  let escaped = 0;
  let hits = 0;
  const saves: SavedRun[] = [];
  let counted = 0;
  let practiced = 0;
  let hudState!: HudState;
  const hud: HudPort = { update: (state) => (hudState = state), pop: (text) => pops.push(text), blink: () => void hits++, reset() {} };
  const game = new Game({
    scene, world, player, hud, floors,
    sound: options.sound ?? SILENT,
    ending: options.ending && (() => options.ending!),
    lobby: options.lobby && (() => options.lobby!),
    difficulty: () => options.difficulty ?? "normal",
    onCheckedIn: () => practiced++,
    perks: () => options.perks ?? [],
    gifts: () => options.gifts ?? [],
    onCleared: () => counted++,
    aspect: () => options.aspect ?? 16 / 9,
    onLost: (floor) => lost.push(floor.id),
    onEscaped: () => escaped++,
    onWon: () => won++,
    onProgress: (save) => saves.push(save),
  });
  game.startRun(options.seed ?? "test");
  if (options.rules?.length) game.jumpTo(floors[0]!.id, options.rules);

  const run = (seconds: number, intent: Partial<Intent> = {}, interact = false, fps = 60, skip = false): void => {
    for (let i = 0; i < Math.round(seconds * fps); i++) {
      game.tick(1 / fps, { intent: { ...IDLE, ...intent }, interact, skip });
    }
  };
  /** Rides until the doors have just opened. */
  const open = (): void => {
    for (let i = 0; game.phase !== "floor"; i++) {
      if (i > 60 * 20) throw new Error(`The doors never opened (stuck in ${game.phase})`);
      run(1 / 60);
    }
  };
  /** Everything a floor could leave behind. */
  const census = () => ({
    meshes: scene.meshes.length,
    materials: scene.materials.length,
    textures: scene.textures.length,
    nodes: scene.transformNodes.length,
    geometries: scene.geometries.length,
    solids: world.solids.size,
    movers: world.movers.size,
    lights: scene.lights.length,
    observers: Object.values(scene).reduce(
      (sum: number, value) => sum + (value instanceof Observable ? value.observers.length : 0), 0),
  });
  return { hits: () => hits, game, player, world, scene, pops, saves, lost, won: () => won, escaped: () => escaped, counted: () => counted, practiced: () => practiced, run, open, census, hud: () => hudState };
}

export type Harness = ReturnType<typeof makeGame>;

export function turnTo(player: Player, x: number, y: number, z: number): void {
  const eye = player.eye();
  player.yaw = Math.atan2(x - eye.x, z - eye.z);
  player.pitch = -Math.atan2(y - eye.y, Math.hypot(x - eye.x, z - eye.z));
}

/**
 * Walks to the card and back by the shortest path around everything as it stands now.
 * Returns true if the floor was cleared.
 */
export function walkForCard(h: Harness, onDone: () => void = () => {}): boolean {
  const { game, player, world } = h;
  const grid = new NavGrid(game.instance.bounds, [...world.solids, ...world.movers], CONFIG.player.halfWidth + 0.05, game.instance.ground);
  const next = () => game.instance.nextStep?.() ?? null;
  const target = () => next()?.spot ?? game.cardSpot;
  let goal = target();
  const card = grid.fieldTo(goal.x, goal.z);
  const door = grid.fieldTo(0, 0.25);
  const cleared = game.cleared;
  while (game.phase === "floor") {
    const { x, z } = player.pos;
    const step = next();
    if (step ? game.canUse(step) : !game.hasCard && game.canTakeCard()) h.run(1 / 60, {}, true);
    // Some floors want more than one.
    if (!game.hasCard && target() !== goal) {
      goal = target();
      grid.fieldTo(goal.x, goal.z, card);
    }
    const home = game.hasCard && Math.abs(x) < 0.4 && z < 0.8;
    let to = home ? { x: 0, z: -2 } : z < 0.1 ? { x: 0, z: 0.75 } : grid.next(game.hasCard ? door : card, x, z);
    to ??= game.hasCard ? { x: 0, z: 0 } : goal;
    const near = !game.hasCard && Math.hypot(goal.x - x, goal.z - z) < 1.6;
    if (near) turnTo(player, goal.x, goal.y, goal.z);
    else turnTo(player, to.x, player.eye().y, to.z);
    h.run(1 / 60, { forward: 1 });
  }
  onDone();
  h.run(CONFIG.elevator.doorSeconds + 0.05);
  return game.cleared === cleared + 1;
}

/** Solves everything on the roof, without walking there. */
export function openGate(h: Harness): void {
  const { machine, escape } = h.game.instance as unknown as { machine: Machine; escape: RoofEscape };
  for (let i = 0; !machine.open; i++) {
    if (i > 2000) throw new Error(`Stuck on the roof at "${escape.trail.clue}"`);
    const { step, look } = escape.trail;
    if (step) step.use();
    else look?.see();
    h.run(1 / 60);
  }
  h.run(1.1);
}
