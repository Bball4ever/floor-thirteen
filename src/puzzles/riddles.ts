import type { Picture } from "./art";

/** "What am I?" Each line is true of one object here, and of no other. */
export const OBJECTS: Partial<Record<Picture, readonly string[]>> = {
  clock: ["I have two hands, and I can't clap.", "I run all day and never leave the room.", "My face never smiles, and everyone keeps checking it."],
  candle: ["I'm tall when I'm young and short when I'm old.", "Give me a light and I'll slowly disappear.", "I cry while I work, and I get shorter every night."],
  umbrella: ["I go up when the rain comes down.", "The worse the weather, the more I open up.", "I keep you dry and end up soaked."],
  comb: ["I have plenty of teeth and never bite.", "I use my teeth on your head. You thank me.", "I settle every tangle you wake up with."],
  needle: ["I have one eye and I can't see.", "I pull my long tail through every hole I make.", "I'm thin and sharp, and I hold your clothes together."],
  egg: ["You have to break me before you use me.", "I'm a room with no door. Someone hatches a way out.", "White outside, gold inside, and no lid anywhere."],
  bottle: ["I have a neck and no head.", "I need my cap on, or I spill everything.", "I offer you a drink and never take a sip."],
  chair: ["I have four legs and a back. I've never walked.", "Everyone turns their back on me, then stays a while.", "I'm always standing, so you don't have to."],
  book: ["I have a spine and no bones.", "I'm full of words and never say one.", "Open me and I'll take you far away without moving."],
  shoe: ["I have a tongue and I can't talk.", "I'm half of a pair. I only leave when you do.", "You tie me up, and then I carry you."],
  coin: ["I have a head and a tail, and no body.", "Flip me when you can't decide.", "I'm small, flat, round, and always worth picking up."],
  balloon: ["I'm full of air and afraid of pins.", "Hold my string, or you'll never see me again.", "I grow with every breath you give me."],
  key: ["I go in first, turn around, and let you in.", "Lose me and you'll be locked out of your own home."],
  scissors: ["Two rings that never married. I cut whatever comes between us.", "The more I close, the more pieces you have."],
  hammer: ["I hit things on the head and never say sorry.", "Nails are afraid of me."],
  ladder: ["I'm all steps, and I go nowhere by myself.", "Climb me to reach what you can't."],
  hat: ["I ride at the very top of you, and leave when you're polite.", "Pull a rabbit out of me."],
  glasses: ["I sit on your nose and hold on to your ears.", "You look right through me, and I don't mind."],
  teddy: ["I'm always stuffed, and I never eat.", "I know every secret from your bed, and tell nobody."],
  moon: ["I get thinner, then rounder, every month. I never eat.", "I borrow all my light and spend it at night."],
};
export const OBJECT_NAMES = Object.keys(OBJECTS) as Picture[];
