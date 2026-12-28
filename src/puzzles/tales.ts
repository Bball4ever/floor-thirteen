import type { Picture } from "./art";

/** A story nearly everyone knows. Its summary says everything the puzzles ask, for anyone who doesn't. */
export interface Tale {
  /** Broken where the sign breaks. */
  readonly title: string;
  /** What the back cover says. */
  readonly summary: string;
  /** Said in this story, and in none of the others. */
  readonly quote: string;
  /** What it is missing. */
  readonly thing: Picture;
  /** Something to count, and how many there are. */
  readonly count: { readonly label: string; readonly many: number };
}

export const TALES: readonly Tale[] = [
  {
    title: "GOLDILOCKS", thing: "bowl", quote: "This one is too hot. This one is too cold.", count: { label: "ANGRY\nBEARS", many: 3 },
    summary: "A girl walks into an empty house. She tries every bowl of porridge until one is just right. Then the three bears come home.",
  },
  {
    title: "THE THREE\nLITTLE PIGS", thing: "brick", quote: "Let me in, or I'll huff and I'll puff!", count: { label: "HOUSES\nBLOWN DOWN", many: 2 },
    summary: "Three brothers build three houses. A wolf blows down the straw one and the stick one. The brick one stays up.",
  },
  {
    title: "CINDERELLA", thing: "slipper", quote: "Be home before midnight.", count: { label: "MEAN\nSTEPSISTERS", many: 2 },
    summary: "Two mean stepsisters keep a girl from the ball. Magic gets her there until twelve. She runs, and leaves a glass slipper behind.",
  },
  {
    title: "LITTLE RED\nRIDING HOOD", thing: "basket", quote: "What big teeth you have!", count: { label: "WOLVES\nIN BED", many: 1 },
    summary: "A girl carries a basket of food to her grandmother. One wolf gets there first, puts on a nightcap, and climbs into the bed.",
  },
  {
    title: "SNOW WHITE", thing: "apple", quote: "Mirror, mirror, on the wall.", count: { label: "SMALL\nROOMMATES", many: 7 },
    summary: "A queen asks her mirror who is the fairest. A girl hides in the woods with seven dwarfs, until a poisoned apple finds her.",
  },
  {
    title: "JACK AND THE\nBEANSTALK", thing: "beans", quote: "Fee, fi, fo, fum!", count: { label: "COWS\nTRADED", many: 1 },
    summary: "A boy trades his only cow for magic beans. By morning he can climb to the clouds, where a giant smells him coming.",
  },
  {
    title: "HANSEL\nAND GRETEL", thing: "gingerbread", quote: "Who is nibbling at my house?", count: { label: "LOST\nCHILDREN", many: 2 },
    summary: "Two lost children find a house made of gingerbread and start eating it. The witch inside is hungry, too.",
  },
  {
    title: "THE TORTOISE\nAND THE HARE", thing: "medal", quote: "Slow and steady wins the race.", count: { label: "NAPS TAKEN\nTOO SOON", many: 1 },
    summary: "A fast runner laughs at a slow one. He is so far ahead that he takes one nap. He wakes up without a medal.",
  },
  {
    title: "RAPUNZEL", thing: "comb", quote: "Let down your hair!", count: { label: "STAIRS IN\nTHE TOWER", many: 0 },
    summary: "A girl lives in a tower with no door and no stairs at all. The only way up is her very, very long hair.",
  },
];
/** The title on one line, the way someone would say it. */
export const nameOfTale = ({ title }: Tale): string => title.replace("\n", " ");
