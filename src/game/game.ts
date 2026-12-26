import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Scene } from "@babylonjs/core/scene";
import type { GameSound } from "../audio/sound";
import { CONFIG } from "../config";
import { sightBlocked, type Vec3, type World } from "../core/physics";
import type { Intent, Player } from "../core/player";
import { makeRng, pick } from "../core/rng";
import { Scope } from "../core/scope";
import type { FloorDef, FloorInstance } from "../floors/types";
import type { HudPort } from "../ui/hud";
import { Elevator } from "./elevator";
import { FloorTimer } from "./timer";

/** ride: doors shut between floors. lost: the doors closed without you. */
export type Phase = "ride" | "opening" | "floor" | "closing" | "lost";

export interface GameParts {
  scene: Scene;
  world: World;
  player: Player;
  hud: HudPort;
  sound: GameSound;
  floors: readonly FloorDef[];
  /** Width of the view divided by its height. */
  aspect: () => number;
  onLost?: (floor: FloorDef) => void;
}

export interface Controls {
  intent: Intent;
  interact: boolean;
}

export class Game {
  readonly timer = new FloorTimer();
  readonly elevator: Elevator;
  phase: Phase = "ride";
  floor!: FloorDef;
  instance!: FloorInstance;
  hasCard = false;
  cardSpot!: Vec3;
  seed = "";
  /** Floors cleared this run. */
  cleared = 0;
  private scope: Scope | null = null;
  private phaseTime = 0;
  private protection = 0;
  private readonly warning = { level: 0, pan: 0 };
  private card!: Mesh;

  constructor(private readonly parts: GameParts) {
    this.elevator = new Elevator(new Scope(parts.scene, parts.world));
  }

  startRun(seed: string): void {
    this.seed = seed;
    this.cleared = 0;
    this.board(this.nextFloor());
    this.parts.player.place(0, 0, -1.6, 0);
  }

  /** Debug: go straight to a floor, skipping the ride. */
  jumpTo(id: string): void {
    const floor = this.parts.floors.find((f) => f.id === id);
    if (!floor) throw new Error(`No floor called ${id}`);
    this.board(floor);
    this.parts.player.place(0, 0, -1.6, 0);
    this.phaseTime = CONFIG.elevator.rideSeconds;
  }

  /** Moves the game forward. Long frames are split so slow computers play the same game. */
  tick(dt: number, controls: Controls): void {
    const steps = Math.max(1, Math.ceil(dt / CONFIG.loop.maxStep - 1e-6));
    let { interact } = controls;
    const intent = { ...controls.intent };
    for (let i = 0; i < steps; i++) {
      this.step(dt / steps, intent, interact);
      intent.jump = interact = false;
    }
    this.show();
  }

  /** Costs 10 seconds and returns the player to the doorway, keeping the card. */
  hit(): boolean {
    if (!this.canBeHit()) return false;
    const { player, hud, sound } = this.parts;
    this.charge(CONFIG.floor.hitCost);
    this.protection = CONFIG.floor.hitProtection;
    player.place(0, 0, -0.1, 0);
    player.restoreStamina(CONFIG.floor.hitStamina);
    hud.blink();
    sound.hit();
    this.instance.onHit?.();
    return true;
  }

