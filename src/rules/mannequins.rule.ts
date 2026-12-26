import { CONFIG } from "../config";
import { Mannequins } from "../entities/mannequins";
import type { StackedRule } from "./types";

const mannequins: StackedRule = {
  id: "mannequins",
  name: "Mannequins",
  line: "The staff only work when nobody's watching.",
  attach(ctx, floor) {
    const crowd = new Mannequins(ctx, floor.bounds, CONFIG.stacked.mannequins, {
      height: floor.height,
      roam: floor.roam?.bind(floor),
      ignores: floor.gates,
      cards: floor.cardSpots,
    });
    return { crowd, update: (dt: number) => crowd.update(dt), onHit: () => crowd.sendHome() };
  },
};

export default mannequins;
