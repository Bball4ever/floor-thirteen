/** A story nearly everyone knows. Its summary says everything the puzzles ask, for anyone who doesn't. */
export interface Tale {
  /** Broken where the sign breaks. */
  readonly title: string;
  /** What the librarian calls it in a hurry. */
  readonly short: string;
  /** What the back cover says. */
  readonly summary: string;
  /** Said in this story, and in none of the others. */
  readonly quote: string;
  /** How it ends, in a few words, and true of no other. */
  readonly ending: string;
  /** Something to count, and how many there are. */
  readonly count: { readonly label: string; readonly many: number };
}

export const TALES: readonly Tale[] = [
  {
    title: "GOLDILOCKS", short: "Goldilocks", ending: "She ran home and never finished breakfast.", quote: "This one is too hot. This one is too cold.", count: { label: "ANGRY\nBEARS", many: 3 },
    summary: "A girl tries three bears' porridge. Too hot, too cold, just right.",
  },
  {
    title: "THE THREE\nLITTLE PIGS", short: "The Pigs", ending: "The house of bricks is still standing.", quote: "Let me in, or I'll huff and I'll puff!", count: { label: "HOUSES\nBLOWN DOWN", many: 2 },
    summary: "The wolf blows down two houses. The one made of brick stays up.",
  },
  {
    title: "CINDERELLA", short: "Cinderella", ending: "The shoe fit.", quote: "Be home before midnight.", count: { label: "MEAN\nSTEPSISTERS", many: 2 },
    summary: "A girl with two mean stepsisters has until midnight, and loses a shoe.",
  },
  {
    title: "LITTLE RED\nRIDING HOOD", short: "Red Riding Hood", ending: "Grandmother got her bed back.", quote: "What big teeth you have!", count: { label: "WOLVES\nIN BED", many: 1 },
    summary: "A girl visits her grandmother, and finds one wolf in the bed.",
  },
  {
    title: "SNOW WHITE", short: "Snow White", ending: "Seven little men waved goodbye.", quote: "Mirror, mirror, on the wall.", count: { label: "SMALL\nROOMMATES", many: 7 },
    summary: "A queen with a talking mirror hunts a girl, who hides with seven dwarfs.",
  },
  {
    title: "JACK AND THE\nBEANSTALK", short: "Jack", ending: "The giant came down very fast.", quote: "Fee, fi, fo, fum!", count: { label: "COWS\nTRADED", many: 1 },
    summary: "A boy trades his only cow for beans, and climbs up to a giant.",
  },
  {
    title: "HANSEL\nAND GRETEL", short: "Hansel and Gretel", ending: "They never ate a house again.", quote: "Who is nibbling at my house?", count: { label: "LOST\nCHILDREN", many: 2 },
    summary: "Two lost children eat a house made of gingerbread. The witch minds.",
  },
  {
    title: "THE TORTOISE\nAND THE HARE", short: "The Tortoise", ending: "The slow one won.", quote: "Slow and steady wins the race.", count: { label: "NAPS TAKEN\nTOO SOON", many: 1 },
    summary: "A fast runner takes one nap in a race. The slow one wins.",
  },
  {
    title: "RAPUNZEL", short: "Rapunzel", ending: "After that, she kept her hair short.", quote: "Let down your hair!", count: { label: "STAIRS IN\nTHE TOWER", many: 0 },
    summary: "A girl lives in a tower with no stairs. Her hair is the way up.",
  },
];
/** The title on one line, the way someone would say it. */
export const nameOfTale = ({ title }: Tale): string => title.replace("\n", " ");
