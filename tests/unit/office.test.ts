import { expect, it } from "vitest";
import { SILENT } from "../../src/audio/sound";
import { makeRng } from "../../src/core/rng";
import office from "../../src/floors/perfectly-normal-office.floor";
import type { FloorInstance, Usable } from "../../src/floors/types";
import { CONFIG } from "../../src/config";
import { secondsAt } from "../../src/game/run";
import type { Picture } from "../../src/puzzles/art";
import { OBJECTS } from "../../src/puzzles/riddles";
import { WALL_RIDDLES } from "../../src/puzzles/wall-riddles";
import { goOn } from "./follow";
import { makeGame, turnTo } from "./harness";

it("Perfectly Normal Office never does anything to anyone, however they behave", () => {
  let noises = 0;
  let warnings = 0;
  const heard = () => void noises++;
  let shadows = 0;
  let dimmest = 1;
  for (const seed of ["a", "b", "c", "d"]) {
    const h = makeGame([office], { seed, sound: { ...SILENT, phone: heard, knock: heard, creak: heard, warning: () => void warnings++ } });
    const rng = makeRng(seed);
    h.open();
    for (let i = 0; i < 70; i++) {
      h.player.look(rng() * 3 - 1.5, 0);
      h.run(1, { forward: 1, sprint: rng() < 0.5, jump: rng() < 0.5 });
      if (h.hud().shadowLeft + h.hud().shadowRight > 0) shadows++;
      dimmest = Math.min(dimmest, h.game.light);
    }
    expect(h.pops).toEqual([]);
    expect(h.game.timer.left).toBeCloseTo(secondsAt(1, office) - 70, 0);
    h.game.jumpTo(office.id);
    expect(h.game.light).toBe(1);
  }
  // It does try to worry you, though. Never with darkness.
  expect(noises).toBeGreaterThan(10);
  // A warning always means something, so there is never one here.
  expect(warnings).toBe(0);
  expect(shadows).toBeGreaterThan(0);
  expect(dimmest).toBeGreaterThan(0.4);
});

it("chairs only turn while nobody is looking at them", () => {
  type Instance = FloorInstance & { chairs: { mesh: { position: { x: number; z: number }; rotation: { y: number } } }[] };
  let turned = 0;
  for (const seed of ["a", "b", "c", "d", "e", "f"]) {
    const h = makeGame([office], { seed });
    h.open();
    const { chairs } = h.game.instance as Instance;
    // Stand in front of the first desk and stare at its chair for the whole floor.
    const watched = chairs[0]!.mesh;
    h.player.place(watched.position.x, 0, watched.position.z - 2.2, 0);
    turnTo(h.player, watched.position.x, 0.6, watched.position.z);
    h.run(70);
    expect(watched.rotation.y).toBe(0);
    turned += chairs.filter(({ mesh }) => mesh.rotation.y !== 0).length;
  }
  expect(turned).toBeGreaterThan(3);
});

type Kind = "clocks" | "mugs" | "plants";
type Room = FloorInstance & {
  things: Record<Kind, unknown[]>;
  dials: { kind: Kind; value: number }[];
  doors: { open: boolean }[];
  staff: string[];
  last: string[];
  riddles: string[];
  hides: { riddle: string };
  lock: { open: boolean };
};

/** Who would say what, in the frames. */
const STAFF: [RegExp, string][] = [[/sideways/, "crab"], [/neck/, "giraffe"], [/tongue/, "frog"], [/bird/, "ostrich"], [/fins/, "fish"], [/stuffed/, "teddy bear"]];
/** Where a person would look, from the words of each riddle. */
const HIDES: [RegExp, string][] = [[/walks all over/, "rug"], [/breathe/, "air vent"], [/shade/, "lamp"], [/exactly the same/, "copier"], [/arms/, "armchair"]];