  mistake(): void {
    if (this.phase !== "floor") return;
    this.charge(CONFIG.floor.mistakeCost);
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

  /** True if pressing E now would take the card. */
  canTakeCard(): boolean {
    if (this.phase !== "floor" || this.hasCard) return false;
    const { player, world } = this.parts;
    const eye = player.eye();
    const to = { x: this.cardSpot.x - eye.x, y: this.cardSpot.y - eye.y, z: this.cardSpot.z - eye.z };
    const distance = Math.hypot(to.x, to.y, to.z);
    if (distance > CONFIG.keycard.reach) return false;
    const flat = Math.cos(player.pitch);
    const aim =
      (to.x * Math.sin(player.yaw) * flat - to.y * Math.sin(player.pitch) + to.z * Math.cos(player.yaw) * flat) / distance;
    return aim > Math.cos((CONFIG.keycard.aimDegrees * Math.PI) / 180) && !sightBlocked(eye, this.cardSpot, world);
  }

  takeCard(): void {
    if (this.hasCard) return;
    this.hasCard = true;
    this.card.setEnabled(false);
    this.parts.sound.pickup();
  }

  private step(dt: number, intent: Intent, interact: boolean): void {
    const { player, world, sound } = this.parts;
    const { rideSeconds, doorSeconds, insideZ } = CONFIG.elevator;
    this.phaseTime += dt;
    this.warning.level = 0;
    if (this.phase !== "lost") player.step(dt, intent, world);

    switch (this.phase) {
      case "ride":
        if (this.phaseTime >= rideSeconds) {
          this.enter("opening");
          this.elevator.sign.set(this.floor.riddle, "#3a2a1c");
          sound.ding();
          sound.doors();
        }
        break;

      case "opening":
        this.elevator.setOpen(Math.min(1, this.phaseTime / doorSeconds));
        if (this.phaseTime >= doorSeconds) this.enter("floor");
        break;

      case "floor":
        this.protection = Math.max(0, this.protection - dt);
        if (this.timer.tick(dt)) sound.tick();
        this.instance.update(dt);
        this.card.rotation.y += dt;
        // Only a hole in a floor could cause this. Never let it end a run.
        if (player.pos.y < -5) player.place(0, 0, -0.1, 0);
        if (interact && this.canTakeCard()) this.takeCard();
        // Clearing the floor beats running out of time on the same step.
        if (this.hasCard && player.pos.z < insideZ) this.leave("closing");
        else if (this.timer.left <= 0) this.leave("lost");
        break;

      case "closing":
        this.elevator.setOpen(Math.max(0, 1 - this.phaseTime / doorSeconds));
        if (this.phaseTime >= doorSeconds) {
          this.cleared++;
          this.board(this.nextFloor());
        }
        break;

      case "lost": {
        const before = this.phaseTime - dt;
        this.elevator.setOpen(Math.max(0, 1 - this.phaseTime / doorSeconds));
        if (before < doorSeconds && this.phaseTime >= doorSeconds) this.parts.onLost?.(this.floor);
        break;
      }
    }
  }

  private leave(phase: "closing" | "lost"): void {
    this.enter(phase);
    this.elevator.setOpen(0.999);
    this.parts.sound.doors();
  }

  private enter(phase: Phase): void {
    this.phase = phase;
    this.phaseTime = 0;
  }

  private charge(seconds: number): void {
    this.timer.take(seconds);
    this.parts.hud.pop(`-${seconds}`);
  }

  /** Until step 4 adds random order, a run cycles through the finished floors. */
  private nextFloor(): FloorDef {
    const finished = this.parts.floors.filter((f) => !f.debugOnly);
    const list = finished.length ? finished : this.parts.floors;
    return list[this.cleared % list.length]!;
  }

  /** Doors shut, old floor gone, next floor built, and everything per-floor back to its start. */
  private board(floor: FloorDef): void {
    const { scene, world, player, hud, sound } = this.parts;
    this.enter("ride");
    this.elevator.setOpen(0);
    this.elevator.sign.set("Thank you for riding.\nPlease keep riding.", "#3a2a1c");
    this.scope?.dispose();
    this.floor = floor;
    this.hasCard = false;
    this.protection = 0;
    this.warning.level = 0;
    this.timer.reset(CONFIG.floor.seconds + (floor.timeBonus ?? 0));
    player.restoreStamina();
    hud.reset();

    const scope = new Scope(scene, world);
    this.scope = scope;
    const rng = makeRng(`${this.seed}/${this.cleared}/${floor.id}`);
    this.instance = floor.build({
      scope, player, rng, sound,
      aspect: this.parts.aspect,
      canBeHit: () => this.canBeHit(),
      hit: () => this.hit(),
      mistake: () => this.mistake(),
      warn: (level, pan) => void Object.assign(this.warning, { level, pan }),
    });
    this.placeCard(pick(rng, this.instance.cardSpots), scope);
    this.show();
  }

  private placeCard(spot: Vec3, scope: Scope): void {
    this.cardSpot = spot;
    const { x, y, z } = spot;
    const card = scope.box(
      "keycard",
      { minX: x - 0.14, maxX: x + 0.14, minY: y - 0.09, maxY: y + 0.09, minZ: z - 0.01, maxZ: z + 0.01 },
      this.floor.accent,
      { solid: false, glow: 0.6, moves: true },
    );
    this.card = card;
  }

  private show(): void {
    const riding = this.phase === "ride";
    const text = String(this.timer.shown);
    this.elevator.showTime(text, !riding && this.timer.urgent);
    const { level, pan } = this.warning;
    this.parts.sound.scrape(level, pan);
    this.parts.hud.update({
      shadowLeft: level * Math.min(1, 1 - pan),
      shadowRight: level * Math.min(1, 1 + pan),
      time: text,
      urgent: !riding && this.timer.urgent,
      riddle: riding ? "" : this.floor.riddle,
      hasCard: this.hasCard,
      stamina: this.parts.player.stamina,
      prompt: this.canTakeCard() ? "E  Take keycard" : "",
    });
  }
}
