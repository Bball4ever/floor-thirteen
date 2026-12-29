import { CONFIG } from "../config";
import type { Picture } from "./art";

/** "What am I?" Each line is true of one object here, and of no other. */
export const OBJECTS: Partial<Record<Picture, readonly string[]>> = {
  clock: ["I have two hands, and I can't clap.", "I run all day and never leave the room.", "My face never smiles, and everyone keeps checking it.", "I count all day and never get past twelve."],
  candle: ["I'm tall when I'm young and short when I'm old.", "Give me a light and I'll slowly disappear.", "I cry while I work, and I get shorter every night.", "Blow on me once and I'm out."],
  umbrella: ["I go up when the rain comes down.", "The worse the weather, the more I open up.", "I keep you dry and end up soaked.", "You open me outside and leave me dripping inside."],
  comb: ["I have plenty of teeth and never bite.", "I use my teeth on your head. You thank me.", "I settle every tangle you wake up with.", "Your hair has to get through me before you go out."],
  needle: ["I have one eye and I can't see.", "I pull my long tail through every hole I make.", "I'm thin and sharp, and I hold your clothes together.", "Drop me in a haystack and you'll never find me."],
  egg: ["You have to break me before you use me.", "I'm a room with no door. Someone hatches a way out.", "White outside, gold inside, and no lid anywhere.", "All the king's men couldn't put me back together."],
  bottle: ["I have a neck and no head.", "I need my cap on, or I spill everything.", "I offer you a drink and never take a sip.", "Shake me before you open me, and you'll be sorry."],
  chair: ["I have four legs and a back. I've never walked.", "Everyone turns their back on me, then stays a while.", "I'm always standing, so you don't have to.", "Take me away at the right moment and somebody hits the floor."],
  book: ["I have a spine and no bones.", "I'm full of words and never say one.", "Open me and I'll take you far away without moving.", "You're closest to the end of me when my right side is thin."],
  shoe: ["I have a tongue and I can't talk.", "I'm half of a pair. I only leave when you do.", "You tie me up, and then I carry you.", "I've walked every street you have, always underneath you."],
  coin: ["I have a head and a tail, and no body.", "Flip me when you can't decide.", "I'm small, flat, round, and always worth picking up.", "I've been spent a thousand times and I'm still here."],
  balloon: ["I'm full of air and afraid of pins.", "Hold my string, or you'll never see me again.", "I grow with every breath you give me.", "Let go of me at a party and I'll be on the ceiling."],
  key: ["I go in first, turn around, and let you in.", "Lose me and you'll be locked out of your own home.", "I'm small, but the whole house opens for me."],
  scissors: ["Two rings that never married. I cut whatever comes between us.", "The more I close, the more pieces you have.", "I only open up so I can snap shut."],
  hammer: ["I hit things on the head and never say sorry.", "Nails are afraid of me.", "Hold me by the handle and mind your thumb."],
  ladder: ["I'm all steps, and I go nowhere by myself.", "Climb me to reach what you can't.", "The higher you go on me, the less you like looking down."],
  hat: ["I ride at the very top of you, and leave when you're polite.", "Pull a rabbit out of me.", "I keep your head warm and your hair flat."],
  glasses: ["I sit on your nose and hold on to your ears.", "You look right through me, and I don't mind.", "I have two lenses and no camera."],
  teddy: ["I'm always stuffed, and I never eat.", "I know every secret from your bed, and tell nobody.", "I'm a bear with no teeth, made for hugs."],
  moon: ["I get thinner, then rounder, every month. I never eat.", "I borrow all my light and spend it at night.", "The sea follows me around, and I never touch it."],
};
/** The ones short enough for the top of the screen. */
export const brief = (riddles: readonly string[]): string[] => riddles.filter((line) => line.split(" ").length <= CONFIG.fixtures.riddleWords);
export const OBJECT_NAMES = Object.keys(OBJECTS) as Picture[];
