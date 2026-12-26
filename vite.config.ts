import { defineConfig } from "vitest/config";

export default defineConfig({
  base: "./",
  define: { __BUILD_ID__: JSON.stringify(process.env.GITHUB_SHA ?? "local") },
  build: { chunkSizeWarningLimit: 2000 },
  test: { include: ["tests/unit/**/*.test.ts"] },
});
