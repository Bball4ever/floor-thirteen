import type { Picture } from "./art";

/** "What am I?" Each line is true of one object here, and of no other. */
export const OBJECTS: Partial<Record<Picture, readonly string[]>> = {
  clock: ["I have two hands, and I can't clap.", "I run all day and never leave the room."],
  candle: ["I'm tall when I'm young and short when I'm old.", "Give me a light and I'll slowly disappear."],
  umbrella: ["I go up when the rain comes down.", "The worse the weather, the more I open up."],
  comb: ["I have plenty of teeth and never bite.", "I use my teeth on your head. You thank me."],
  needle: ["I have one eye and I can't see.", "I pull my long tail through every hole I make."],
  egg: ["You have to break me before you use me.", "I'm a room with no door. Someone hatches a way out."],
  bottle: ["I have a neck and no head.", "I need my cap on, or I spill everything."],
  chair: ["I have four legs and a back. I've never walked.", "Everyone turns their back on me, then stays a while."],
  book: ["I have a spine and no bones.", "I'm full of words and never say one."],
  shoe: ["I have a tongue and I can't talk.", "I'm half of a pair. I only leave when you do."],
  coin: ["I have a head and a tail, and no body.", "Flip me when you can't decide."],
  balloon: ["I'm full of air and afraid of pins.", "Hold my string, or you'll never see me again."],
};
export const OBJECT_NAMES = Object.keys(OBJECTS) as Picture[];
