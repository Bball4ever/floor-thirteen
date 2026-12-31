import type { FloorDef } from "../floors/types";

const files = import.meta.glob<FloorDef>("./*.room.ts", { eager: true, import: "default" });

/** Rooms to try before any of them joins the game. Never part of a run. */
export const POSSIBLE: readonly FloorDef[] = Object.values(files).sort((a, b) => a.number - b.number);
