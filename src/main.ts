import "./style.css";
import { Engine } from "@babylonjs/core/Engines/engine";
import { HemisphericLight } from "@babylonjs/core/Lights/hemisphericLight";
import { Color3, Color4 } from "@babylonjs/core/Maths/math.color";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Scene } from "@babylonjs/core/scene";
import { Sound } from "./audio/sound";
import { CONFIG } from "./config";
import { makeEyes } from "./core/eyes";
import { Input } from "./core/input";
import { World } from "./core/physics";
import { Player } from "./core/player";
import { Quality } from "./core/quality";
import { SettingsStore, wantsReducedMotion } from "./core/settings";
import { newSeed } from "./core/rng";
import { FLOORS } from "./floors";
import { LOBBY, NIGHT_LOBBY } from "./floors/lobby";
import type { Portraits } from "./floors/portraits";
import { guestComes, TOTALS } from "./puzzles/story";
import { NIGHT_ROOF, ROOF } from "./floors/roof";
import { RULES } from "./rules";
import { FRESH, PERKS, ProgressStore, type PerkId } from "./game/perks";
import { Game } from "./game/game";
import { RunStore } from "./game/saved-run";
import { DebugMenu } from "./ui/debug";
import { Hud } from "./ui/hud";
import { byId, Shell, type Unfinished } from "./ui/shell";

document.documentElement.dataset.build = __BUILD_ID__;
const canvas = byId("view") as HTMLCanvasElement;
const engine = new Engine(canvas, true);
const scene = new Scene(engine);
scene.clearColor = Color4.FromHexString("#14110fff");
const light = new HemisphericLight("light", new Vector3(0.3, 1, -0.4), scene);
light.groundColor = Color3.FromHexString("#b3a999");
const camera = makeEyes(scene);

const params = new URLSearchParams(location.search);
/** A seed in the address replays the same run every time. */
const fixedSeed = params.get("seed");
const world = new World();
const player = new Player();
const settings = new SettingsStore();
const progress = new ProgressStore();
const runs = new RunStore();
const input = new Input();
const sound = new Sound();
const shell = new Shell(canvas, input, settings, progress, (running) => sound.setRunning(running), startRun, unfinished, () => {
  progress.reset();
  runs.clear();
});
const hud = new Hud();
settings.watch((value) => {
  input.apply(value);
  hud.apply(value);
  sound.setVolume(value.volume);
});
/** Perks unlocked this run, for the end screens. */
const unlockedNow: string[] = [];
const game = new Game({
  scene, world, player, sound,
  hud,
  floors: FLOORS,
  rules: RULES,
  aspect: () => engine.getAspectRatio(camera),
  keys: () => settings.value.keys,
  onLost: (floor) =>
    shell.show({
      title: "The doors closed",
      text: `${game.lostLine} Enjoy ${floor.name}.`,
      details: runDetails(),
      button: game.retryAt < game.cleared ? `Go back to floor ${game.retryAt + 1}` : "Try again",
      action: () => game.retry(),
      toTitle: "yes",
    }),
  // Leaving works once.
  ending: () => (progress.value.wins ? NIGHT_ROOF : ROOF),
  lobby: () => (progress.value.wins ? NIGHT_LOBBY : LOBBY),
  onCheckedIn: () => {
    if (!progress.value.practiced) game.announce("That was practice. This isn't.");
    progress.finishedPractice();
  },
  perks: () => progress.value.equipped,
  difficulty: () => progress.value.difficulty,
  onCleared: () => {
    const perk = progress.clearedFloor();
    if (!perk) return;
    unlockedNow.push(perk.name);
    game.announceNext(`New perk: ${perk.name}. Wear it next run.`);
  },
  // The run waiting behind the title screen isn't anyone's yet.
  onProgress: (run) => {
    if (!shell.running) return;
    runs.keep(run);
    // Starting over before that keeps them.
    if (run.cleared > 0) progress.useGifts();
  },
  gifts: () => progress.value.gifts,
  // Right away, so leaving during the last look can't lose it.
  onEscaped: () => {
    progress.won(game.instance.gifts);
    runs.clear();
  },
  onWon: () => {
    const { gifts = [] } = game.instance;
    shell.show({
      ...(game.instance.farewell ?? game.floor.farewell!),
      details: [...runDetails(), ["The manager", whoWasIt()], ["The last guest", guestComes(game.metGuest, game.finds) ? game.guest[0] + game.guest.slice(1).toLowerCase() : "Still up there"], ["Found", whatWasFound()], ...(gifts.length ? [["Free next run", perkNames(gifts)] as [string, string]] : [])],
      button: "Go again",
      action: () => startRun(),
      toTitle: "yes",
      perks: true,
    });
  },
});

// Leaving goes through a pause, so the clock is always saved as it was.
shell.onPause = () => game.remember();