function enter(seed = "test") {
  const h = makeGame([office], { seed });
  h.open();
  const floor = h.game.instance as Room;
  /** Walks up to something from whichever side the way is clear, and presses the key. */
  const press = (match: string | RegExp, nth = 0): void => {
    const found = floor.usables!.filter(({ label }) => (typeof match === "string" ? label === match : match.test(label)));
    const usable = found[nth]! as Usable;
    expect(usable, String(match)).toBeDefined();
    const { spot, label } = usable;
    for (const [dx, dz] of [[0, -1.1], [0, 1.1], [1.1, 0], [-1.1, 0]] as const) {
      h.player.place(spot.x + dx, 0, spot.z + dz, 0);
      h.run(1 / 60);
      turnTo(h.player, spot.x, spot.y, spot.z);
      h.run(1 / 60);
      if (h.hud().prompt === label) return h.run(1 / 60, {}, true);
    }
    throw new Error(`Can't reach "${label}"`);
  };
  /** Solves each room from what can be seen in it, and nothing else. */
  const solve = [
    () => {
      const fits = HIDES.filter(([hint]) => hint.test(floor.clue!));
      expect(fits.length).toBe(1);
      press(new RegExp(`the ${fits[0]![1]}$`));
      expect(h.hud().carrying).toBe("key");
      press("Unlock the drawer");
      expect(h.hud().carrying).toBe("fuse");
      const count = (name: string) => h.scene.meshes.filter((mesh) => mesh.name === name);
      const copies = (name: string) => (count(name)[0] as unknown as { thinInstanceCount: number }).thinInstanceCount;
      const clocks = count("picture").filter(({ position, billboardMode }) => position.z > 0 && position.z < 8 && !billboardMode).length;
      [clocks, copies("mug"), copies("pot")].forEach((times, i) => {
        for (let n = floor.dials[i]!.value; n < times; n++) press("Turn the dial", i);
      });
      press("Put the fuse in");
      expect(h.hud().carrying).toBe(null);
    },
    () => {
      const says = STAFF.filter(([hint, name]) => hint.test(floor.clue!) && floor.staff.some((one) => name.startsWith(one)));
      expect(says.length).toBe(1);
      press(new RegExp(`the ${says[0]![1]}`));
      press("Pick up the candle");
      press("Hold the candle to the page");
      const kind = Object.entries(WALL_RIDDLES).find(([, lines]) => lines.some((line) => floor.clue!.includes(line)))![0];
      press(new RegExp(kind));
      const read = (pattern: RegExp) => floor.notebook!.lines.map((line) => line.match(pattern)).find(Boolean)!;
      const [, talk, side] = read(/opens (\d+) hours? (before|after)/);
      const total = Number(read(/arrives at (\d+)/)[1]) + Number(read(/starts (\d+) hour/)[1]) + Number(talk) * (side === "before" ? -1 : 1);
      const due = ((total + 11) % 12) + 1;
      for (let turns = 0; clock(h) !== due && turns < 12; turns++) press("Move the clock an hour");
      press("Try the door");
    },
    () => {
      for (const riddle of floor.riddles) {
        expect(floor.clue).toContain(riddle);
        const fits = floor.usables!.filter(({ label }) => OBJECTS[label.replace(/^Pick up the (teddy(?= bear)|\w+).*$/, "$1") as Picture]?.includes(riddle));
        expect(fits.length, riddle).toBe(1);
        press(fits[0]!.label);
        press(/^Put the .* here$/, 0);
      }
      const by = floor.clue!.includes("alphabet") ? (name: string) => name : (name: string) => name.length * (floor.clue!.includes("longest") ? -1 : 1);
      const sorted = [...floor.last].sort((a, b) => (by(a) < by(b) ? -1 : 1));
      expect(by(sorted[0]!)).not.toBe(by(sorted[1]!));
      press(`Answer: the ${sorted[0]!}`);
    },
  ];
  return { h, floor, press, solve };
}
const clock = (h: ReturnType<typeof makeGame>): number => Number.parseInt((h.game.instance as unknown as { time: string }).time);

