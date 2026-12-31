import { CONFIG } from "../config";
import type { Action } from "../core/settings";
import type { FloorContext, Notebook } from "./types";

interface Lesson {
  readonly title: string;
  readonly lines: readonly string[];
  /** Has it been done? Left out, it goes on by itself once there has been time to read it. */
  done?(): boolean;
  /** Nobody has to do it, so it goes on after a while, too. */
  readonly optional?: boolean;
}

/** How the whole game works, one thing at a time, for anyone who has never been here. Nothing has to be done: the elevator is always there. */
export class Lessons {
  at = 0;
  private time = 0;
  private walked = 0;
  private ran = 0;
  private last: { x: number; z: number };
  private jumped = false;
  private readonly list: readonly Lesson[];

  constructor(private readonly ctx: FloorContext, /** Something was read or pressed. */ pressed: () => boolean, /** One of the lobby's puzzles is solved. */ solved: () => boolean) {
    const { player } = ctx;
    const key = (action: Action): string => ctx.key(action);
    this.last = { x: player.pos.x, z: player.pos.z };
    this.list = [
      { title: "Getting around", lines: ["Move the mouse to look.", `Walk with ${key("forward")}, ${key("left")}, ${key("back")} and ${key("right")}.`], done: () => this.walked > CONFIG.lobby.lessons.walk },
      { title: "In a hurry", lines: [`Hold ${key("sprint")} while you walk, to run.`, "The bar shows how long you can keep it up."], done: () => this.ran > CONFIG.lobby.lessons.run },
      { title: "Over things", lines: [`${key("jump")} jumps.`, "The long planter on your right is low enough."], done: () => this.jumped },
      { title: "Touching things", lines: [`Put the dot on something, close up, and press ${key("interact")}.`, "Try the guest book on the front desk."], done: pressed },
      { title: "What to read", lines: ["Everything to read is in this corner.", "On top: what the floor is like, and the clue.", "Under it: where to go, then the notes you found."] },
      { title: "Solving things", lines: ["Clues lead to notes, and notes lead to the keycard.", "The guest book is a clue. Count, then ring the bell.", "All four puzzles in here win you something."], done: solved, optional: true },
      { title: "On a real floor", lines: ["There is a clock at the top. Mistakes take time off it.", "Each wrong card costs more than the last.", "So work it out. Don't guess."] },
      { title: "Things that chase you", lines: ["Getting caught costs time, and puts you back at the elevator.", "Some of them take a break when you solve something."] },
      { title: "Checking in", lines: ["Take the glowing keycard from its stand.", "Then walk into the elevator. That's every floor."], done: () => ctx.hasCard() },
    ];
  }

  update(dt: number): void {
    const { player } = this.ctx;
    const { x, z } = player.pos;
    const moved = Math.hypot(x - this.last.x, z - this.last.z);
    this.last = { x, z };
    // Being put somewhere isn't walking.
    if (moved < CONFIG.lobby.lessons.step) this.walked += moved;
    if (player.sprinting) this.ran += dt;
    this.jumped ||= player.jumped || (!player.grounded && player.pos.y > CONFIG.lobby.lessons.jump);
    if (this.ctx.hasCard()) this.at = this.list.length;
    const lesson = this.list[this.at];
    if (!lesson) return;
    this.time += dt;
    const { least, read } = CONFIG.lobby.lessons;
    const enough = lesson.done?.() || ((!lesson.done || lesson.optional) && this.time >= read * (lesson.done ? 2 : 1));
    if (this.time < least || !enough) return;
    this.at++;
    this.time = 0;
    this.ctx.sound.flip();
  }

  get notebook(): Notebook | null {
    const lesson = this.list[this.at];
    return lesson ? { title: `${this.at + 1} of ${this.list.length}. ${lesson.title}`, heading: "", lines: lesson.lines, enough: false } : null;
  }
}
