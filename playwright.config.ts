import { defineConfig } from "@playwright/test";

// BASE_URL points the same tests at the live site after a deploy.
const live = process.env.BASE_URL;
const baseURL = live ?? "http://localhost:4173/";

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 90_000,
  workers: 2,
  fullyParallel: true,
  use: {
    baseURL,
    // Someone who has played before, so a run starts on Floor 1. practice.spec.ts starts out new.
    storageState: {
      cookies: [],
      origins: [{ origin: new URL(baseURL).origin, localStorage: [{ name: "floor-thirteen/progress", value: '{"practiced":true}' }] }],
    },
    viewport: { width: 960, height: 540 },
    launchOptions: { args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] },
  },
  webServer: live
    ? undefined
    : { command: "npm run preview", url: "http://localhost:4173/", reuseExistingServer: false },
});
