import { CONFIG } from "../../src/config";
import type { Harness } from "./harness";

/** Does whatever comes next in a room's trail, the right way: presses it, or looks at it. Where size matters, at the right size. */
export function goOn({ game, player }: Pick<Harness, "game" | "player">): void {
  const { trail } = game.instance;
  const { size = 1, gravity = 1 } = trail!.links[trail!.at]!.needs ?? {};
  if (game.floor.id === "budget-cuts") player.size = trail!.done ? CONFIG.budget.smallest : size;
  player.gravity = gravity;
  const step = game.instance.nextStep!();
  if (step) step.use();
  else trail!.look!.see();
}

/** Follows every clue to the last one. */
export function solveAll(h: Pick<Harness, "game" | "player">): void {
  for (let i = 0; i < 300 && !h.game.instance.trail!.done; i++) goOn(h);
}
