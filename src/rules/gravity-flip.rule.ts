import { GravityFlip } from "../entities/gravity-flip";
import type { StackedRule } from "./types";

const gravityFlip: StackedRule = {
  id: "gravity-flip",
  name: "Gravity Flip",
  line: "Mind your head. And the ceiling.",
  attach: (ctx) => new GravityFlip(ctx),
};

export default gravityFlip;