it("can be solved from what is in each room, on every seed", () => {
  const answers = new Set<string>();
  for (let i = 0; i < 40; i++) {
    const { h, floor, solve } = enter(`escape-${i}`);
    answers.add(floor.dials.map(({ kind }) => floor.things[kind].length).join() + floor.hides.riddle);
    const clues = new Set<string>();
    solve.forEach((room, n) => {
      expect(floor.doors.filter((door) => door.open).length).toBe(Math.min(n, 2));
      clues.add(floor.clue!);
      room();
    });
    expect(clues.size).toBe(3);
    expect(h.pops).toEqual([]);
    expect(floor.lock.open).toBe(true);
    const { x, y, z } = h.game.cardSpot;
    h.player.place(x, 0, z - 1.1, 0);
    h.run(1 / 60);
    turnTo(h.player, x, y, z);
    h.run(1 / 60, {}, true);
    expect(h.game.hasCard).toBe(true);
  }
  expect(answers.size).toBeGreaterThan(20);
}, 20_000);

it("charges for every wrong try, and keeps the doors shut", () => {
  const { h, floor, press, solve } = enter();
  // Nothing to open the drawer or the fuse box with yet. Trying is free.
  press("The drawer needs a key");
  press("The fuse is missing");
  expect(h.pops).toEqual([]);
  const right = h.game.instance.nextStep!()!.label;
  press(floor.usables!.find(({ label }) => /^Look (under|behind|in) the/.test(label) && label !== right)!.label);
  expect(h.pops).toEqual(["-15"]);
  press(right);
  press("Unlock the drawer");
  press("Put the fuse in");
  expect(h.pops).toEqual(["-15", "-15"]);
  expect(h.hud().carrying).toBe("fuse");
  expect(floor.doors[0]!.open).toBe(false);
  h.player.place(0, 0, 7, 0);
  h.run(1, { forward: 1 });
  expect(h.player.pos.z).toBeLessThan(8);
  while (h.game.instance.nextStep!()!.label === "Turn the dial") h.game.instance.nextStep!()!.use();
  press("Put the fuse in");
  // The door sinks out of the way.
  h.player.place(0, 0, 7, 0);
  h.run(1.5, { forward: 1 });
  expect(h.player.pos.z).toBeGreaterThan(8.5);
  press("Try the door");
  while (floor.trail!.at < 4) goOn(h);
  press(/^Pick up the (?!candle)/);
  press(/^Hold the .* to the page$/);
  expect(h.pops.length).toBe(4);
  expect(h.hud().carrying).toBe(null);
  expect(floor.doors[1]!.open).toBe(false);
  while (floor.trail!.at < 7) goOn(h);
  // Something else on the first shelf comes straight back.
  press(/^Pick up the/, floor.usables!.filter(({ label }) => label.startsWith("Pick up")).findIndex((one) => one !== h.game.instance.nextStep!()));
  press(/^Put the .* here$/);
  expect(h.pops.length).toBe(5);
  expect(h.hud().carrying).toBe(null);
  expect(floor.lock.open).toBe(false);
  solve[2]!();
  expect(floor.lock.open).toBe(true);
}, 20_000);

it("puts down whatever is in hand when that part is over", () => {
  const { h, floor, press } = enter();
  while (floor.trail!.at < 4) goOn(h);
  press(/^Pick up the candle/);
  expect(h.hud().carrying).toBe("candle");
  // Straight to the last note, without warming the page.
  floor.trail!.links[5]!.step!.use();
  h.run(1 / 60);
  expect(h.hud().carrying).toBe(null);
});

it("gives at least 280 seconds, even last on Hard", () => {
  expect(secondsAt(12, office, [], CONFIG.difficulty.hard)).toBeGreaterThanOrEqual(280);
});
