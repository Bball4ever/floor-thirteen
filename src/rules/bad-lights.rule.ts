import { CONFIG } from "../config";
import type { StackedRule } from "./types";

const badLights: StackedRule = {
  id: "bad-lights",
  name: "Bad Lights",
  line: "Maintenance knows about the lights. Maintenance is scared.",
  attach(ctx) {
    const c = CONFIG.badLights;
    const between = ([from = 0, to = 0]: readonly number[]): number => from + (to - from) * ctx.rng();
    let level = 1;
    let left = between(c.steady);
    /** Flickers still to come in this burst. */
    let flickers = 0;
    return {
      update(dt: number) {
        left -= dt;
        if (left <= 0) {
          if (level < 1) {
            level = 1;
            left = flickers > 0 ? c.gap : between(c.steady);
          } else {
            if (flickers === 0) flickers = 1 + Math.floor(ctx.rng() * c.mostFlickers);
            flickers--;
            level = c.dimmest + (c.dimmer - c.dimmest) * ctx.rng();
            // A burst ends on a longer dim stretch.
            left = flickers > 0 ? c.flicker : between(c.dim);
          }
        }
        ctx.setLight(level);
      },
    };
  },
};

export default badLights;
