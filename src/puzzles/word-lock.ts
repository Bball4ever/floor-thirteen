import type { Rng } from "../core/rng";
import { TextPanel } from "../core/text-panel";
import { beside, type WallAt } from "../floors/fixtures";
import type { FloorContext, Usable } from "../floors/types";
import { shuffled } from "./card-choice";

/** What each wheel can show. Never right before anyone has touched it. */
export function makeWheels(rng: Rng, word: string, from: string, many: number): string[][] {
  return [...word].map((letter) => {
    const others = shuffled(rng, [...from].filter((one) => one !== letter)).slice(0, many - 1);
    const wheel = shuffled(rng, [letter, ...others]);
    return wheel[0] === letter ? [...wheel.slice(1), letter] : wheel;
  });
}

/** A word on a wall, a wheel to a letter. */
export class WordLock {
  readonly usables: readonly Usable[];
  private readonly turned: number[];

  constructor({ scope, sound }: FloorContext, at: WallAt, readonly word: string, private readonly wheels: readonly (readonly string[])[], apart = 0.46) {
    this.turned = wheels.map(() => 0);
    this.usables = wheels.map((wheel, i): Usable => {
      const place = beside(at, (i - (wheels.length - 1) / 2) * apart);
      const sign = new TextPanel(scope, `letter-${i}`, { width: apart * 0.83, height: apart, size: 0.75, background: "#f7efd8", frame: "#8a5a3c", at: beside(place, 0, 0, 0.01), facing: at.facing });
      sign.set(wheel[0]!, "#3a2a1c");
      const { turned } = this;
      return {
        spot: beside(place, 0, 0, 0.04),
        get label() {
          return `Turn the ${wheel[turned[i]!]}`;
        },
        use() {
          turned[i] = (turned[i]! + 1) % wheel.length;
          sign.set(wheel[turned[i]!]!, "#3a2a1c");
          sound.tick();
        },
      };
    });
  }

  private right(i: number): boolean {
    return this.wheels[i]![this.turned[i]!] === this.word[i];
  }

  get done(): boolean {
    return this.wheels.every((_, i) => this.right(i));
  }

  get step(): Usable | null {
    return this.usables.find((_, i) => !this.right(i)) ?? null;
  }
}
