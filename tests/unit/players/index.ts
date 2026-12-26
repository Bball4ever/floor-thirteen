import store from "../../../src/floors/department-store.floor";
import { playFloor } from "../bots";
import type { Extra, Result } from "../drive";
import { play as budgetCuts } from "./budget-cuts";
import { play as chessClub } from "./chess-club";
import { play as copycat } from "./copycat";
import { play as longHallway } from "./long-hallway";
import { play as lostAndFound } from "./lost-and-found";
import { play as motionLights } from "./motion-lights";
import { play as quietPlease } from "./quiet-please";
import { play as smallTalk } from "./small-talk";
import { play as upsideDown } from "./upside-down";
import { play as wetFloor } from "./wet-floor";

type Play = (seed: string, spot: number, extra?: Extra) => Pick<Result, "cleared" | "hits">;

/** Someone who understands each floor's own rule, by floor id. */
export const CAREFUL: Record<string, Play> = {
  "department-store": (seed, spot, extra) =>
    playFloor(store, seed, { knowsSpot: false, looksBack: 0.9, backsOut: true }, spot, extra?.seconds ?? 45, extra?.rules),
  "upside-down": upsideDown(1),
  "chess-club": chessClub(0.9, true),
  "motion-lights": motionLights(0.3),
  "quiet-please": quietPlease(0.6, false),
  "wet-floor": wetFloor(true),
  "budget-cuts": budgetCuts(true),
  copycat: copycat(true),
  "long-hallway": longHallway,
  "lost-and-found": lostAndFound,
  "small-talk": smallTalk(true, false),
};
