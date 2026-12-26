import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Box } from "../core/physics";
import type { Scope } from "../core/scope";
import { TextPanel } from "../core/text-panel";
import { ELEVATOR_FRONT } from "../floors/kit";

const WIDE = ELEVATOR_FRONT.halfWidth;
const TALL = ELEVATOR_FRONT.height;
const BACK = -2.8;
const DOOR = { halfWidth: 0.8, height: 2.2 };
const WOOD = "#8a5a3c";
const CREAM = "#ead9b8";
const BRASS = "#c99a3f";

/** Built once and kept for the whole visit. It never changes, because it is the safe place. */
export class Elevator {
  readonly displays: TextPanel[];
  readonly sign: TextPanel;
  private readonly panels: Mesh[];
  private readonly doorSolid: Box = {
    minX: -DOOR.halfWidth, maxX: DOOR.halfWidth, minY: 0, maxY: DOOR.height, minZ: -0.2, maxZ: 0,
  };

  constructor(private readonly scope: Scope) {
    const s = scope;
    s.box("lift-floor", { minX: -WIDE, maxX: WIDE, minY: -0.2, maxY: 0, minZ: BACK, maxZ: 0 }, "#7b2f35");
    s.box("lift-ceiling", { minX: -WIDE, maxX: WIDE, minY: TALL, maxY: TALL + 0.2, minZ: BACK, maxZ: -0.2 }, "#fff1cf", { glow: 0.45 });
    s.box("lift-back", { minX: -WIDE, maxX: WIDE, minY: 0, maxY: TALL, minZ: BACK - 0.2, maxZ: BACK }, CREAM);
    s.box("lift-left", { minX: -WIDE - 0.2, maxX: -WIDE, minY: 0, maxY: TALL, minZ: BACK, maxZ: -0.2 }, CREAM);
    s.box("lift-right", { minX: WIDE, maxX: WIDE + 0.2, minY: 0, maxY: TALL, minZ: BACK, maxZ: -0.2 }, CREAM);
    const lower = { minY: 0, maxY: 0.9 };
    s.box("trim-back", { minX: -WIDE, maxX: WIDE, ...lower, minZ: BACK, maxZ: BACK + 0.03 }, WOOD, { solid: false });
    s.box("trim-left", { minX: -WIDE, maxX: -WIDE + 0.03, ...lower, minZ: BACK, maxZ: -0.2 }, WOOD, { solid: false });
    s.box("trim-right", { minX: WIDE - 0.03, maxX: WIDE, ...lower, minZ: BACK, maxZ: -0.2 }, WOOD, { solid: false });
    s.box("front-left", { minX: -WIDE, maxX: -DOOR.halfWidth, minY: 0, maxY: TALL, minZ: -0.2, maxZ: 0 }, WOOD);
    s.box("front-right", { minX: DOOR.halfWidth, maxX: WIDE, minY: 0, maxY: TALL, minZ: -0.2, maxZ: 0 }, WOOD);
    s.box("front-top", { minX: -DOOR.halfWidth, maxX: DOOR.halfWidth, minY: DOOR.height, maxY: TALL, minZ: -0.2, maxZ: 0 }, WOOD);

    this.panels = [-1, 1].map((side) => {
      const x = (side * DOOR.halfWidth) / 2;
      const half = DOOR.halfWidth / 2 - 0.005;
      return s.box(
        "door",
        { minX: x - half, maxX: x + half, minY: 0, maxY: DOOR.height, minZ: -0.14, maxZ: -0.06 },
        BRASS,
        { solid: false, moves: true },
      );
    });

    const display = { width: 0.9, height: 0.3, size: 0.75, background: "#17120e", font: "monospace" };
    const y = (DOOR.height + TALL) / 2;
    this.displays = [
      new TextPanel(s, "display-inside", { ...display, at: { x: 0, y, z: -0.21 }, facing: 0 }),
      new TextPanel(s, "display-outside", { ...display, at: { x: 0, y, z: 0.01 }, facing: Math.PI }),
    ];
    this.sign = new TextPanel(s, "riddle-sign", {
      width: 1.3, height: 0.95, size: 0.105, background: "#f3e7cd",
      at: { x: WIDE - 0.01, y: 1.6, z: -1.1 }, facing: Math.PI / 2,
    });
    new TextPanel(s, "plaque", {
      width: 0.8, height: 0.5, size: 0.14, background: "#c99a3f", frame: "#8a5a3c",
      at: { x: -WIDE + 0.01, y: 1.6, z: -1.2 }, facing: -Math.PI / 2,
    }).set("Inspected daily.\nBy whom, we aren't sure.", "#3a2a1c");
    this.setOpen(0);
  }

  /** 0 is shut and 1 is open. The doorway stays blocked until the doors are fully open. */
  setOpen(amount: number): void {
    const eased = amount * amount * (3 - 2 * amount);
    this.panels.forEach((panel, i) => {
      panel.position.x = (i ? 1 : -1) * (DOOR.halfWidth / 2 + eased * 0.68);
    });
    if (amount >= 1) this.scope.world.solids.delete(this.doorSolid);
    else this.scope.world.solids.add(this.doorSolid);
  }

  show(text: string, urgent: boolean): void {
    for (const display of this.displays) display.set(text, urgent ? "#ff5a3c" : "#ffc861");
  }
}
