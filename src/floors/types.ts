import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Air, GameSound } from "../audio/sound";
import type { Box, Vec3 } from "../core/physics";
import type { Player } from "../core/player";
import type { Rng } from "../core/rng";
import type { Scope } from "../core/scope";
import type { Action } from "../core/settings";
import type { PerkId } from "../game/perks";
import type { Picture } from "../puzzles/art";
import type { Mystery } from "../puzzles/manager";
import type { Finds } from "../puzzles/story";
import type { Trail } from "../puzzles/trail";
import type { Keepsake } from "../puzzles/keepsakes";
import type { RuleId } from "../rules/types";

/**
 * The shared floor interface. A floor is one `*.floor.ts` file in this folder whose
 * default export is a FloorDef. Adding or deleting that file is the only change needed.
 *
 * The elevator doorway is at z = 0 and floors extend toward +z.
 */
export interface FloorDef {
  id: string;
  /** Its number in the plan's table. */
  number: number;
  name: string;
  riddle: string;
  accent: string;
  /** What it sounds like here, very quietly. */
  air?: Air;
  /** What a guest takes home from here. */
  keepsake?: { readonly picture: Picture };
  /** What the elevator calls it, if not its place in the run. */
  sign?: string;
  /** Never part of a run once a real floor exists. */
  debugOnly?: boolean;
  /** Always the last floor of a run. */
  final?: boolean;
  /** Something to find, but no clock, and nothing that can hurt. */
  timeless?: boolean;
  /** Nothing to find and no clock. Walking out the far end finishes it. */
  peaceful?: boolean;
  /** The end screen after leaving a peaceful place. */
  farewell?: { title: string; text: string };
  /** The first place in a run it may show up, counting from 1. */
  earliest?: number;
  /** How hard it is: 1 for the first third of a run, 2 for the middle, 3 for the end. Left out, it can be anywhere. */
  stage?: 1 | 2 | 3;
  /** What a mistake costs here, if not the usual. */
  mistakeCost?: number;
  /** What wrong cards cost here, one after another, if not the usual. The last one goes on. */
  fakeCosts?: readonly number[];
  /** Extra seconds, if this floor needs them. */
  timeBonus?: number;
  /** More seconds on top of that whenever another rule is added. */
  stackedBonus?: number;
  /** The stacked rules that may be added to this floor. */
  allows: readonly RuleId[];
  build(ctx: FloorContext): FloorInstance;
}

export interface FloorInstance {
  /** Walkable area. */
  bounds: { minX: number; maxX: number; maxZ: number };
  /** Where the keycard may be. Put cards above whatever they rest on, between waist and eye height. */
  cardSpots: readonly Vec3[];
  /** Floor to ceiling. */
  height: number;
  /** Spots in groups, when the floor needs one keycard from each of them. */
  cardGroups?: readonly (readonly Vec3[])[];
  update(dt: number): void;
  /** The end screen, if what happened here changes it. */
  farewell?: FloorDef["farewell"];
  /** Peaceful and timeless places only: perks earned here, free for the next run. */
  readonly gifts?: readonly PerkId[];
  /** Timeless places only: whoever leaves now takes the Master key along. */
  readonly masterKey?: boolean;
  /** Peaceful places only: how far in counts as leaving, if not the front door. */
  exit?: number;
  /** Peaceful places only: runs while the player leaves, for the last look. */
  leaving?(dt: number): void;
  /** How far behind an added copy walks here, in seconds, when the usual delay would be unfair. */
  copyDelay?: number;
  /** Where added enemies may walk. Left out when they may go anywhere. */
  roam?(x: number, z: number): boolean;
  /** Solids that only block some of the time. The floor's own test proves the way past them. */
  gates?: readonly Box[];
  /** True this far in if the walls are not what they seem, so nothing can hang there. */
  slides?(z: number): boolean;
  /** False over a hole. Left out when the whole floor is solid ground. */
  ground?(x: number, z: number): boolean;
  /** Why the card can't be taken right now, as a short prompt, or an empty string. */
  outOfReach?(spot?: Vec3): string;
  /** Things to look at and press the same key for as a keycard: books, dials, buttons. */
  usables?: readonly Usable[];
  /** The next right thing to press, or nothing when that part is done. Tests use it to prove a floor can be solved. */
  nextStep?(): Usable | null;
  /** What the front desk would say about whatever comes next, from a nudge to the plain answer. Under 15 words each. Only changes when the player gets somewhere. */
  readonly hints?: readonly string[];
  /** The clues found so far, kept at the side of the screen. */
  notebook?: Notebook | null;
  /** The floor's puzzle, one clue after another. The game takes the clue, the notebook, the hints and the next step from it, unless the floor has its own. */
  trail?: Trail;
  /** What the player is carrying, besides keycards. */
  carrying?: Picture | null;
  /** What to work out, written under the riddle. Under 15 words, one line. May change as the floor goes on. */
  clue?: string;
  /** Tells the floor which of its spots holds the real card, before the doors open. */
  cardPlaced?(spot: Vec3): void;
  /** Fake cards that can be picked up like the real one. The floor draws them. */
  decoys?: readonly Decoy[];
  /** Everything that lights up with the real card when Good Eyes is on, so the perk never gives an answer away. */
  alsoGlow?: readonly Mesh[];
  /** Called when the player takes a fake. */
  onDecoy?(decoy: Decoy): void;
  /** True if the floor draws the real card itself. */
  drawsCard?: boolean;
  /** Tells the floor that a real card was picked up, or fell and is back on its stand. */
  cardMoved?(spot: Vec3, taken: boolean): void;
  /** Runs when a real keycard is picked up, with how many the player holds now. */
  onCard?(found: number): void;
  /** Peaceful places only: what is solved here, to save with the run. */
  readonly progress?: PlaceProgress;
  /** Puts all of that back, right after building. */
  restore?(progress: PlaceProgress): void;
  /** Runs after a hit lands and the player is back at the doorway. */
  onHit?(): void;
}

