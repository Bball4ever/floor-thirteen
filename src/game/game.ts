import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Scene } from "@babylonjs/core/scene";
import type { GameSound } from "../audio/sound";
import { CONFIG } from "../config";
import { sightBlocked, type Vec3, type World } from "../core/physics";
import type { Intent, Player } from "../core/player";
import { makeRng, pick, type Rng } from "../core/rng";
import { Scope } from "../core/scope";
import { ACTIONS, keyLabel, type Keys } from "../core/settings";
import type { Decoy, FloorContext, FloorDef, FloorInstance, Notebook, Usable } from "../floors/types";
import { hidingOn, TOTALS, type Finds, type Hiding } from "../puzzles/story";
import { findWallSpots, Secrets } from "../floors/secrets";
import { BETWEEN } from "../floors/between";
import { makeGuest } from "../puzzles/between";
import { makeHatches, spareKeepsakes } from "../puzzles/hatches";
import { makeKeepsakes, withArticle, type Keepsake } from "../puzzles/keepsakes";
import { makeMystery, type Mystery } from "../puzzles/manager";
import type { LiveRule, StackedRule } from "../rules/types";
import type { HudPort, HudState } from "../ui/hud";
import type { Difficulty, Mode } from "./difficulty";
import { Cabin } from "./cabin";
import { FrontDesk, type DeskState } from "./front-desk";
import { Elevator } from "./elevator";
import type { PerkId } from "./perks";
import { LiftLights } from "./lift-lights";
import { SKIP_PROMPT, TAKE_PROMPT, WAIT_PROMPT } from "./prompts";
import { planRun, riddleText, secondsAt, type Stop } from "./run";
import type { SavedRun } from "./saved-run";
import { FloorTimer } from "./timer";

/** ride: doors shut between floors. lost: the doors closed without you. won: the last floor is cleared. */
export type Phase = "ride" | "opening" | "floor" | "closing" | "lost" | "won";

/** Shown on the elevator sign between floors. */
/** On the small brass plate. */
export const PLAQUES = [
  "Inspected daily.\nBy whom, we aren't sure.",
  "Maximum: 8 guests.\nMinimum: also 8.",
  "In case of fire,\ntell the fire.",
  "Close-door button.\nDecorative.",
  "This plaque replaces\nthe last plaque.",
  "Made in this building.\nBy this building.",
  "Do not lean.\nIt leans back.",
  "Music by request.\nNot your request.",
  "Next inspection:\nyesterday.",
  "Somebody scratched:\ncount the floors.",
  "Please hold the rail.\nIt gets nervous.",
  "The cat rides free.",
  "Nearly there.\nNearly where?",
  "Thank you\nfor pressing our buttons.",
];

/** On the way to Floor 13, about the two who only live there. */
export const LAST_RIDE = "The staff on 13 are shy.\nThe reader isn't.";
export const RIDE_LINES = [
  "Thank you for riding.\nPlease keep riding.",
  "Your floor is ready.\nIt has been ready for some time.",
  "Management apologizes for the last floor.",
  "Lost items are kept.\nLost guests are also kept.",
  "Capacity: 8 persons.\nCurrently: 1. Probably.",
  "The stairs are closed.\nThe stairs were never open.",
  "Breakfast is served on 7.\nPlease don't ask what.",
  "One floor saves energy.\nIt's saving it for something.",
  "Employees of the month:\nyou, and you.",
  "Be yourself.\nSomebody has to be.",
  "We cut the budget in half.\nThen we did it again.",
  "Last one out,\ndon't bother with the lights.",
  "Free coffee on 8.\nFor now.",
  "Thank you for your patience.\nWe're keeping it.",
  "Checkout is at eleven.\nIt's always ten.",
  "Room service is on its way.\nIt's walking slowly.",
  "Our guests never complain.\nAnymore.",
  "Please rate your stay.\nWe already did.",
  "You're doing wonderfully.\nEveryone's watching.",
];

/** What the building says when the doors close without you. */
export const LOST_LINES = [
  "They waited as long as they could.",
  "The elevator says sorry. It isn't.",
  "Housekeeping has been told to expect you.",
  "We've put your name on a door.",
  "Your shoes made it, too. How nice.",
  "Good news: a room just opened up.",
];

export interface GameParts {
  scene: Scene;
  world: World;
  player: Player;
  hud: HudPort;
  sound: GameSound;
  floors: readonly FloorDef[];
  rules?: readonly StackedRule[];
  /** Where the elevator goes once every floor is cleared. Left out, the run just ends. */
  ending?: () => FloorDef;
  /** Where a run starts. Without one, it starts on the way to the first floor. */
  lobby?: () => FloorDef;
  /** Width of the view divided by its height. */
  aspect: () => number;
  /** What the player has set the keys to. */
  keys?: () => Keys;
  onLost?: (floor: FloorDef) => void;
  /** The player got out. The end screen is still a moment away. */
  onEscaped?: () => void;
  /** Time for the end screen. */
  onWon?: () => void;
  /** A floor was really cleared, not skipped or jumped to. */
  onCleared?: () => void;
  /** The player found the keycard in the lobby and rode up. */
  onCheckedIn?: () => void;
  /** What the player is wearing. Only changes between runs. */
  perks?: () => readonly PerkId[];
  /** Perks the last lobby gave, for the next run only. */
  gifts?: () => readonly PerkId[];
  /** Read when a run starts, and kept until it ends. */
  difficulty?: () => Difficulty;
  /** The run got somewhere worth remembering. */
  onProgress?: (run: SavedRun) => void;
}

type Card = Game["cards"][number];

export interface Controls {
  intent: Intent;
  interact: boolean;
  /** The key for the perk that skips a floor. */
  skip?: boolean;
  /** The key that asks for a hint. */
  help?: boolean;
  /** The key that uses the Master key. */
  master?: boolean;
}

