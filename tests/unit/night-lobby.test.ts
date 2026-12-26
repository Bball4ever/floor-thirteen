import { describe, expect, it } from "vitest";
import { SILENT } from "../../src/audio/sound";
import { CONFIG } from "../../src/config";
import { World } from "../../src/core/physics";
import { canSee } from "../../src/core/view";
import floor13 from "../../src/floors/floor-13.floor";
import { LOBBY, NIGHT_LOBBY } from "../../src/floors/lobby";
import type { Staff } from "../../src/floors/night-shift";
import type { FloorInstance } from "../../src/floors/types";
import { makeGame } from "./harness";

const N = CONFIG.nightShift;

function finish() {
  let dings = 0;
  const h = makeGame([floor13], { ending: NIGHT_LOBBY, sound: { ...SILENT, ding: () => dings++ } });
  h.open();
  while (!h.game.hasCard) h.game.takeCard();
  h.run(1.5);
  h.open();
  return { h, dings: () => dings, staff: (h.game.instance as FloorInstance & { staff: Staff }).staff.all };
}

describe("the second ending", () => {
  it("has no clock and nothing that can hurt, however long you stay", () => {
    const { h } = finish();
    expect(h.game.floor.id).toBe("night-lobby");
    for (let i = 0; i < 40; i++) {
      h.player.yaw = i * 2.4;
      h.run(2, { forward: i % 4 ? 0 : 1 }, false, 20);
    }
    expect(h.hud().time).toBe("");
    expect([h.pops, h.lost, h.won()]).toEqual([[], [], 0]);
  });

  it("goes on past the front door and ends inside the other elevator, just by walking straight", () => {
    const { h, dings } = finish();
    const before = dings();
    h.player.yaw = 0;
    let passedDoor = false;
    for (let i = 0; i < 60 * 15 && h.game.phase === "floor"; i++) {
      h.run(1 / 60, { forward: 1 });
      if (h.game.phase === "floor" && h.player.pos.z > CONFIG.lobby.exit + 1) passedDoor = true;
    }
    expect(passedDoor).toBe(true);
    expect(h.game.phase).toBe("won");
    expect(h.player.pos.z).toBeGreaterThan(CONFIG.lobby.exit + N.walk + 1);
    expect(dings()).toBe(before + 1);
    h.run(CONFIG.lobby.lastLook + 0.1);
    expect(h.won()).toBe(1);
  });

  it("has staff who only move or turn while they are off the screen, and close in behind you", () => {
    const { h, staff } = finish();
    const nothing = new World();
    const look = () => staff.map((one) => `${one.x} ${one.mesh.rotation.y}`);
    let before = look();
    let moves = 0;
    for (let i = 0; i < 60 * 12 && h.player.pos.z < CONFIG.lobby.exit + 4; i++) {
      // Keep walking out while glancing over the shoulder.
      const back = i % 90 > 60;
      h.player.yaw = back ? Math.PI : 0;
      h.run(1 / 60, { forward: back ? -1 : 1 });
      const now = look();
      staff.forEach((one, n) => {
        if (now[n] === before[n]) return;
        moves++;
        expect(canSee(h.player, one.box, 16 / 9, nothing)).toBe(false);
      });
      before = now;
    }
    expect(moves).toBeGreaterThan(8);
    expect(staff.every((one) => Math.abs(one.x) === N.closeIn)).toBe(true);
  });

  it("never pops into view when you back out and then turn around slowly", () => {
    const nothing = new World();
    let moves = 0;
    for (const way of [1, -1]) {
      for (const z of [6, 8, 10, 11.5, 13]) {
        const again = finish();
        again.h.player.place(0, 0, z, Math.PI);
        again.h.run(0.1);
        for (let degree = 0; degree < 360; degree++) {
          const before = again.staff.map((one) => one.x);
          again.h.player.yaw = Math.PI + (way * degree * Math.PI) / 180;
          again.h.run(1 / 60);
          again.staff.forEach((one, n) => {
            if (one.x === before[n]) return;
            moves++;
            expect(canSee(again.h.player, one.box, 16 / 9, nothing), `z ${z}, ${degree}`).toBe(false);
          });
        }
      }
    }
    expect(moves).toBeGreaterThan(10);
  });

  it("only ends inside the elevator, never beside it", () => {
    for (const x of [-6, -3.5, -2, 2, 3.5, 6]) {
      const { h } = finish();
      h.player.place(x, 0, CONFIG.lobby.exit + 4, 0);
      h.run(8, { forward: 1, sprint: true });
      expect(h.game.phase, String(x)).toBe("floor");
      expect(h.player.pos.z).toBeLessThan(CONFIG.lobby.exit + N.walk);
    }
  });

  it("never steps into the player", () => {
    expect(N.passedBy).toBeGreaterThan(CONFIG.mannequins.halfWidth + CONFIG.player.halfWidth);
  });

  it("leaves nothing behind for the next run", () => {
    const { h } = finish();
    h.game.startRun("next");
    expect(h.census()).toEqual(makeGame([floor13], { ending: NIGHT_LOBBY, seed: "next" }).census());
  });

  it("says something different from the first one", () => {
    expect(NIGHT_LOBBY.farewell!.title).not.toBe(LOBBY.farewell!.title);
    for (const { farewell } of [LOBBY, NIGHT_LOBBY]) expect(farewell!.text.split(/\s+/).length).toBeLessThan(15);
  });
});
