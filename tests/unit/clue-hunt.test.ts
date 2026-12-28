import { describe, expect, it } from "vitest";
import { CONFIG } from "../../src/config";
import { NavGrid } from "../../src/core/nav";
import { overlaps } from "../../src/core/physics";
import { FLOORS } from "../../src/floors";
import { makeGame, turnTo } from "./harness";

const HUNTS = FLOORS.filter((floor) => makeGame([floor]).game.instance.hunt);

describe.each(HUNTS.map((floor) => [floor.name, floor] as const))("the clues in %s", (_name, floor) => {
  const start = (seed: string) => {
    const h = makeGame([floor], { seed });
    h.open();
    h.game.timer.frozen = true;
    h.game.instance.update = () => {};
    return { h, floor: h.game.instance, hunt: h.game.instance.hunt! };
  };

  it("hide somewhere new, with empty places too, and never twice in the same place", () => {
    const layouts = new Set<string>();
    for (let i = 0; i < 25; i++) {
      const { places, notebook } = makeGame([floor], { seed: `hide-${i}` }).game.instance.hunt!;
      const clues = places.flatMap(({ clue }) => (clue === null ? [] : [clue]));
      expect([...clues].sort()).toEqual(Array.from({ length: clues.length }, (_, n) => n));
      expect(clues.length).toBeGreaterThan(0);
      expect(places.length).toBeGreaterThan(clues.length);
      // Some places have a note that doesn't matter, and some have nothing.
      const spares = places.flatMap(({ spare }) => (spare === null ? [] : [spare]));
      expect(new Set(spares).size).toBe(spares.length);
      expect(places.length).toBeGreaterThanOrEqual(clues.length + spares.length);
      for (const place of places) expect(place.clue === null || place.spare === null).toBe(true);
      expect(notebook.lines).toEqual([]);
      layouts.add(places.map(({ clue }) => clue).join());
    }
    expect(layouts.size).toBeGreaterThanOrEqual(Math.min(6, makeGame([floor]).game.instance.hunt!.places.length));
  });

  it("fill the notebook one at a time, and looking in the wrong place costs no time", () => {
    const { h, hunt } = start("fill");
    const lines: string[] = [];
    for (const { usable, clue, spare, searched } of hunt.places) {
      expect(searched).toBe(false);
      if (hunt.done) break;
      usable.use();
      usable.use();
      if (clue !== null || spare !== null) lines.push("found");
      expect(hunt.notebook.enough).toBe(hunt.done);
      if (spare !== null) expect(hunt.notebook.lines.at(-1)).toBe(spare);
      expect(hunt.notebook.lines.length).toBe(lines.length);
      expect(hunt.usables).not.toContain(usable);
    }
    expect(hunt.done).toBe(true);
    // Nothing more to find, so nothing more to search.
    expect(hunt.usables).toEqual([]);
    expect(hunt.step).toBe(null);
    expect(h.pops).toEqual([]);
    for (const line of hunt.notebook.lines) expect(line.length).toBeGreaterThan(5);
  });

  it("can all be reached and searched, wherever they stand", () => {
    const { h, floor: here, hunt } = start("reach");
    if (here.carrying !== undefined) expect(here.carrying).toBe(null);
    for (const gate of here.gates ?? []) h.world.solids.delete(gate);
    const grid = new NavGrid(here.bounds, h.world.solids, CONFIG.player.halfWidth + 0.02, here.ground);
    const field = grid.fieldTo(0, 0.7);
    for (const { usable } of hunt.places) {
      const { x, y, z } = usable.spot;
      // Hiding places on the ceiling are for people who are up there, too.
      const up = y > 2;
      let worked = false;
      for (let turn = 0; turn < 16 && !worked; turn++) {
        const [sx, sz] = [x + Math.sin((turn / 8) * Math.PI) * 0.85, z + Math.cos((turn / 8) * Math.PI) * 0.85];
        if (sz < 0.4 || Math.abs(sx) > here.bounds.maxX - 0.35 || sz > here.bounds.maxZ - 0.35 || field[grid.cell(sx, sz)]! < 0) continue;
        h.player.place(sx, 0, sz, 0);
        if (up) h.player.gravity = -1;
        if (up) h.player.pos.y = here.height;
        turnTo(h.player, x, y, z);
        worked = h.game.canUse(usable);
      }
      expect(worked, `${usable.label} at ${x}, ${z}`).toBe(true);
    }
  });

  it("never stand inside anything else", () => {
    const { h } = start("clash");
    const solids = [...h.world.solids];
    for (const lid of h.scene.meshes.filter((mesh) => mesh.name === "lid")) {
      const { x, y, z } = lid.position;
      const speck = { minX: x - 0.02, maxX: x + 0.02, minY: y - 0.01, maxY: y + 0.01, minZ: z - 0.02, maxZ: z + 0.02 };
      expect(solids.filter((box) => overlaps(speck, box)).length, `${x}, ${z}`).toBeLessThanOrEqual(1);
    }
  });

  it("stay found after a hit, and are all hidden again on the next visit", () => {
    const { h, hunt } = start("keep");
    h.run(CONFIG.floor.safeStart + 0.1);
    while (!hunt.done) hunt.step!.use();
    h.player.place(0, 0, 1, 0);
    h.game.hit();
    expect(hunt.done).toBe(true);
    h.game.jumpTo(floor.id);
    expect(h.game.instance.hunt!.notebook.lines).toEqual([]);
  });
});

it("fills the notebook on screen only while out on the floor", () => {
  const h = makeGame([HUNTS[0]!]);
  h.run(0.1);
  // On the way up it is about who runs the building, never about the floor.
  expect(h.hud().notebook!.title).toContain("runs this place");
  h.open();
  expect(h.hud().notebook).toEqual(h.game.instance.notebook);
});