export class Game {
  readonly timer = new FloorTimer();
  readonly elevator: Elevator;
  phase: Phase = "ride";
  floor!: FloorDef;
  instance!: FloorInstance;
  /** The rules added on top of this floor, running. */
  live: LiveRule[] = [];
  /** Written under the riddle and the clue: added rules, or whatever the floor hints at. */
  private extra: string[] = [];
  /** Every real keycard on this floor. Most floors have one. */
  cards: { spot: Vec3; mesh: Mesh; taken: boolean }[] = [];
  /** The ones the player has, in the order they were found. */
  private held: Card[] = [];
  seed = "";
  /** Floors cleared this run. */
  cleared = 0;
  run: Stop[] = [];
  /** How hard this run is. */
  mode: Mode = CONFIG.difficulty.normal;
  /** Floors lost so far this run. */
  losses = 0;
  /** Still in the lobby. The run itself hasn't started. */
  inLobby = false;
  private difficulty: Difficulty = "normal";
  /** Debug: this run has had floors added, so it can't be planned again from its seed. */
  private altered = false;
  /** Debug: the current stop was added by a jump. */
  private jumped = false;
  /** Once-a-run perks that are already spent. */
  private readonly spent = new Set<PerkId>();
  /** Perks from the last lobby, for this run only. */
  gifts: readonly PerkId[] = [];
  private skipping = false;
  /** Who runs the building this time. */
  mystery!: Mystery;
  /** What each floor of this run leaves you with, whether or not you have it yet. */
  keepsakes: readonly Keepsake[] = [];
  cabin!: Cabin;
  /** What the last guest hid on this floor, and on which floors it has been found. */
  private secrets: Secrets | null = null;
  private found = new Set<string>();
  /** What the last guest was called. */
  guest = "";
  /** On the floor between, instead of the next one. */
  private detour = false;
  /** Seconds won on this ride. A visit to the floor between doesn't lose them. */
  private banked = 0;
  /** What was left on the clock when a run was put away. It counts until the doors open again. */
  private carried: number | null = null;
  /** How often this floor gave time for getting somewhere, and how often it already had when the run was put away. */
  private bonuses = 0;
  private bonusesPaid = 0;
  /** Wrong cards taken on this floor. */
  private fakes = 0;
  /** Has been all the way through the floor between, this run. */
  metGuest = false;
  /** What is left of the Master key, this run. */
  masterKey = 0;
  /** The Master key is at work, and it never costs time. */
  private unlocking = false;
  /** Seconds left to press the same key again and really leave. */
  private leaving = 0;
  /** The lights to work on in the elevator, on some rides. */
  lift: LiftLights | null = null;
  readonly desk = new FrontDesk();
  private scope: Scope | null = null;
  private phaseTime = 0;
  /** Meters walked since the last footstep. */
  private walked = 0;
  /** Seconds since the player's feet were on something. */
  private airborne = 0;
  private protection = 0;
  /** After grabbing a fake, the next grab has to wait this long. */
  private grabWait = 0;
  private readonly warning = { level: 0, pan: 0, alert: 0 };
  private line = { text: "", left: 0 };
  /** Waits for that one to be read. */
  private nextLine = "";
  private meter: { label: string; value: number } | null = null;
  /** Brightness the current floor asked for. */
  light = 1;
  /** True when the light is part of the floor's rule, not just a flicker. */
  lightMatters = false;

  constructor(private readonly parts: GameParts) {
    this.elevator = new Elevator(new Scope(parts.scene, parts.world));
  }

  /** True once every keycard this floor needs has been found. */
  get hasCard(): boolean {
    return this.cards.length > 0 && this.cards.every((card) => card.taken);
  }

  /** Where the next keycard to find is. */
  get cardSpot(): Vec3 {
    return (this.cards.find((card) => !card.taken) ?? this.cards[0])!.spot;
  }

  set cardSpot(spot: Vec3) {
    (this.cards.find((card) => !card.taken) ?? this.cards[0])!.spot = spot;
    this.instance.cardPlaced?.(spot);
  }

  /** What the elevator and the screen say about this floor. */
  get riddle(): string {
    return riddleText(this.floor.riddle, this.instance?.clue, this.extra);
  }

  /** What the elevator is stopping at now. After the last floor, that's the way out. */
  private get stop(): Stop {
    if (this.inLobby) return { floor: this.parts.lobby!(), seconds: 0, rules: [] };
    if (this.detour) return { floor: BETWEEN, seconds: 0, rules: [] };
    return this.run[this.cleared] ?? { floor: this.parts.ending!(), seconds: 0, rules: [] };
  }

  /** Starts in the lobby, unless asked to go straight up. */
  startRun(seed: string, lobby = false): void {
    this.plan(seed, this.parts.difficulty?.() ?? "normal");
    this.inLobby = lobby && !!this.parts.lobby;
    this.board();
    if (!this.inLobby) return this.parts.player.place(0, 0, -1.6, 0);
    // In through the front doors, with the elevator already waiting.
    this.enter("floor");
    this.elevator.setOpen(1);
    this.parts.player.place(0, 0, CONFIG.lobby.start, Math.PI);
    this.show();
  }

  /** Goes back to a run from another visit, at the start of the floor it had reached. False if it can't be the same run anymore. */
  resume(saved: SavedRun): boolean {
    this.plan(saved.seed, saved.difficulty);
    this.gifts = saved.gifts;
    this.cabin.restore(saved.opened);
    this.found = new Set(saved.found);
    this.metGuest = saved.metGuest;
    this.masterKey = saved.masterKey;
    this.carried = saved.clock ?? null;
    this.bonusesPaid = saved.bonuses ?? 0;
    const same = this.run.length === saved.floors.length && this.run.every(({ floor }, i) => floor.id === saved.floors[i]);
    if (!same) {
      this.startRun(saved.seed);
      return false;
    }
    this.cleared = saved.cleared;
    this.losses = saved.losses;
    for (const at of saved.skipped) this.run[at]!.skipped = true;
    for (const perk of saved.spent) this.spent.add(perk);
    this.board();
    this.parts.player.place(0, 0, -1.6, 0);
    if (saved.roof && this.floor.peaceful && this.instance.restore) {
      this.instance.restore(saved.roof);
      // Nobody has to hear or read all of that again.
      this.parts.sound.silence();
      this.line.left = 0;
      this.remember();
    }
    return true;
  }

