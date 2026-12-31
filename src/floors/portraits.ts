import { CONFIG } from "../config";
import { TextPanel } from "../core/text-panel";
import type { Mystery, Person } from "../puzzles/manager";
import { PictureSheet } from "../puzzles/pictures";
import type { FloorContext, Usable } from "./types";

/** Where they hang, along both sides of the roof. */
const PLACES = [[-1, 3.7], [-1, 8.4], [-1, 10.4], [1, 3.7], [1, 5.7], [1, 10.2]] as const;
const WALL = 6.88;

/** Everybody who works here. One of them runs the building, and you may say who, as often as you like. */
export class Portraits {
  /** Everyone named so far, in order. */
  readonly named: number[] = [];
  found: Person | null = null;
  private readonly wrong = new Set<Person>();
  readonly usables: readonly (Usable & { readonly person: Person })[];

  constructor(private readonly ctx: FloorContext, private readonly mystery: Mystery) {
    const { scope, sound } = ctx;
    const { size, y } = CONFIG.roof.portrait;
    const sheet = new PictureSheet(scope, mystery.people.flatMap(({ traits }) => traits.map((picture) => ({ picture }))), "#8a5a3c");
    this.usables = mystery.people.map((person, i) => {
      const [side, z] = PLACES[i]!;
      const facing = (side * Math.PI) / 2;
      const x = side * WALL;
      const half = size * 1.65;
      scope.box("portrait", { minX: Math.min(x, x + side * 0.02), maxX: Math.max(x, x + side * 0.02), minY: y - size * 1.05, maxY: y + size * 0.65, minZ: z - half, maxZ: z + half }, "#8a5a3c", { solid: false });
      scope.box("portrait-post", { minX: x - 0.04 + side * 0.05, maxX: x + 0.04 + side * 0.05, minY: 0, maxY: y + size * 0.6, minZ: z - 0.05, maxZ: z + 0.05 }, "#5f3d26", { solid: false });
      person.traits.forEach((_, n) => sheet.flat(i * person.traits.length + n, { x: x - side * 0.02, y, z: z + (n - 1) * size * 1.05 }, facing, size));
      new TextPanel(scope, `portrait-${i}`, { width: size * 3, height: size * 0.36, size: 0.62, background: "#f7efd8", at: { x: x - side * 0.02, y: y - size * 0.78, z }, facing }).set(person.name, "#3a2a1c");
      return {
        person,
        spot: { x: x - side * 0.05, y: y - 0.1, z },
        label: `Name ${person.name.split(",")[0]} as the manager`,
        use: () => {
          this.named.push(i);
          if (person === mystery.manager) {
            this.found = person;
            sound.ding();
            ctx.say(this.firstTry ? "Correct. The doors will wait for you, once." : "Correct. I was only a guest, too.");
          } else {
            this.wrong.add(person);
            sound.thud();
            ctx.say("No. But thank you for noticing them.");
          }
        },
      };
    });
  }

  /** How many guesses so far. */
  get guesses(): number {
    return this.named.length;
  }

  /** Named without any guessing. */
  get firstTry(): boolean {
    return !!this.found && this.guesses === 1;
  }

  /** The player stands by one, looking at it. */
  get faced(): boolean {
    const { pos, yaw } = this.ctx.player;
    return PLACES.some(([side, z]) => {
      const [dx, dz] = [side * WALL - pos.x, z - pos.z];
      const far = Math.hypot(dx, dz);
      return far < CONFIG.roof.near && Math.sin(yaw) * dx + Math.cos(yaw) * dz > far * CONFIG.roof.facing;
    });
  }

  /** Everyone who could still be it. */
  get left(): readonly Usable[] {
    return this.found ? [] : this.usables.filter(({ person }) => !this.wrong.has(person));
  }

  get notebook() {
    const { found, mystery } = this;
    return {
      title: found ? `The manager is ${found.name}.` : "Who runs this place? Your first answer counts.",
      heading: "What the last guest wrote:", lines: mystery.pages, enough: false,
    };
  }
}
