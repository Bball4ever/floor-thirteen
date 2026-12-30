import lostAndFound from "../../../src/floors/lost-and-found.floor";
import type { Lamp } from "../../../src/floors/fixtures";
import type { Hiding } from "../../../src/floors/hiding";
import type { Picture } from "../../../src/puzzles/art";
import type { Order } from "../../../src/puzzles/locks";
import type { Decoy, FloorInstance } from "../../../src/floors/types";
import { secondsAt } from "../../../src/game/run";
import { drive, type Extra, type Plan } from "../drive";
import { makeGame, turnTo } from "../harness";

export interface Card extends Decoy { side: number; color: number; symbol: number; stripes: number }
export type Instance = FloorInstance & { cards: Card[]; tables: { x: number; z: number }[]; wall: string[]; lamps: Lamp[]; hidden: Record<"chairs" | "cabinet" | "shades" | "pots" | "frames", Hiding> & { order: Order }; seen: { file: string; filed: string; waiting: string[]; hung: Picture[]; log: string; framed: Picture[]; answer: Picture } };
export const SECONDS = secondsAt(12, lostAndFound);

export function start(seed = "test") {
  const h = makeGame([lostAndFound], { seed });
  h.open();
  return { h, floor: h.game.instance as Instance };
}

/** Where someone stands to look at a card. */
export const beside = (card: Card) => ({ x: card.spot.x, z: card.spot.z + card.side * 0.7 });

/** Stands in front of a card, on the side it faces, and looks at it. */
export function faceCard(h: ReturnType<typeof makeGame>, card: Card): void {
  const { x, z } = beside(card);
  h.player.place(x, 0, z, 0);
  h.run(0.1);
  turnTo(h.player, card.spot.x, card.spot.y, card.spot.z);
}

/** Follows the clues, then checks every card of the right color it comes across. */
export const play = (seed: string, spot: number, extra: Extra = {}) =>
  drive<Instance>(lostAndFound, { seed, spot, seconds: SECONDS, ...extra }, (state) => {
    const { h, floor, rng } = state;
    const real = floor.cards.find((card) => !floor.decoys!.includes(card))!;
    // Color shows from across the room, so only those are worth walking up to.
    const left = new Set(floor.cards.filter((card) => card.color === real.color));
    let solve = 2 + rng() * 4;
    let busy = 0;
    let found = false;
    return (): Plan => {
      if (h.game.hasCard) return {};
      const { x, z } = h.player.pos;
      const far = (p: { x: number; z: number }): number => Math.hypot(p.x - x, p.z - z);
      if ((busy -= 0.25) > 0) return { wait: true };
      if (floor.nextStep!()) return { sprint: true };
      // Putting the three together.
      if ((solve -= 0.25) > 0) return { wait: true };
      if (found) return { goal: far(beside(real)) < 0.6 ? undefined : beside(real) };
      // Close enough to make out the shape and the stripes.
      const near = [...left].filter((card) => far(beside(card)) < 1.6);
      if (near.length) {
        for (const card of near) left.delete(card);
        found = near.includes(real);
        busy = 0.5 * near.length;
        return { wait: true };
      }
      return { goal: beside([...left].sort((a, b) => far(beside(a)) - far(beside(b)))[0]!), sprint: true };
    };
  });