  /** Where this run would pick up if the page closed now. */
  get saved(): SavedRun {
    const lost = this.phase === "lost";
    const playing = this.phase === "floor" || this.phase === "closing";
    const clock = this.carried ?? (playing && !this.clockless ? this.timer.left : 0);
    return {
      seed: this.seed,
      difficulty: this.difficulty,
      cleared: lost ? this.retryAt : this.cleared,
      losses: this.losses + Number(lost),
      skipped: this.run.flatMap((stop, at) => (stop.skipped ? [at] : [])),
      // Doors still closing on a floor to skip: it isn't skipped yet.
      spent: [...this.spent].filter((perk) => !(this.skipping && perk === "wrong-floor")),
      gifts: [...this.gifts],
      opened: this.cabin.opened,
      found: [...this.found],
      metGuest: this.metGuest,
      masterKey: this.masterKey,
      floors: this.run.map(({ floor }) => floor.id),
      ...(clock > 0 ? { clock, bonuses: Math.max(this.bonuses, this.bonusesPaid) } : {}),
      ...(this.floor.peaceful && this.instance.progress ? { roof: { solved: this.instance.progress.solved, named: [...this.instance.progress.named] } } : {}),
    };
  }

  private placeSaved = 0;

  /** Changes whenever something worth saving is solved in a peaceful place. */
  private get placeAt(): number {
    const { solved = 0, named = [] } = this.instance?.progress ?? {};
    return solved + named.length;
  }

  /** Saves how far the run is. Once it's won, there is nothing to go back to. */
  remember(): void {
    this.placeSaved = this.placeAt;
    if (!this.inLobby && !this.altered && this.phase !== "won") this.parts.onProgress?.(this.saved);
  }

  private plan(seed: string, difficulty: Difficulty): void {
    this.seed = seed;
    this.inLobby = this.altered = false;
    this.cleared = this.losses = 0;
    this.difficulty = difficulty;
    this.mode = CONFIG.difficulty[difficulty];
    this.run = planRun(seed, this.parts.floors, this.mode);
    this.mystery = makeMystery(makeRng(`${seed}/manager`), this.run.filter(({ floor }) => !floor.final).length);
    this.keepsakes = makeKeepsakes(makeRng(`${seed}/keepsakes`), this.run.map(({ floor }) => floor));
    this.cabin?.dispose();
    this.cabin = new Cabin({
      scope: new Scope(this.parts.scene, this.parts.world),
      player: this.parts.player,
      sound: this.parts.sound,
      keepsakes: this.keepsakes,
      hatches: makeHatches(makeRng(`${seed}/hatches`), this.keepsakes),
      onOpened: () => this.remember(),
      say: (text) => this.announce(text),
      offer: () => (this.detour ? (this.phase === "floor" ? "Leave this floor" : "") : this.phase === "ride" && !this.metGuest && !this.inLobby ? "Press 9½" : ""),
      onButton: () => {
        if (this.detour) return this.leave("closing");
        this.detour = true;
        this.board();
        this.announce("There's no clock on this one. You can leave whenever you like.");
      },
      onUse: () => {
        if (this.phase === "ride") this.phaseTime = Math.min(this.phaseTime, CONFIG.elevator.rideSeconds - CONFIG.elevator.patience);
      },
    });
    this.jumped = false;
    this.found.clear();
    this.detour = this.metGuest = false;
    this.banked = 0;
    this.carried = null;
    this.masterKey = 0;
    this.guest = makeGuest(makeRng(`${seed}/guest`));
    this.spent.clear();
    this.gifts = this.parts.gifts?.() ?? [];
  }

  /** Where the run picks up after losing: one floor back, except on Easy. */
  get retryAt(): number {
    if (this.jumped) return this.cleared;
    let at = this.cleared;
    // A skipped floor stays skipped, so go back past it.
    for (let back = this.mode.floorsBack; back > 0; back--) {
      let before = at - 1;
      while (this.run[before]?.skipped) before--;
      if (before >= 0) at = before;
    }
    return at;
  }

  /** Floors behind the player that they really cleared. */
  get done(): number {
    return this.run.slice(0, this.cleared).filter((stop) => !stop.skipped).length;
  }

  private wears(perk: PerkId): boolean {
    return this.gifts.includes(perk) || (this.parts.perks?.().includes(perk) ?? false);
  }

  /** Uses up a once-a-run perk. False if they don't have it, or already used it. */
  private spend(perk: PerkId): boolean {
    if (this.inLobby || !this.wears(perk) || this.spent.has(perk)) return false;
    this.spent.add(perk);
    this.remember();
    return true;
  }

  /** Can the player leave this floor out? Only from inside the elevator, and never the last one. */
  canSkip(): boolean {
    return (
      this.phase === "floor" && !this.inLobby && !this.detour && !this.floor.final && !this.floor.peaceful && !this.hasCard &&
      this.parts.player.pos.z < CONFIG.elevator.insideZ && this.wears("wrong-floor") && !this.spent.has("wrong-floor")
    );
  }

  /** Somewhere that was only for fun, so nobody has to finish it, or walk back first. */
  private get canLeave(): boolean {
    return this.phase === "floor" && this.detour;
  }

