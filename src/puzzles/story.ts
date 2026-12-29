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

export type Hiding = "ink" | "panel" | "safe";

/** What is hidden on the nth floor of a run, counting from 1. Each kind starts once its tool can be had. */
export function hidingOn(floor: number): Hiding[] {
  const within = (first: number, many: number): boolean => floor >= first && floor < first + many;
  // Every floor has a safe. Nobody needs a tool to think.
  return [...(within(4, INK.length) ? (["ink"] as const) : []), ...(within(7, STASH.length) ? (["panel"] as const) : []), ...(floor >= 1 ? (["safe"] as const) : [])];
}
