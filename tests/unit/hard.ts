import { expect, it } from "vitest";
import { CONFIG } from "../../src/config";
import { FLOORS } from "../../src/floors";
import store from "../../src/floors/department-store.floor";
import { secondsAt } from "../../src/game/run";
import { playFloor } from "./bots";
import { makeGame } from "./harness";
import { CAREFUL } from "./players";
import { play as finale } from "./players/floor-13";

const RUNS = 40;
type Player = (seed: string, spot: number, seconds: number) => { cleared: boolean };
const PLAYERS: [string, Player][] = [
  ...Object.entries(CAREFUL).map(([id, play]): [string, Player] => [id, (seed, spot, seconds) => play(seed, spot, { seconds })]),
  [store.id, (seed, spot, seconds) => playFloor(store, seed, { knowsSpot: false, looksBack: 0.75 }, spot, seconds)],
  ["floor-13", (seed, _spot, seconds) => finale({ sprint: false, minds: true, sees: 9 })(seed, seconds)],
];

/** Hard may be tight, but never hopeless. Split over several files, because files run side by side. */
export function checkHard(part: number, parts: number): void {
  it.each(PLAYERS.filter((_, i) => i % parts === part))("%s can be cleared by a careful player on Hard's shortest clock", (id, play) => {
    const floor = FLOORS.find((one) => one.id === id)!;
    const spots = makeGame([floor]).game.instance.cardSpots.length;
    const seconds = secondsAt(12, floor, [], CONFIG.difficulty.hard);
    let wins = 0;
    for (let i = 0; i < RUNS; i++) wins += Number(play(`hard-${i}`, i % spots, seconds).cleared);
    expect(wins / RUNS).toBeGreaterThanOrEqual(0.5);
    // Floor 13 takes most of a minute to play this often, and longer on a slow computer.
  }, 180_000);
}
