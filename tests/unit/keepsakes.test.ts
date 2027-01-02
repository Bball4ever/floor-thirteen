import { describe, expect, it, vi } from "vitest";
import { CONFIG } from "../../src/config";
import { NavGrid } from "../../src/core/nav";
import { makeRng } from "../../src/core/rng";
import { TextPanel } from "../../src/core/text-panel";
import { FLOORS } from "../../src/floors";
import { LOBBY } from "../../src/floors/lobby";
import type { RoofEscape } from "../../src/floors/escape";
import type { Machine } from "../../src/floors/machine";
import { NIGHT_ROOF, ROOF } from "../../src/floors/roof";
import type { FloorInstance, Usable } from "../../src/floors/types";
import { makeHatches, spareKeepsakes } from "../../src/puzzles/hatches";
import { planRun } from "../../src/game/run";
import { makeKeepsakes, makeOrder, riddlesFor } from "../../src/puzzles/keepsakes";
import { makeGame, turnTo } from "./harness";

const words = (text: string): number => text.split(/\s+/).length;
const real = FLOORS.filter(({ debugOnly, final }) => !debugOnly && !final);

/** Everything written on a panel while this runs. */
function drawn(run: () => void): string[] {
  const set = vi.spyOn(TextPanel.prototype, "set");
  run();
  const texts = set.mock.calls.map(([text]) => String(text));
  set.mockRestore();
  return texts;
}

describe("keepsakes", () => {
  it("come one from every floor, all different, with short riddles about the thing itself", () => {
    expect(new Set(real.map(({ keepsake }) => keepsake!.picture)).size).toBe(real.length);
    const said = real.flatMap(({ keepsake }) => riddlesFor(keepsake!.picture));
    expect(new Set(said).size).toBe(said.length);
    for (const { keepsake } of real) {
      expect(riddlesFor(keepsake!.picture).length).toBeGreaterThan(2);
      for (const riddle of riddlesFor(keepsake!.picture)) {
        expect(words(riddle), riddle).toBeLessThan(15);
        expect(riddle.toLowerCase()).not.toMatch(new RegExp(`\\b${keepsake!.picture}\\b`));
      }
    }
  });

  it("every one of them has exactly one use: a hatch, or the machine on the roof", () => {
    for (let i = 0; i < 100; i++) {
      // The floors of a real run: one of them is always left out.
      const floors = planRun(`k-${i}`, FLOORS).map(({ floor }) => floor).filter(({ final }) => !final);
      const keepsakes = makeKeepsakes(makeRng(`k-${i}`), floors);
      expect(keepsakes.length).toBe(CONFIG.run.floors);
      const hatches = makeHatches(makeRng(`h-${i}`), keepsakes);
      const spare = spareKeepsakes(keepsakes, hatches);
      const { wanted } = makeOrder(makeRng(`o-${i}`), spare, CONFIG.roof.wants);
      const used = [...hatches.flatMap(({ from }) => from.map((n) => keepsakes[n]!)), ...wanted];
      expect(used.length).toBe(keepsakes.length);
      expect(new Set(used).size).toBe(keepsakes.length);
    }
  });

  it("the machine wants three different ones, and the telescope and the crank want their numbers", () => {
    for (let i = 0; i < 300; i++) {
      const keepsakes = makeKeepsakes(makeRng(`k-${i}`), real);
      for (const { number } of keepsakes) expect(number >= 2 && number <= 8).toBe(true);
      const { wanted, dialed, crank } = makeOrder(makeRng(`o-${i}`), keepsakes, CONFIG.roof.wants);
      expect(new Set(wanted).size).toBe(CONFIG.roof.wants);
      expect(new Set(dialed)).toEqual(new Set(wanted));
      expect(wanted).toContain(crank);
    }
  });

  it("are the same for the whole run, fill the shelf one floor at a time, and leave nothing behind", () => {
    const h = makeGame(FLOORS, { seed: "shelf", ending: ROOF });
    const enabled = () => h.scene.meshes.filter((mesh) => mesh.name === "picture" && mesh.position.z < -2.6 && mesh.isEnabled()).length;
    const { keepsakes } = h.game;
    for (const cleared of [0, 1, 7, 12]) {
      h.game.cleared = cleared;
      (h.game as unknown as { board(): void }).board();
      expect(enabled()).toBe(cleared);
    }
    expect(h.game.keepsakes).toEqual(keepsakes);
    h.game.startRun("other");
    expect(h.census()).toEqual(makeGame(FLOORS, { seed: "other", ending: ROOF }).census());
  });

  it("are handed over with a word about it", () => {
    const h = makeGame(FLOORS, { seed: "hand", ending: ROOF, lobby: LOBBY });
    h.open();
    h.game.takeCard();
    h.run(CONFIG.elevator.doorSeconds + 0.1);
    expect(h.game.cleared).toBe(1);
    expect(h.hud().line).toContain(h.game.keepsakes[0]!.name);
    expect(words(h.hud().line)).toBeLessThan(15);
  });
});

