import type { Picture } from "./art";

/** What the last guest wrote in lemon juice, in order, however many pages of it anyone finds. */
export const INK: readonly string[] = [
  "I write in lemon juice now. They read the other pages.",
  "I counted the windows from outside. There's one more floor than buttons.",
  "The elevator takes a little breath between nine and ten.",
  "I left my tools where only a patient guest would look.",
  "I found the rooms nobody cleans. I think I'll stay a while.",
  "The staff pretend not to see me. It's very polite of them.",
  "I'm sewing something large out of hotel sheets.",
  "It's nearly big enough. I only need somebody to finish my list.",
  "If you can read this, go up. I left it there for you.",
];

/** What the last guest hid behind loose panels, in order. */
export const STASH: readonly { readonly picture: Picture; readonly line: string }[] = [
  { picture: "key", line: "A key to a room that isn't on any floor plan." },
  { picture: "clock", line: "An alarm clock, set for never." },
  { picture: "mug", line: "A mug, still warm. Whoever hides these was just here." },
  { picture: "balloon", line: "A drawing of a balloon. The arrow says: up." },
  { picture: "hat", line: "A hat with a label: for whoever comes next." },
  { picture: "book", line: "A bill for one very long stay. It's unpaid." },
  { picture: "teddy", line: "A bear holding a sign: thank you for looking." },
];

/** Everything hidden like this in one run. */
export const HIDDEN = INK.length + STASH.length;

/** The hotel cat, each time you find it. */
export const CAT: readonly string[] = [
  "The cat allows it.",
  "It's the same cat. Don't ask how it got up here first.",
  "The cat blinks slowly. That's a five-star review.",
  "Purring. Somewhere below, the elevator purrs back.",
  "The cat has its own keycard. It won't share.",
  "The cat has already solved this room.",
  "It knows who the manager is. It isn't telling.",
  "No charge for petting. Check your bill anyway.",
  "The cat has been to 9½. The cat liked it.",
  "The cat approves of your shoes.",
  "The cat leaves by a door you can't find.",
  "The cat was hoping you'd bring sheets.",
  "The cat will see you on the roof.",
];

export type Hiding = "ink" | "panel" | "safe" | "cat";
export type Finds = Readonly<Record<Hiding, number>>;

/** How many of each there are in a whole run. */
export const TOTALS: Finds = { ink: INK.length, panel: STASH.length, safe: 13, cat: CAT.length };

/** What is hidden on the nth floor of a run, counting from 1. Each kind starts once its tool can be had. */
export function hidingOn(floor: number): Hiding[] {
  const within = (first: number, many: number): boolean => floor >= first && floor < first + many;
  // Every floor has a safe and a cat. Nobody needs a tool for either.
  return [...(within(4, INK.length) ? (["ink"] as const) : []), ...(within(7, STASH.length) ? (["panel"] as const) : []), ...(floor >= 1 ? (["safe", "cat"] as const) : [])];
}