/** How far someone got in a place that takes a while. */
export interface PlaceProgress {
  /** Parts of the puzzle. */
  readonly solved: number;
  /** Portraits they named, in order. */
  readonly named: readonly number[];
}

export interface Notebook {
  /** In place of how many notes there are. */
  readonly title?: string;
  /** Written in it from the start. */
  readonly heading: string;
  /** Notes found so far. They are all true. */
  readonly lines: readonly string[];
  /** Is there enough here to work it out? */
  readonly enough: boolean;
}

export interface Usable {
  readonly spot: Vec3;
  /** What pressing the key does, in a word or two. */
  readonly label: string;
  use(): void;
}

export interface Decoy {
  readonly spot: Vec3;
  taken: boolean;
}

export interface FloorContext {
  /** Who runs the building, for the whole run. */
  readonly mystery: Mystery;
  /** What the last guest was called, in capitals. */
  readonly guest: string;
  /** Has been through the floor between, this run. */
  readonly metGuest: boolean;
  /** Hidden things found this run. */
  readonly finds: Finds;
  /** The keepsakes still on the shelf in the elevator. */
  readonly kept: readonly Keepsake[];
  /** The ones no hatch in the elevator has a use for. */
  readonly spare: readonly Keepsake[];
  /** What was behind the hatches. */
  readonly tools: { readonly flashlight: boolean; readonly screwdriver: boolean };
  /** Build everything through this and it is cleaned up for you. */
  readonly scope: Scope;
  readonly player: Player;
  readonly rng: Rng;
  /** Separate dice for puzzles, so what a riddle asks never changes what an enemy does. */
  readonly riddleRng: Rng;
  readonly sound: GameSound;
  /** What to call the key that does this, whatever the player has set it to. */
  key(action: Action): string;
  /** Width of the view divided by its height. */
  aspect(): number;
  /** False during the safe start, after a hit, in the elevator, and whenever the timer isn't running. */
  canBeHit(): boolean;
  /** Costs time and returns the player to the doorway. Does nothing if they can't be hit. */
  hit(): boolean;
  /**
   * Tells the player something is closing in, by sound and by a shadow at the screen edge.
   * Level is 0 to 1. Pan is -1 (left) to 1 (right). Call it every frame while it is true.
   */
  warn(level: number, pan: number): void;
  /** A pulsing border around the screen: the whole floor is about to change. 0 to 1, every frame while true. */
  alert(level: number): void;
  /** Overall brightness, 0 to 1. Goes back to 1 by itself when the floor ends. `rule` means the light itself is telling the player something, so it must never lag. */
  setLight(level: number, rule?: boolean): void;
  /** A labeled bar beside the sprint bar, 0 to 1. Call it every frame while it is true. */
  meter(label: string, value: number): void;
  /** A line of writing near the bottom of the screen for a few seconds. Under 15 words. */
  say(line: string): void;
  /** Changes what is written under the riddle. */
  hint(line: string): void;
  /** Which way things fall away from the doorway. Shared by everything on the floor. */
  readonly pull: { direction: 1 | -1 };
  /** True once every keycard this floor needs has been found. */
  hasCard(): boolean;
  /** Gives time back, with a number on the screen. Nothing happens without a clock. */
  reward(seconds: number): void;
  /** Costs whatever a mistake costs on this floor. Call it once per mistake, not every frame. */
  mistake(): void;
}
