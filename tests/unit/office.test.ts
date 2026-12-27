import { expect, it } from "vitest";
import { SILENT } from "../../src/audio/sound";
import { makeRng } from "../../src/core/rng";
import office from "../../src/floors/perfectly-normal-office.floor";
import type { FloorInstance, Usable } from "../../src/floors/types";
import { CONFIG } from "../../src/config";
import { secondsAt } from "../../src/game/run";
import { OBJECTS } from "../../src/puzzles/riddles";
import { makeGame, turnTo } from "./harness";

it("Perfectly Normal Office never does anything to anyone, however they behave", () => {
  let noises = 0;
  const heard = () => void noises++;
  let shadows = 0;
  let dimmest = 1;
  for (const seed of ["a", "b", "c", "d"]) {
    const h = makeGame([office], { seed, sound: { ...SILENT, phone: heard, knock: heard, creak: heard, warning: heard } });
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

type Room = FloorInstance & {
  things: Record<"clocks" | "mugs" | "plants", { x: number; z: number }[]>;
  dials: { kind: "clocks" | "mugs" | "plants"; value: number }[];
  doors: { open: boolean }[];
  notes: string[];
  riddles: string[];
  pictures: string[];
  pressed: string[];
  lock: { open: boolean };
};

function enter(seed = "test") {
  const h = makeGame([office], { seed });
  h.open();
  const floor = h.game.instance as Room;
  const press = (label: string, nth = 0): void => {
    const usable = floor.usables!.filter((one) => one.label === label)[nth]! as Usable;
    h.player.place(usable.spot.x, 0, usable.spot.z - 1.1, 0);
    h.run(1 / 60);
    turnTo(h.player, usable.spot.x, usable.spot.y, usable.spot.z);
    h.run(1 / 60);
    expect(h.hud().prompt).toBe(label);
    h.run(1 / 60, {}, true);
  };
  /** Solves each room from what can be seen in it, and nothing else. */
  const solve = [
    () => {
      const count = (name: string) => h.scene.meshes.filter((mesh) => mesh.name === name);
      const copies = (name: string) => (count(name)[0] as unknown as { thinInstanceCount: number }).thinInstanceCount;
      const seen = [count("picture").filter(({ position }) => position.z < 8).length, copies("mug"), copies("pot")];
      seen.forEach((times, i) => {
        for (let n = 0; n < times; n++) press("Turn the dial", i);
      });
      press("Try the door");
    },
    () => {
      const read = (pattern: RegExp) => Number(floor.notes.map((note) => note.match(pattern)).find(Boolean)![1]);
      const due = ((read(/arrives at (\d+)/) + read(/starts (\d+) hour/) + read(/opens (\d+) hour/) - 1) % 12) + 1;
      let turns = 0;
      while (h.game.instance.nextStep!()!.label !== "Try the door" && turns++ < 12) press("Move the clock an hour");
      expect(clock(h)).toBe(due);
      press("Try the door");
    },
    () => {
      for (const riddle of floor.riddles) {
        const left = floor.pictures.filter((picture) => !floor.pressed.includes(picture));
        const fits = left.filter((picture) => OBJECTS[picture as keyof typeof OBJECTS]!.includes(riddle));
        expect(fits.length).toBe(1);
        press("Press the picture", left.indexOf(fits[0]!));
      }
    },
  ];
  return { h, floor, press, solve };
}
const clock = (h: ReturnType<typeof makeGame>): number => Number.parseInt((h.game.instance as unknown as { time: string }).time);

it("can be solved from what is in each room, on every seed", () => {
  const answers = new Set<string>();
  for (let i = 0; i < 40; i++) {
    const { h, floor, solve } = enter(`escape-${i}`);
    answers.add(floor.dials.map(({ kind }) => floor.things[kind].length).join());
    const clues = new Set<string>();
    solve.forEach((room, n) => {
      expect(floor.doors.filter((door) => door.open).length).toBe(Math.min(n, 2));
      clues.add(floor.clue!);
      expect(floor.clue!.split(" ").length).toBeLessThan(15);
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
});

it("charges for every wrong try, and keeps the doors shut", () => {
  const { h, floor, press, solve } = enter();
  press("Try the door");
  expect(h.pops).toEqual(["-5"]);
  expect(floor.doors[0]!.open).toBe(false);
  h.player.place(0, 0, 7, 0);
  h.run(1, { forward: 1 });
  expect(h.player.pos.z).toBeLessThan(8);
  solve[0]!();
  // The door sinks out of the way.
  h.player.place(0, 0, 7, 0);
  h.run(1.5, { forward: 1 });
  expect(h.player.pos.z).toBeGreaterThan(8.5);
  press("Try the door");
  expect(h.pops).toEqual(["-5", "-5"]);
  expect(floor.doors[1]!.open).toBe(false);
  solve[1]!();
  const wrong = h.game.instance.nextStep!()!;
  const other = floor.usables!.findIndex((one) => one !== wrong);
  for (let i = 0; i < 2; i++) press("Press the picture", i ? 0 : other);
  expect(h.pops.length).toBe(2);
  press("Press the picture");
  expect(h.pops.length).toBe(3);
  expect(floor.pressed).toEqual([]);
  expect(floor.lock.open).toBe(false);
  solve[2]!();
  expect(floor.lock.open).toBe(true);
});

it("gives at least 240 seconds, even last on Hard", () => {
  expect(secondsAt(12, office, [], CONFIG.difficulty.hard)).toBeGreaterThanOrEqual(240);
});
