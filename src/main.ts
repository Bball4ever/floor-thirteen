import "./style.css";
import { FreeCamera } from "@babylonjs/core/Cameras/freeCamera";
import { Engine } from "@babylonjs/core/Engines/engine";
import { HemisphericLight } from "@babylonjs/core/Lights/hemisphericLight";
import { Color3, Color4 } from "@babylonjs/core/Maths/math.color";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Scene } from "@babylonjs/core/scene";
import { CONFIG } from "./config";
import { Input } from "./core/input";
import { World } from "./core/physics";
import { Player } from "./core/player";
import { Scope } from "./core/scope";
import { buildRoom } from "./room";
import { byId, Shell } from "./ui/shell";

document.documentElement.dataset.build = __BUILD_ID__;
const canvas = byId("view") as HTMLCanvasElement;
const engine = new Engine(canvas, true);
const scene = new Scene(engine);
scene.clearColor = Color4.FromHexString("#14110fff");
const light = new HemisphericLight("light", new Vector3(0.3, 1, -0.4), scene);
light.groundColor = Color3.FromHexString("#8d8478");
const camera = new FreeCamera("eyes", Vector3.Zero(), scene);
camera.fov = CONFIG.camera.fov;
camera.minZ = 0.05;

const world = new World();
const player = new Player();
player.place(0, 0, -5, 0);
buildRoom(new Scope(scene, world));

const input = new Input();
const shell = new Shell(canvas, input);
const hud = byId("hud");
hud.innerHTML = `<div id="stamina"><i></i></div>`;
const staminaBar = byId("stamina");

let last = performance.now();
engine.runRenderLoop(() => {
  const now = performance.now();
  const dt = Math.min(CONFIG.loop.maxFrame, (now - last) / 1000);
  last = now;
  if (shell.running && dt > 0) {
    const look = input.takeLook(dt);
    player.look(look.yaw, look.pitch);
    const intent = input.intent();
    const steps = Math.ceil(dt / CONFIG.loop.maxStep);
    for (let i = 0; i < steps; i++) {
      player.step(dt / steps, intent, world);
      intent.jump = false;
    }
    staminaBar.classList.toggle("on", player.stamina < 1);
    (staminaBar.firstElementChild as HTMLElement).style.transform = `scaleX(${player.stamina})`;
  }
  const eye = player.eye();
  camera.position.set(eye.x, eye.y, eye.z);
  camera.rotation.set(player.pitch, player.yaw, 0);
  scene.render();
});
window.addEventListener("resize", () => engine.resize());

if (new URLSearchParams(location.search).get("debug") === "1") {
  Object.assign(window, { __game: { player, scene, engine, shell } });
}