  private skip(): void {
    if (this.canLeave) {
      if (this.leaving <= 0) {
        this.leaving = CONFIG.leaveSeconds;
        return this.announce("Leaving already? Press it again, and the elevator takes you up.");
      }
      this.parts.player.place(0, 0, -1.6, 0);
      return this.leave("closing");
    }
    if (!this.canSkip()) return;
    // Saved with the next floor, so closing the page before then gives it back.
    this.spent.add("wrong-floor");
    this.skipping = true;
    this.leave("closing");
  }

  /** Would the Master key do anything here? Never on the last floor, or on a part that is only the way home. */
  get canUnlock(): boolean {
    const { trail } = this.instance;
    return this.masterKey > 0 && this.phase === "floor" && !this.floor.final && !this.floor.peaceful && !this.floor.timeless && !!trail && !trail.done;
  }

  /** Solves whatever part of the puzzle comes next. */
  useMasterKey(): void {
    if (this.masterKey <= 0 || this.phase !== "floor") return;
    this.unlocking = this.canUnlock;
    const opened = this.unlocking && this.instance.trail!.unlock(this.parts.player);
    this.unlocking = false;
    if (!opened) return this.announce("The Master key turns, and finds nothing to open here.");
    this.masterKey--;
    this.parts.sound.ding();
    this.announce(this.masterKey ? `The Master key did that one for you. It has ${this.masterKey} left.` : "The Master key did that one, and broke. It had a good run.");
    this.remember();
  }

  /** Shows a line at the bottom of the screen for a moment. */
  announce(text: string): void {
    const { lineSeconds, noticeSeconds, wordSeconds } = CONFIG.hud;
    this.line = { text, left: Math.max(lineSeconds, noticeSeconds + text.split(" ").length * wordSeconds) };
  }

  /** Shows a line once whatever is there now has been read. */
  announceNext(text: string): void {
    if (this.line.left > 0) this.nextLine = text;
    else this.announce(text);
  }

  /** Carries on with the same run after losing. */
  retry(): void {
    if (this.phase !== "lost") return;
    this.cleared = this.retryAt;
    this.losses++;
    this.board();
    this.parts.player.place(0, 0, -1.6, 0);
  }

  /** Debug: go straight to a floor, skipping the ride. The planned floor comes after it. */
  jumpTo(id: string, rules: readonly StackedRule[] = []): void {
    const floor = this.parts.floors.find((f) => f.id === id);
    if (!floor) throw new Error(`No floor called ${id}`);
    const refused = rules.find((rule) => !floor.allows.includes(rule.id));
    if (refused) throw new Error(`${floor.name} doesn't allow ${refused.name}`);
    this.inLobby = this.detour = false;
    this.run.splice(this.cleared, this.jumped ? 1 : 0, { floor, seconds: secondsAt(this.cleared + 1, floor, rules, this.mode), rules });
    this.jumped = this.altered = true;
    this.board();
    this.parts.player.place(0, 0, -1.6, 0);
    this.phaseTime = CONFIG.elevator.rideSeconds;
  }

  /** Moves the game forward. Long frames are split so slow computers play the same game. */
  tick(dt: number, controls: Controls): void {
    const steps = Math.max(1, Math.ceil(dt / CONFIG.loop.maxStep - 1e-6));
    let { interact, skip = false } = controls;
    if (controls.help) this.askForHelp();
    if (controls.master) this.useMasterKey();
    this.leaving -= dt;
    const intent = { ...controls.intent };
    for (let i = 0; i < steps; i++) {
      if (skip) this.skip();
      this.step(dt / steps, intent, interact);
      intent.jump = interact = skip = false;
    }
    this.show();
  }

  /** Costs time, returns the player to the doorway, and puts their keycard back where it was. */
  hit(): boolean {
    if (!this.canBeHit()) return false;
    const { player, hud, sound } = this.parts;
    if (!this.clockless && this.spend("thick-skin")) hud.pop("Thick Skin");
    else this.charge(this.mode.hitCost);
    this.protection = CONFIG.floor.hitProtection;
    player.place(0, 0, -0.1, 0);
    player.restoreStamina(CONFIG.floor.hitStamina);
    hud.blink();
    sound.hit();
    this.dropCard();
    this.instance.onHit?.();
    for (const rule of this.live) rule.onHit?.();
    return true;
  }

  /** Nothing to run out of: places without a clock, and the first floors on Easy. */
  private get clockless(): boolean {
    return !!this.floor.timeless || !!this.floor.peaceful || (!this.inLobby && !this.floor.final && this.cleared < this.mode.calmFloors);
  }

  /** What the front desk could say now. */
  private get hints(): readonly string[] {
    return this.hasCard || !this.mode.hints ? [] : (this.instance.hints ?? []);
  }

  /** Hints cost time, so without a clock they are free. */
  private get offer(): DeskState {
    const { state } = this.desk;
    return this.clockless && state.cost !== null ? { ...state, cost: 0 } : state;
  }

  /** Buys a hint. It never takes the last of anyone's time. */
  askForHelp(): void {
    if (this.phase !== "floor") return;
    const cost = this.desk.call(this.clockless ? Infinity : this.timer.left);
    if (cost === null) return;
    this.charge(cost);
    this.parts.sound.flip();
  }

  mistake(cost = this.floor.mistakeCost ?? CONFIG.floor.mistakeCost): void {
    // The Master key may have to undo what somebody else began.
    if (this.phase !== "floor" || this.unlocking) return;
    this.charge(cost);
    this.parts.sound.mistake();
  }

  /** Each wrong card on a floor costs more than the one before, so guessing never beats solving. */
  private wrongCard(): void {
    const costs = this.floor.fakeCosts ?? CONFIG.keycard.fakeCosts;
    this.charge(costs[Math.min(this.fakes, costs.length - 1)]!);
    this.fakes++;
    this.parts.sound.mistake();
  }

  canBeHit(): boolean {
    return (
      this.phase === "floor" &&
      this.phaseTime >= CONFIG.floor.safeStart &&
      this.protection <= 0 &&
      this.parts.player.pos.z > 0
    );
  }

