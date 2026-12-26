import { CONFIG } from "../config";
import { Copycat } from "../entities/copycat";
import type { StackedRule } from "./types";

const copycat: StackedRule = {
  id: "copycat",
  name: "Copycat",
  line: "Someone here really admires your footsteps.",
  attach(ctx) {
    const copy = new Copycat(ctx, "#c2477f", CONFIG.stacked.copyDelay);
    return { copy, update: (dt: number) => copy.update(dt), onHit: () => copy.reset() };
  },
};

export default copycat;
