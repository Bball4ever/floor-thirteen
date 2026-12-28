import { pick, type Rng } from "../core/rng";
import type { Picture } from "./art";
import { shuffled } from "./card-choice";

interface Trait {
  readonly picture: Picture;
  /** What the manager does if this fits them, and what they don't do if it doesn't. */
  readonly does: string;
  readonly not: string;
}

/** Three things about everybody: what they wear, carry and keep on their desk. */
export const TRAITS: readonly (readonly Trait[])[] = [
  [
    { picture: "hat", does: "wears a hat", not: "never wears a hat" },
    { picture: "glasses", does: "wears glasses", not: "never wears glasses" },
    { picture: "tie", does: "wears a tie", not: "never wears a tie" },
  ],
  [
    { picture: "key", does: "carries a key", not: "never carries a key" },
    { picture: "book", does: "carries a book", not: "never carries a book" },
    { picture: "umbrella", does: "carries an umbrella", not: "never carries an umbrella" },
  ],
  [
    { picture: "fish", does: "keeps a fish", not: "doesn't keep a fish" },
    { picture: "plant", does: "keeps a plant", not: "doesn't keep a plant" },
    { picture: "mug", does: "keeps a mug", not: "doesn't keep a mug" },
  ],
];

const STAFF = ["Moss, the porter", "Vale, the cook", "Finch, the cleaner", "Reed, the clerk", "Holt, the plumber", "Crane, the pianist"] as const;

/** True, and no help at all. */
export const ASIDES = [
  "The manager was a guest here once. So was everyone.", "The manager hums in the stairwell. We have no stairwell.", "The manager signs everything in green ink.",
  "The manager has the best room. It has no door.", "The manager knew my name. I never gave it.", "The manager is fond of you. That isn't good news.",
  "Somebody saw the manager yawn. The lights went out.", "The manager eats breakfast at night.", "I've been here nine nights. Or one long one.",
  "My watch stopped on the first floor. I didn't.", "They offered me a job today. I said I'd think about it.", "The manager is never in the elevator. Ask why.",
];

export interface Person {
  readonly name: string;
  /** One from each kind of trait. */
  readonly traits: readonly Picture[];
}

export interface Mystery {
  readonly people: readonly Person[];
  /** Who it is. */
  readonly manager: Person;
  /** One for every floor, in order. A few of them matter. */
  readonly pages: readonly string[];
  /** The ones that matter. */
  readonly clues: readonly string[];
}

interface Clue {
  text: string;
  fits(person: Person): boolean;
}

/** Everything true that the last guest could have written about the manager's things. */
function everyClue(manager: Person): Clue[] {
  const all = TRAITS.flat();
  const clues: Clue[] = [];
  for (const [i, a] of all.entries()) {
    const has = (person: Person): boolean => person.traits.includes(a.picture);
    clues.push({ text: `The manager ${a.not}.`, fits: (person) => !has(person) });
    for (const b of all.slice(i + 1)) {
      // Two of the same kind never go together anyway.
      if (TRAITS.some((kind) => kind.includes(a) && kind.includes(b))) continue;
      const both = (person: Person): number => Number(has(person)) + Number(person.traits.includes(b.picture));
      clues.push(
        { text: `The manager either ${a.does} or ${b.does}. Never both.`, fits: (person) => both(person) === 1 },
        { text: `Nobody who ${a.does} and ${b.does} is the manager.`, fits: (person) => both(person) < 2 },
      );
    }
  }
  return clues.filter(({ fits }) => fits(manager));
}

const HOW_MANY = 4;

/** Four clues that settle it, and that all have to be found. */
function fourClues(rng: Rng, people: readonly Person[], manager: Person): Clue[] | null {
  const left = (clues: readonly Clue[]): number => people.filter((person) => clues.every(({ fits }) => fits(person))).length;
  const chosen: Clue[] = [];
  for (const clue of shuffled(rng, everyClue(manager))) {
    const after = left([...chosen, clue]);
    const last = chosen.length === HOW_MANY - 1;
    if (after === left(chosen) || (last ? after > 1 : after < 2)) continue;
    chosen.push(clue);
    if (last) break;
  }
  const needed = chosen.length === HOW_MANY && chosen.every((clue) => left(chosen.filter((one) => one !== clue)) > 1);
  return needed ? chosen : null;
}

/** Who runs the building this time, and what the last guest wrote about it on each floor. */
export function makeMystery(rng: Rng, floors: number): Mystery {
  for (;;) {
    const seen = new Set<string>();
    const people = shuffled(rng, STAFF).map((name): Person => {
      for (;;) {
        const traits = TRAITS.map((kind) => pick(rng, kind).picture);
        if (seen.has(traits.join())) continue;
        seen.add(traits.join());
        return { name, traits };
      }
    });
    const manager = pick(rng, people);
    const clues = fourClues(rng, people, manager)?.map(({ text }) => text);
    if (!clues) continue;
    const pages = shuffled(rng, [...clues, ...shuffled(rng, ASIDES).slice(0, Math.max(0, floors - clues.length))]);
    return { people, manager, pages, clues };
  }
}