  /** True if pressing E now would take the real card. */
  canTakeCard(): boolean {
    const target = this.aimedAt();
    return this.cards.some((card) => card === target) && !this.instance.outOfReach?.(target!.spot);
  }

  /** True if pressing E now would use this. */
  canUse(usable: Usable): boolean {
    return this.aimedAt() === usable;
  }

  /** The card, real or fake, that pressing E now would take, or the thing it would use. */
  private aimedAt(): Card | Decoy | Usable | null {
    const inside = this.parts.player.pos.z < 0 && this.phase !== "lost" && this.phase !== "won";
    const out = this.phase === "floor" && (!this.hasCard || !!this.floor.timeless);
    let best: Card | Decoy | Usable | null = null;
    let bestAim = Math.cos((CONFIG.keycard.aimDegrees * Math.PI) / 180);
    const consider = (spot: Vec3, card: Card | Decoy | Usable, stacked = true): void => {
      const aim = this.aimAt(spot, stacked);
      if (aim <= bestAim || sightBlocked(this.parts.player.eye(), spot, this.parts.world)) return;
      [best, bestAim] = [card, aim];
    };
    if (inside) for (const usable of [...this.cabin.usables, ...(this.lift?.usables ?? [])]) consider(usable.spot, usable, false);
    // Looking right at one beats everything else. On some floors, there is always something just ahead.
    if (this.phase === "floor" && this.secrets) {
      const usual = bestAim;
      bestAim = Math.cos((CONFIG.secrets.aimDegrees * Math.PI) / 180);
      for (const usable of this.secrets.usables) consider(usable.spot, usable, false);
      if (best) return best;
      bestAim = usual;
    }
    if (!out) return best;
    for (const card of this.cards) if (!card.taken) consider(card.spot, card);
    for (const decoy of this.instance.decoys ?? []) if (!decoy.taken) consider(decoy.spot, decoy);
    for (const usable of this.instance.usables ?? []) consider(usable.spot, usable);
    return best;
  }

  /** How directly the player looks at a spot: 1 is dead center. -1 if it's out of reach. */
  private aimAt(spot: Vec3, stacked = true): number {
    const { player } = this.parts;
    const eye = player.eye();
    const to = { x: spot.x - eye.x, y: spot.y - eye.y, z: spot.z - eye.z };
    const distance = Math.hypot(to.x, to.y, to.z);
    if (distance > CONFIG.keycard.reach) return -1;
    const flat = Math.cos(player.pitch);
    // Cards can stand one behind another. The nearest one that is really under the crosshair wins.
    if (stacked && this.instance.decoys && this.looksThrough(to)) return 2 - distance / 100;
    return (to.x * Math.sin(player.yaw) * flat - to.y * Math.sin(player.pitch) + to.z * Math.cos(player.yaw) * flat) / distance;
  }

  /** Does the line of sight pass through a card this far away? Cards on tables all face the elevator. */
  private looksThrough(to: Vec3): boolean {
    const { yaw, pitch } = this.parts.player;
    const { halfWidth, halfHeight } = CONFIG.keycard.face;
    const ahead = Math.cos(yaw) * Math.cos(pitch);
    if (ahead * to.z <= 0) return false;
    const far = to.z / ahead;
    const x = Math.sin(yaw) * Math.cos(pitch) * far;
    const y = -Math.sin(pitch) * far;
    return Math.abs(x - to.x) <= halfWidth && Math.abs(y - to.y) <= halfHeight;
  }

  /** What the screen offers, and which key does it, if any. */
  private prompt(): Pick<HudState, "prompt" | "promptKey"> {
    const target = this.aimedAt();
    if (!target) return this.canSkip() ? { prompt: SKIP_PROMPT, promptKey: "skip" } : { prompt: "", promptKey: "" };
    if ("use" in target) return { prompt: target.label, promptKey: "interact" };
    const not = this.instance.outOfReach?.(target.spot) || (this.grabWait > 0 ? WAIT_PROMPT : "");
    return not ? { prompt: not, promptKey: "" } : { prompt: TAKE_PROMPT, promptKey: "interact" };
  }

  private interact(): void {
    const target = this.aimedAt();
    if (target && "use" in target) return target.use();
    if (!target || this.grabWait > 0 || this.instance.outOfReach?.(target.spot)) return;
    const card = this.cards.find((one) => one === target);
    if (card) this.takeCard(card);
    else {
      this.grabWait = CONFIG.keycard.fakeWait;
      target.taken = true;
      this.wrongCard();
      this.instance.onDecoy?.(target as Decoy);
    }
  }

  takeCard(card = this.cards.find((one) => !one.taken)): void {
    if (!card || card.taken) return;
    card.taken = true;
    card.mesh.setEnabled(false);
    this.held.push(card);
    this.instance.cardMoved?.(card.spot, true);
    this.parts.sound.pickup();
    this.instance.onCard?.(this.held.length);
  }

  /** Only the newest one, for floors that need several. */
  private dropCard(): void {
    const card = this.held.pop();
    if (!card) return;
    card.taken = false;
    this.instance.cardMoved?.(card.spot, false);
    card.mesh.setEnabled(!this.instance.drawsCard);
    this.announce(CONFIG.hud.droppedCard);
  }

