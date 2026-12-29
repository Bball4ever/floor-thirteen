import { CONFIG } from "../../src/config";
import type { Harness } from "./harness";

/** Does whatever comes next in a room's trail, the right way: presses it, or looks at it. Where size matters, at the right size. */
export function goOn({ game, player }: Pick<Harness, "game" | "player">): void {
  const { trail } = game.instance;
  if (game.floor.id === "budget-cuts") player.size = trail!.at === 0 ? 1 : CONFIG.budget.smallest;
  // The lamp there is for people on the ceiling.
  if (game.floor.id === "upside-down") player.gravity = trail!.at === 1 ? -1 : 1;
  const step = game.instance.nextStep!();
  if (step) step.use();
  else trail!.look!.see();
}

/** Follows every clue to the last one. */
export function solveAll(h: Pick<Harness, "game" | "player">): void {
  for (let i = 0; i < 300 && !h.game.instance.trail!.done; i++) goOn(h);
}
