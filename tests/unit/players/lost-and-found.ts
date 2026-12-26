import lostAndFound from "../../../src/floors/lost-and-found.floor";
import type { Decoy, FloorInstance } from "../../../src/floors/types";
import { secondsAt } from "../../../src/game/run";
import { drive, type Extra, type Plan } from "../drive";
import { makeGame, turnTo } from "../harness";

export interface Card extends Decoy { color: number; symbol: number; stripes: number }
export type Instance = FloorInstance & { cards: Card[]; wanted: string };
export const SECONDS = secondsAt(12, lostAndFound);

export function start(seed = "test") {
  const h = makeGame([lostAndFound], { seed });
  h.open();
  return { h, floor: h.game.instance as Instance };
}

/** Stands in front of a card, on the side it faces, and looks at it. */
export function faceCard(h: ReturnType<typeof makeGame>, card: Card): void {
  const table = [5, 8.4, 11.8, 15.2, 18.6].sort((a, b) => Math.abs(a - card.spot.z) - Math.abs(b - card.spot.z))[0]!;
  const side = Math.sign(card.spot.z - table);
  h.player.place(card.spot.x, 0, table + side * 0.95, 0);
  h.run(0.1);
  turnTo(h.player, card.spot.x, card.spot.y, card.spot.z);
}

/** Reads the poster, then looks at each card of that color in turn. */
export const play = (seed: string, spot: number, extra: Extra = {}) =>
  drive<Instance>(lostAndFound, { seed, spot, seconds: SECONDS, ...extra }, (state) => {
    const { h, floor, rng } = state;
    const real = floor.cards.find((card) => !floor.decoys!.includes(card))!;
    const table = floor.cards.filter((card) => card.color === real.color);
    const looked = new Set<Card>();
    const middle = table.reduce((sum, card) => sum + card.spot.z, 0) / table.length;
    const beside = (card: Card) => ({ x: card.spot.x, z: middle + Math.sign(card.spot.z - middle) * 1 });
    const slow = 2 + rng() * 2;
    let studied = 0;
    return (): Plan => {
      if (h.game.hasCard) return {};
      if (state.time < slow) return { wait: true };
      const { x, z } = h.player.pos;
      const here = table.filter((card) => !looked.has(card) && Math.hypot(beside(card).x - x, beside(card).z - z) < 1);
      if (here.length) {
        // Half a second to make out each card.
        if ((studied += 0.25) >= 0.5) {
          studied = 0;
          looked.add(here[0]!);
        }
        if (!looked.has(real)) return { wait: true };
      }
      if (looked.has(real)) return { goal: Math.hypot(beside(real).x - x, beside(real).z - z) < 0.6 ? undefined : beside(real) };
      const next = table.filter((card) => !looked.has(card)).sort((a, b) => Math.hypot(beside(a).x - x, beside(a).z - z) - Math.hypot(beside(b).x - x, beside(b).z - z))[0]!;
      return { goal: beside(next), sprint: true };
    };
  });
