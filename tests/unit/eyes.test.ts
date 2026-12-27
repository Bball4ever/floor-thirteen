import { describe, expect, it } from "vitest";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Scene } from "@babylonjs/core/scene";
import { makeEyes } from "../../src/core/eyes";

const TURNS = [0, 0.8, 1.57, 2.4, 3.14, -1.57];
const LOOKS = [-1.5, -0.8, 0, 0.4, 0.8, 1.5];

/** How far the picture leans, in degrees. 0 is level and 180 is upside down. */
function lean(camera: ReturnType<typeof makeEyes>): number {
  const { m } = camera.getViewMatrix(true);
  return Math.abs((Math.atan2(m[4]!, m[5]!) * 180) / Math.PI);
}

describe("the view", () => {
  it.each(LOOKS)("is level again after a roll that ended while looking %f up or down", (pitch) => {
    const camera = makeEyes(new Scene(new NullEngine()));
    for (const [from, to] of [[0, 1], [1, 0]] as const) {
      for (let i = 0; i <= 10; i++) {
        camera.rotation.set(pitch, 0.3, (from + ((to - from) * i) / 10) * Math.PI);
        camera.getViewMatrix(true);
      }
      for (const yaw of TURNS) {
        for (const look of [0, 0.5, -0.5]) {
          camera.rotation.set(look, yaw, to * Math.PI);
          expect(lean(camera)).toBeCloseTo(to * 180, 3);
        }
      }
    }
  });
});