/** How the last puzzle went. Never the answer, for anyone who wants to try again. */
function whoWasIt(): string {
  const { portraits } = game.instance as { portraits?: Portraits };
  if (!portraits?.found) return "Still a mystery";
  const { guesses } = portraits;
  return guesses === 1 ? "Named on the first try" : `Named in ${guesses} tries`;
}

/** Everything hidden, and how much of it this run turned up. */
function whatWasFound(): string {
  const { ink, panel, safe, cat, half } = game.finds;
  return `Pages ${ink} of ${TOTALS.ink}, panels ${panel} of ${TOTALS.panel}, safes ${safe} of ${TOTALS.safe}, cat ${cat} of ${TOTALS.cat}, half-done puzzles ${half} of ${TOTALS.half}`;
}

function runDetails(): [string, string][] {
  return [
    ["Floors cleared", `${game.done} of ${game.run.length}`],
    ...(unlockedNow.length ? [["New perks", unlockedNow.join(", ")] as [string, string]] : []),
    ["Difficulty", game.mode.name],
    ["Run seed", game.seed],
  ];
}

/** The run from last time, if there is one. */
function unfinished(): Unfinished | null {
  const run = runs.value;
  if (!run) return null;
  const place = run.cleared < run.floors.length ? `Floor ${run.cleared + 1}` : "The roof";
  const left = run.clock ? `, with ${Math.ceil(run.clock)} seconds on the clock` : run.roof?.solved ? ", and remembers what you solved" : "";
  return {
    text: `Welcome back. ${place} is still waiting${left}. (${CONFIG.difficulty[run.difficulty].name})`,
    resume: () => {
      unlockedNow.length = 0;
      if (game.resume(run)) return;
      runs.clear();
      game.announce("The building has been rearranged. You start over.");
    },
  };
}

const perkNames = (ids: readonly PerkId[]): string => PERKS.filter(({ id }) => ids.includes(id)).map(({ name }) => name).join(", ");

/** Every run starts in the lobby. */
function startRun(): void {
  unlockedNow.length = 0;
  game.startRun(fixedSeed || newSeed(), true);
  if (game.gifts.length) game.announce(`From the roof: ${perkNames(game.gifts)}.`);
}
startRun();
// The next run is already waiting behind the title screen. Erasing the save or picking another difficulty changes what it should be.
let saved = progress.value;
progress.watch((value) => {
  const before = saved;
  saved = value;
  const changed = value.difficulty !== before.difficulty || value.gifts.length < before.gifts.length || value === FRESH;
  if (changed && !shell.running) startRun();
});

const quality = new Quality((scale) => engine.setHardwareScalingLevel(scale));
let debug: DebugMenu | null = null;
if (params.get("debug") === "1") {
  debug = new DebugMenu(game, shell, FLOORS, RULES, () => {
    for (let i = 0; i < 10; i++) progress.clearedFloor();
  });
  Object.assign(window, { __game: { game, player, scene, engine, shell, sound, quality } });
}

let lastGravity = player.gravity;
let last = performance.now();
/** When the scene was last drawn. */
let drawn = 0;
engine.runRenderLoop(() => {
  const now = performance.now();
  if (shell.running) quality.frame((now - last) / 1000);
  else quality.forget();
  const dt = Math.min(CONFIG.loop.maxFrame, (now - last) / 1000);
  last = now;
  if (shell.running && dt > 0) {
    const look = input.takeLook();
    player.look(look.yaw, look.pitch);
    game.tick(dt, { intent: input.intent(), interact: input.take("interact"), skip: input.take("skip"), help: input.take("help"), master: input.take("master") });
  }
  const eye = player.eye();
  // Reduced motion skips the roll. The screen goes dark for the moment of the flip instead.
  const still = wantsReducedMotion(settings.value);
  if (still && player.gravity !== lastGravity) hud.blink();
  lastGravity = player.gravity;
  const tilt = still ? Number(player.gravity < 0) : player.tilt * player.tilt * (3 - 2 * player.tilt);
  camera.position.set(eye.x, eye.y + (still ? 0 : player.eyeLag), eye.z);
  camera.rotation.set(player.pitch, player.yaw, tilt * Math.PI);
  // Nothing may flicker with reduced motion on, so the light only drifts, unless it is what the floor is about.
  const change = CONFIG.badLights.calmChange * dt;
  light.intensity = still && !game.lightMatters ? light.intensity + Math.max(-change, Math.min(change, game.light - light.intensity)) : game.light;
  game.shine(light.intensity);
  // Nothing moves behind a menu, so it doesn't have to cost much.
  if (shell.running || now - drawn >= CONFIG.loop.idleSeconds * 1000) {
    drawn = now;
    scene.render();
  }
  debug?.update(engine.getFps(), now);
});
window.addEventListener("resize", () => {
  engine.resize();
  // That wipes the picture, so draw a new one right away.
  drawn = 0;
});