  private step(dt: number, intent: Intent, interact: boolean): void {
    const { player, world, sound } = this.parts;
    const { rideSeconds, doorSeconds, insideZ } = CONFIG.elevator;
    this.phaseTime += dt;
    this.warning.level = this.warning.alert = 0;
    this.line.left = Math.max(0, this.line.left - dt);
    if (!this.line.left && this.nextLine) {
      this.announce(this.nextLine);
      this.nextLine = "";
    }
    if (this.phase !== "floor") {
      this.light = 1;
      this.lightMatters = false;
      this.meter = null;
    }
    player.recovery = this.wears("coffee") ? CONFIG.perks.coffee : 1;
    player.haste = this.wears("good-shoes") ? CONFIG.perks.shoes : 1;
    if (this.phase !== "lost" && this.phase !== "won") {
      const { x, z } = player.pos;
      player.step(dt, intent, world);
      this.footsteps(Math.hypot(player.pos.x - x, player.pos.z - z), dt);
    }

    // The elevator can be worked on the whole way up.
    if (interact && this.phase !== "floor" && this.phase !== "lost" && this.phase !== "won") this.interact();
    switch (this.phase) {
      case "ride":
        if (this.phaseTime >= rideSeconds) {
          this.enter("opening");
          sound.ding();
          sound.doors();
        }
        break;

      case "opening":
        this.elevator.setOpen(Math.min(1, this.phaseTime / doorSeconds));
        if (this.phaseTime < doorSeconds) break;
        if (!this.detour) {
          this.banked = 0;
          this.carried = null;
        }
        this.enter("floor");
        break;

      case "floor":
        if (this.floor.peaceful) {
          this.instance.update(dt);
          this.desk.update(dt, this.hints);
          if (interact) this.interact();
          if (this.placeAt !== this.placeSaved) this.remember();
          if (player.pos.z > (this.instance.exit ?? CONFIG.roof.edge)) {
            this.enter("won");
            sound.ding();
          }
          break;
        }
        this.protection = Math.max(0, this.protection - dt);
        this.grabWait = Math.max(0, this.grabWait - dt);
        if (!this.clockless && this.timer.tick(dt)) sound.tick();
        this.meter = null;
        this.instance.update(dt);
        for (const rule of this.live) rule.update(dt);
        for (const card of this.cards) card.mesh.rotation.y += dt;
        this.desk.update(dt, this.hints);
        this.glow(this.wears("good-eyes") && this.phaseTime < CONFIG.perks.eyesSeconds);
        // Only a hole in a floor could cause this. Never let it end a run.
        if (player.pos.y < -5 || player.pos.y > 20) player.place(0, 0, -0.1, 0);
        if (interact) this.interact();
        // Clearing the floor beats running out of time on the same step.
        if (this.hasCard && player.pos.z < insideZ) this.leave("closing");
        else if (this.clockless) break;
        else if (this.timer.left <= 0 && this.spend("door-stop")) {
          this.timer.reset(CONFIG.perks.doorStop);
          this.parts.hud.pop(`+${CONFIG.perks.doorStop}`);
          sound.pickup();
        } else if (this.timer.left <= 0) {
          sound.silence();
          this.leave("lost");
          this.remember();
        }
        break;

      case "closing":
        this.elevator.setOpen(Math.max(0, 1 - this.phaseTime / doorSeconds));
        if (this.phaseTime >= doorSeconds && this.inLobby) {
          this.inLobby = false;
          this.gifts = [...new Set([...this.gifts, ...(this.instance.gifts ?? [])])];
          this.board();
          this.parts.onCheckedIn?.();
        } else if (this.phaseTime >= doorSeconds && this.detour) {
          const { gifts = [] } = this.instance;
          if (gifts.length) {
            this.metGuest = true;
            this.masterKey = CONFIG.masterKey.uses;
            this.gifts = [...new Set([...this.gifts, ...gifts])];
          }
          this.detour = false;
          this.board();
          if (this.banked) {
            this.timer.give(this.banked);
            this.lift?.dispose();
            this.lift = null;
          }
          if (gifts.length) this.announce("A golden Master key! It solves three puzzles, on any floor but 13.");
        } else if (this.phaseTime >= doorSeconds) {
          const counts = !this.skipping && !this.jumped;
          if (this.skipping) this.stop.skipped = true;
          const here = this.cleared;
          do this.cleared++;
          while (this.run[this.cleared]?.skipped);
          this.jumped = this.skipping = false;
          if (this.cleared < this.run.length || this.parts.ending) {
            this.board();
          } else {
            this.enter("won");
            this.parts.onWon?.();
          }
          const kept = counts && this.keepsakes[here];
          if (kept) this.announce(`You kept something from that floor: ${withArticle(kept.name)}.`);
          if (counts) this.parts.onCleared?.();
        }
        break;

      case "won":
        // A moment to hear the elevator before the end screen.
        if (this.floor.peaceful) this.instance.leaving?.(dt);
        if (this.floor.peaceful && this.phaseTime - dt < CONFIG.roof.lastLook && this.phaseTime >= CONFIG.roof.lastLook) this.parts.onWon?.();
        break;

      case "lost": {
        const before = this.phaseTime - dt;
        this.elevator.setOpen(Math.max(0, 1 - this.phaseTime / doorSeconds));
        if (before < doorSeconds && this.phaseTime >= doorSeconds) this.parts.onLost?.(this.floor);
        break;
      }
    }
  }

  private footsteps(moved: number, dt: number): void {
    const { player, sound } = this.parts;
    const { stride, sprintStride, airtime } = CONFIG.audio;
    if (!player.grounded) {
      this.airborne += dt;
      this.walked = 0;
      return;
    }
    // Being put somewhere, like after a hit, leaves the ground for only a moment.
    if (this.airborne > airtime) sound.land();
    this.airborne = 0;
    this.walked += moved;
    // Small legs take small steps.
    if (this.walked < stride * (player.sprinting ? sprintStride : 1) * player.size) return;
    this.walked = 0;
    sound.step(player.sprinting);
  }

  /** What the building says as the doors shut. A different line each time. */
  get lostLine(): string {
    return LOST_LINES[this.losses % LOST_LINES.length]!;
  }

  /** Lamps go up and down with the light the player really sees. */
  shine(level: number): void {
    this.scope?.shine(level);
  }

  private leave(phase: "closing" | "lost"): void {
    this.enter(phase);
    this.elevator.setOpen(0.999);
    this.parts.sound.doors();
  }

