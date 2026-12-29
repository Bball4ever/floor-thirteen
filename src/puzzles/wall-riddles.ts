import type { Kind } from "../floors/fixtures";

/** "What am I?" for things on walls. Each line is true of one of them, and of no other. */
export const WALL_RIDDLES: Record<Kind, readonly string[]> = {
  clock: ["I have two hands, and I can't clap.", "My face never smiles, and everyone keeps checking it."],
  mirror: ["I copy everything you do, the wrong way around.", "You look at me and only ever see yourself."],
  telephone: ["I ring, and nobody marries me.", "Pick me up and I'll talk your ear off."],
  map: ["I have cities with no houses, and rivers with no water.", "I show you the whole world and never leave the wall."],
  calendar: ["My days are numbered.", "I have twelve months, and then you replace me."],
  bell: ["I have a tongue, and I only speak when you pull my cord.", "Tug on me and I sing one note."],
  vent: ["I breathe all day for the whole building.", "I'm full of holes, and all I hold is a draft."],
  fish: ["I'm a long way from water, and I never blink.", "I was caught once. Now I only hang around."],
  barometer: ["I know about the storm before you do.", "I feel the pressure, and I tell you if it'll rain."],
  coat: ["I have two sleeves and no arms of my own.", "I wait on a hook all day to keep you warm."],
};
