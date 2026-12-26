import type { FloorContext, FloorInstance } from "../floors/types";

export type RuleId = "mannequins" | "gravity-flip" | "copycat" | "bad-lights";

/**
 * A rule that can be added on top of another floor. One `*.rule.ts` file in this folder each.
 * A floor lists the ones that may be added to it in `allows`.
 */
export interface StackedRule {
  id: RuleId;
  name: string;
  /** Goes under the floor's riddle. */
  line: string;
  /** Called once the floor is built. Everything built through `ctx.scope` is cleaned up with the floor. */
  attach(ctx: FloorContext, floor: FloorInstance): LiveRule;
}

export interface LiveRule {
  update(dt: number): void;
  /** Runs after a hit lands and the player is back at the doorway. */
  onHit?(): void;
}