  private enter(phase: Phase): void {
    this.phase = phase;
    this.phaseTime = 0;
    this.leaving = 0;
    if (phase === "won") this.parts.onEscaped?.();
  }

  private charge(seconds: number): void {
    if (this.clockless) return;
    this.timer.take(seconds);
    this.parts.hud.pop(`-${seconds}`);
  }

  /** Doors shut, old floor gone, next floor built, and everything per-floor back to its start. */
  private board(): void {
    const { stop } = this;
    const { floor, seconds, rules } = stop;
    const { scene, world, player, hud, sound } = this.parts;
    this.enter("ride");
    sound.silence();
    this.elevator.setOpen(0);
    this.elevator.sign.set(floor.final ? LAST_RIDE : RIDE_LINES[this.cleared % RIDE_LINES.length]!, "#3a2a1c");
    this.elevator.plaque.set(PLAQUES[(this.cleared + Number(this.detour)) % PLAQUES.length]!, "#3a2a1c");
    this.scope?.dispose();
    this.floor = floor;
    this.extra = rules.map((rule) => rule.line);
    this.cards = [];
    this.held = [];
    this.protection = this.grabWait = this.fakes = 0;
    this.desk.reset();
    this.skipping = false;
    this.warning.level = this.warning.alert = 0;
    this.light = 1;
    this.meter = null;
    this.line.left = 0;
    this.nextLine = "";
    this.bonuses = 0;
    if (this.carried === null) this.bonusesPaid = 0;
    this.timer.reset(this.detour ? seconds : (this.carried ?? seconds));
    player.restoreStamina();
    player.size = 1;
    player.heldFor = 0;
    hud.reset();

    const scope = new Scope(scene, world);
    this.scope = scope;
    // A floor that comes around again has its keycard and furniture moved.
    const again = this.losses ? `/${this.losses}` : "";
    const rng = makeRng(`${this.seed}/${this.cleared}/${floor.id}${again}`);
    this.cabin.show(this.inLobby ? 0 : this.cleared);
    this.hangLights(again);
    const context: FloorContext = {
      scope, player, rng, sound,
      mystery: this.mystery,
      guest: this.guest,
      metGuest: this.metGuest,
      finds: this.finds,
      kept: this.cabin.kept,
      spare: spareKeepsakes(this.keepsakes, this.cabin.hatches),
      tools: this.cabin,
      riddleRng: makeRng(`${this.seed}/${this.cleared}/${floor.id}/riddle${again}`),
      aspect: this.parts.aspect,
      key: (action) => keyLabel(this.parts.keys?.()[action] ?? ACTIONS[action].key),
      canBeHit: () => this.canBeHit(),
      hit: () => this.hit(),
      mistake: () => this.mistake(),
      // A floor that was put away starts over, but the same seconds are only won once.
      reward: (seconds) => {
        if (++this.bonuses > this.bonusesPaid) this.reward(seconds);
      },
      // Two things can be close at once. The closest one wins.
      warn: (level, pan) => {
        if (level > this.warning.level) Object.assign(this.warning, { level, pan: pan * player.gravity });
      },
      alert: (level) => void (this.warning.alert = Math.max(this.warning.alert, level)),
      setLight: (level, rule = false) => void ([this.light, this.lightMatters] = [level, rule]),
      meter: (label, value) => void (this.meter = { label, value }),
      say: (text) => this.announce(text),
      pull: { direction: 1 },
      hint: (text) => {
        this.extra = text.split("\n");
      },
      hasCard: () => this.hasCard,
    };
    const before = new Set(scene.meshes);
    this.instance = floor.build(context);
    this.parts.sound.air(floor.air ?? null);
    scope.finishLamps();
    scope.finishDetails();
    scope.finishShadows(this.instance.height, (x, z) => this.instance.ground?.(x, z) ?? true);
    this.live = rules.map((rule) => rule.attach({ ...context, rng: makeRng(`${this.seed}/${this.cleared}/${floor.id}/${rule.id}${again}`) }, this.instance));
    this.hide(scope, before, makeRng(`${this.seed}/${this.cleared}/secrets${again}`));
    const { cardGroups, cardSpots } = this.instance;
    for (const spots of cardGroups ?? (cardSpots.length ? [cardSpots] : [])) this.placeCard(pick(rng, spots), scope);
    this.show();
    this.remember();
  }

  /** On every third ride there is something to work on. It is worth time on the floor that comes next. */
  private hangLights(again: string): void {
    this.lift?.dispose();
    this.lift = null;
    const which = (CONFIG.lift.rides as readonly number[]).indexOf(this.cleared);
    // Without a clock there is nothing to win, and nobody wins the same seconds twice.
    if (which < 0 || this.carried !== null || this.clockless || this.inLobby || this.detour || this.jumped || this.floor.peaceful) return;
    this.lift = new LiftLights(new Scope(this.parts.scene, this.parts.world), {
      ding: () => this.parts.sound.ding(),
      // The elevator waits a little for anyone who is busy.
      tick: () => {
        this.parts.sound.tick();
        if (this.phase === "ride") this.phaseTime = Math.min(this.phaseTime, CONFIG.elevator.rideSeconds - CONFIG.elevator.patience);
      },
    }, makeRng(`${this.seed}/${this.cleared}/lift${again}`), which, () => {
      this.reward(CONFIG.lift.seconds);
      if (this.phase === "ride" || this.phase === "opening") this.banked = CONFIG.lift.seconds;
      this.announce(this.lift!.praise);
    });
  }

  /** How many of each kind of hidden thing this run has found. */
  get finds(): Finds {
    const count = (kind: Hiding): number => [...this.found].filter((one) => one.startsWith(kind)).length;
    return { ink: count("ink"), panel: count("panel"), safe: count("safe"), cat: count("cat"), half: count("half") };
  }

