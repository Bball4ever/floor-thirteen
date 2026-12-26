import type { StackedRule } from "./types";

const files = import.meta.glob<StackedRule>("./*.rule.ts", { eager: true, import: "default" });

/** Every rule file in this folder, always in the same order so a seed means the same run. */
export const RULES: readonly StackedRule[] = Object.values(files).sort((a, b) => (a.id < b.id ? -1 : 1));