describe.each([["day", ROOF], ["night", NIGHT_ROOF]] as const)("the machine on the roof by %s", (_name, ending) => {
  const arrive = (seed = "roof") => {
    const h = makeGame(FLOORS, { seed, ending });
    h.game.cleared = h.game.run.length;
    (h.game as unknown as { board(): void }).board();
    h.open();
    const roof = h.game.instance as FloorInstance & { machine: Machine; escape: RoofEscape };
    const grid = new NavGrid(roof.bounds, h.world.solids, CONFIG.player.halfWidth + 0.02);
    const field = grid.fieldTo(0, 0.7);
    /** Finds somewhere the player can walk to, looks, and presses the key. */
    const press = (usable: Usable): void => {
      const { spot, label } = usable;
      for (const far of [1.1, 1.4]) {
        for (let turn = 0; turn < 24; turn++) {
          const [x, z] = [spot.x + far * Math.sin((turn * Math.PI) / 12), spot.z + far * Math.cos((turn * Math.PI) / 12)];
          if (Math.abs(x) > 6.5 || z < 0.5 || (field[grid.cell(x, z)] ?? -1) < 0) continue;
          h.player.place(x, 0, z, 0);
          turnTo(h.player, spot.x, spot.y, spot.z);
          h.run(1 / 60);
          if (h.hud().prompt === label) return h.run(1 / 60, {}, true);
        }
      }
      throw new Error(`Nobody can reach "${label}"`);
    };
    return { h, roof, machine: roof.machine, press };
  };
  const walkOff = (h: ReturnType<typeof makeGame>): void => {
    h.player.place(0, 0, 9, 0);
    h.run(8, { forward: 1, sprint: true, jump: true });
  };

  it("can be solved step by step by somebody who has to walk everywhere, with the gate shut until the end", () => {
    for (const seed of ["a", "b", "c"]) {
      const { h, roof, machine, press } = arrive(seed);
      const { escape } = roof;
      expect(escape.trail.links.length).toBeGreaterThanOrEqual(12);
      for (let i = 0, at = -1; !machine.open; i++) {
        expect(i, escape.trail.clue).toBeLessThan(400);
        if (escape.trail.at !== at) {
          at = escape.trail.at;
          walkOff(h);
          expect(h.game.phase).toBe("floor");
          expect(h.player.pos.z).toBeLessThan(CONFIG.roof.edge);
        }
        const { step } = escape.trail;
        if (step) press(step);
        // The tiles: from one row to the next, the way feet would.
        else if (escape.trail.look) {
          escape.answers.floor.right.forEach((col, row) => {
            h.player.place([2.5, 3.35, 4.2][col]!, 0, 2.3 + row * 0.85, 0);
            h.run(1 / 60);
          });
          expect(escape.trail.at).toBe(at + 1);
        }
        h.run(escape.trail.step ? 1 / 60 : 0.2);
      }
      h.run(1.1);
      walkOff(h);
      expect(h.game.phase).toBe("won");
      expect([h.pops, h.lost]).toEqual([[], []]);
    }
  }, 60_000);

  it("every keepsake can be picked up again, and wrong ones come back, so nobody can get stuck", () => {
    const { h, machine } = arrive();
    const wrong = [...machine.order.wanted.slice(1), machine.order.wanted[0]!];
    const use = (label: string) => machine.usables.find((one) => one.label === label)!.use();
    const things = () => machine.usables.filter(({ label }) => label.startsWith("Pick up")).length;
    for (let round = 1; round <= CONFIG.roof.patience; round++) {
      wrong.forEach((one, i) => {
        use(`Pick up the ${one.name}`);
        machine.usables.filter(({ label }) => label.startsWith("Put the"))[i]!.use();
      });
      h.run(1 / 60);
      expect(machine.tries).toBe(round);
      expect(h.hud().line).toContain("None of them were");
      expect(things()).toBe(h.game.keepsakes.length);
    }
    // One right and two wrong. By now it keeps the right one.
    const mixed = [machine.order.wanted[0]!, machine.order.wanted[2]!, machine.order.wanted[1]!];
    mixed.forEach((one, i) => {
      use(`Pick up the ${one.name}`);
      machine.usables.filter(({ label }) => label.startsWith("Put the"))[i]!.use();
    });
    h.run(1 / 60);
    expect(h.hud().line).toContain("One of them was");
    expect(machine.step!.label).toBe(`Pick up the ${machine.order.wanted[1]!.name}`);
  });

  it("only has the leftovers on the tables once every hatch is open", () => {
    const h = makeGame(FLOORS, { seed: "full", ending });
    h.game.cleared = h.game.run.length;
    h.game.cabin.restore(3);
    (h.game as unknown as { board(): void }).board();
    h.open();
    const { machine } = h.game.instance as FloorInstance & { machine: Machine };
    const lying = machine.usables.filter(({ label }) => label.startsWith("Pick up")).map(({ label }) => label);
    expect(lying.sort()).toEqual(machine.order.wanted.map(({ name }) => `Pick up the ${name}`).sort());
    // The flashlight and the screwdriver are worth something here, too, and what they show is true.
    const texts = drawn(() => {
      machine.usables.find(({ label }) => label.startsWith("Shine"))!.use();
      machine.usables.find(({ label }) => label.startsWith("Unscrew"))!.use();
    });
    expect(texts).toEqual([`LEFT:\nTHE ${machine.order.wanted[0]!.name.toUpperCase()}`, `CRANK:\n${machine.crankTurns} TURNS`]);
    expect(machine.usables.length).toBe(CONFIG.roof.wants);
  });

  it("keeps its shortcuts from anyone without the tools", () => {
    const { h, machine } = arrive();
    const before = machine.usables.length;
    for (const name of ["blank label", "side plate"]) {
      machine.usables.find(({ label }) => label === `Look at the ${name}`)!.use();
      expect(words(h.hud().line)).toBeLessThan(15);
    }
    expect(machine.usables.length).toBe(before);
  });

  it("lays every keepsake where it can be reached", () => {
    const { machine, press } = arrive();
    for (const usable of [...machine.usables]) press(usable);
  });
});

it("names what this floor left behind, even when the next one is skipped", () => {
  const h = makeGame(FLOORS, { seed: "skip", ending: ROOF });
  h.game.run[1]!.skipped = true;
  h.open();
  while (!h.game.hasCard) h.game.takeCard();
  h.run(CONFIG.elevator.doorSeconds + 0.1);
  expect(h.game.cleared).toBe(2);
  expect(h.hud().line).toContain(h.game.keepsakes[0]!.name);
});

it.each([ROOF, NIGHT_ROOF])("nothing on the $id can be climbed, so the gate is the only way", (roof) => {
  const h = makeGame(FLOORS, { seed: "climb", ending: roof });
  h.game.cleared = h.game.run.length;
  (h.game as unknown as { board(): void }).board();
  const low = [...h.world.solids].filter(({ maxY, minZ }) => minZ > 0 && maxY > 0.05 && maxY <= CONFIG.player.jumpHeight + 0.03);
  expect(low).toEqual([]);
});
