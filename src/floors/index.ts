import type { FloorDef } from "./types";

const files = import.meta.glob<FloorDef>("./*.floor.ts", { eager: true, import: "default" });

/** Every floor file in this folder, in plan order. */
export const FLOORS: readonly FloorDef[] = Object.values(files).sort((a, b) => a.number - b.number);
