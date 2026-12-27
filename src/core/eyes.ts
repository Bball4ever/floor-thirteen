import { FreeCamera } from "@babylonjs/core/Cameras/freeCamera";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { Scene } from "@babylonjs/core/scene";
import { CONFIG } from "../config";

/** The camera the player sees through. */
export function makeEyes(scene: Scene): FreeCamera {
  const camera = new FreeCamera("eyes", Vector3.Zero(), scene);
  camera.fov = CONFIG.camera.fov;
  camera.minZ = 0.05;
  // Otherwise "up" is only worked out while the view rolls. Looking down as a roll ended left everything sideways.
  camera.updateUpVectorFromRotation = true;
  return camera;
}
