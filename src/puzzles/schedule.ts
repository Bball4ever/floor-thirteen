import { pick, type Rng } from "../core/rng";
import { shuffled } from "./card-choice";

/** What a clock shows, for any whole number of hours. */
export const onTheClock = (hour: number): number => ((((hour - 1) % 12) + 12) % 12) + 1;
export const asTime = (hour: number): string => `${onTheClock(hour)}:00`;
const hours = (n: number): string => `${n} ${n === 1 ? "hour" : "hours"}`;

export interface Schedule {
  /** Three notes. Each only makes sense with the others. */
  readonly notes: readonly [string, string, string];
  readonly starts: number;
  readonly asleep: number;
}

/** Every way to end up at this hour without passing any hour that is on another card. */
function schedules(due: number, shown: readonly number[]): Schedule[] {
  const found: Schedule[] = [];
  for (const nap of [2, 3, 4]) for (const gap of [1, 2, 3]) for (const before of [true, false]) {
    const asleep = before ? due + gap : due - gap;
    const starts = onTheClock(asleep - nap);
    // Someone halfway through never finds a card that seems to agree with them.
    if ([starts, onTheClock(asleep)].some((hour) => shown.includes(hour))) continue;
    found.push({
      starts,
      asleep: onTheClock(asleep),
      notes: [
        `The night guard started at ${starts}:00.`,
        `The guard fell asleep ${hours(nap)} after starting.`,
        `The lights went out ${hours(gap)} ${before ? "before" : "after"} the guard fell asleep.`,
      ],
    });
  }
  return found;
}

/** Three notes that lead to this hour, and to no other card. */
export const writeSchedule = (rng: Rng, due: number, shown: readonly number[]): Schedule => pick(rng, schedules(due, shown));

/** Hours for the cards. Whichever turns out to be real, there are several sets of notes for it. */
export function pickHours(rng: Rng, count: number): number[] {
  for (;;) {
    const shown = shuffled(rng, Array.from({ length: 12 }, (_, i) => i + 1)).slice(0, count);
    if (shown.every((due) => schedules(due, shown).length >= 3)) return shown;
  }
}