  /** The question on a safe or an unfinished puzzle, for whoever stands in front of it and looks. */
  private safeInView(): Notebook | null {
    const least = Math.cos((CONFIG.secrets.readDegrees * Math.PI) / 180);
    const ahead = this.phase === "floor" ? this.secrets?.questions.find(({ spot }) => this.aimAt(spot, false) >= least) : undefined;
    return ahead ? { title: ahead.title, heading: "", lines: [ahead.question], enough: false } : null;
  }

  /** Puts what the last guest hid on this floor's walls. */
  private hide(scope: Scope, before: ReadonlySet<AbstractMesh>, rng: Rng): void {
    this.secrets = null;
    if (this.inLobby || this.detour || this.floor.peaceful || this.jumped) return;
    const at = this.cleared + 1;
    // Four half-done puzzles are all there are, on whichever floors they get finished.
    const kinds = hidingOn(at).filter((kind) => !this.found.has(`${kind}-${at}`) && (kind !== "half" || this.finds.half < TOTALS.half));
    if (!kinds.length) return;
    const spots = findWallSpots(scope, this.instance, scope.scene.meshes.filter((mesh) => !before.has(mesh)), rng, kinds.map((kind) => (kind === "cat" ? CONFIG.secrets.catHeight : CONFIG.secrets.height)));
    const onFound = (kind: Hiding): void => {
      this.found.add(`${kind}-${at}`);
      const seconds = CONFIG.secrets[kind];
      this.reward(seconds);
      this.parts.sound.ding();
      if (kind === "safe" && this.finds.safe === CONFIG.secrets.safesForGift && !this.wears("door-stop")) {
        this.gifts = [...this.gifts, "door-stop"];
        this.announce("Five safes. The hotel is impressed, and gives you a Door Stop.");
      }
      this.remember();
    };
    this.secrets = new Secrets({ scope, tools: this.cabin, found: this.finds, rng, sound: this.parts.sound, say: (text) => this.announce(text), mistake: () => this.mistake(CONFIG.floor.mistakeCost), onFound }, kinds, spots);
  }

  private reward(seconds: number): void {
    if (this.clockless) return;
    this.timer.give(seconds);
    this.parts.hud.pop(`+${seconds}`);
  }

  /** One page for every floor behind you, to read on the way up. */
  private get pages(): Notebook | null {
    if (this.inLobby) return null;
    const lines = this.mystery.pages.slice(0, this.cleared);
    return { title: "Somebody runs this place. Find out who.", heading: lines.length ? "" : "The last guest left a page on every floor.", lines, enough: false };
  }

  /** Good Eyes: cards are drawn over everything else, and larger. Fakes too. */
  private glow(on: boolean): void {
    const group = on ? 1 : 0;
    for (const mesh of [...this.cards.map((card) => card.mesh), ...(this.instance.alsoGlow ?? [])]) {
      if (mesh.renderingGroupId === group) continue;
      mesh.renderingGroupId = group;
      mesh.scaling.setAll(on ? CONFIG.perks.eyesSize : 1);
    }
  }

  private placeCard(spot: Vec3, scope: Scope): void {
    const { x, y, z } = spot;
    const card = scope.box(
      "keycard",
      { minX: x - 0.14, maxX: x + 0.14, minY: y - 0.09, maxY: y + 0.09, minZ: z - 0.01, maxZ: z + 0.01 },
      this.floor.accent,
      { solid: false, glow: 0.6, moves: true },
    );
    card.setEnabled(!this.instance.drawsCard);
    this.cards.push({ spot, mesh: card, taken: false });
    this.instance.cardPlaced?.(spot);
  }

  private show(): void {
    const riding = this.phase === "ride";
    const { peaceful } = this.floor;
    const untimed = this.clockless;
    const text = untimed ? "" : String(this.timer.shown);
    const urgent = !riding && !untimed && this.timer.urgent;
    this.elevator.show(peaceful ? "▲ R" : this.floor.sign ? this.floor.sign : riding ? `▲ ${this.cleared + 1}` : this.floor.timeless ? "L" : untimed ? "\u2014" : text, urgent);
    if (!riding) this.elevator.sign.set(this.riddle, "#3a2a1c");
    const { level, pan } = this.warning;
    this.parts.sound.scrape(level, pan);
    const { music, musicWaiting, hum } = CONFIG.audio;
    const inside = this.parts.player.pos.z < 0;
    this.parts.sound.ambience(riding || this.phase === "opening" ? music : inside && this.phase !== "lost" ? musicWaiting : 0, inside || untimed ? 0 : hum);
    this.parts.hud.update({
      shadowLeft: level * Math.min(1, 1 - pan),
      shadowRight: level * Math.min(1, 1 + pan),
      alert: this.warning.alert,
      meter: this.meter,
      line: this.line.left > 0 ? this.line.text : "",
      time: text,
      urgent,
      riddle: riding || this.phase === "won" ? "" : this.riddle,
      about: this.floor.riddle.replaceAll("\n", " "),
      place: riding ? (peaceful ? "Roof" : `Floor ${this.floor.sign ?? this.cleared + 1}`) : "",
      cards: { found: this.cards.filter((card) => card.taken).length, needed: this.cards.length },
      carrying: riding ? null : (this.instance.carrying ?? null),
      notebook: this.phase === "won" ? null : (this.cabin.notebook ?? this.safeInView() ?? (riding ? this.pages : (this.instance.notebook ?? null))),
      where: this.phase === "floor" && !this.hasCard && !this.cabin.notebook && !this.safeInView() ? (this.instance.trail?.where ?? "") : "",
      desk: this.phase === "floor" ? this.offer : null,
      // It opens nothing on the last floor, or on the roof.
      masterKey: this.floor.final || peaceful ? 0 : this.masterKey,
      canLeave: this.canLeave,
      stamina: this.parts.player.stamina,
      ...this.prompt(),
    });
  }
}
