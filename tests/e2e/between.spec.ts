import { expect, test } from "@playwright/test";
import { play, watchErrors } from "./helpers";

test.use({ viewport: { width: 1100, height: 600 } });

test("the floor between opens up room by room, and all of its notes fit", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("./?debug=1&seed=between");
  await play(page);
  for (let seed = 0; seed < 3; seed++) {
    await page.evaluate((seed) => {
      const { game } = (window as any).__game;
      game.startRun(`between-${seed}`);
      game.cleared = 9;
      game.board();
      game.cabin.restore(3);
      game.cabin.usables.find((one: any) => one.label === "Press 9½").use();
      game.phase = "floor";
    }, seed);
    for (const title of ["The first room", "The second room", "The third room", "The last room"]) {
      await expect(page.locator("#notebook")).toContainText(title);
      expect(await page.evaluate(() => {
        const book = document.getElementById("notebook")!;
        return book.scrollHeight - book.clientHeight;
      }), title).toBeLessThanOrEqual(0);
      await page.evaluate(() => {
        const { instance } = (window as any).__game.game;
        const { clue } = instance;
        for (let step = instance.nextStep(); step && instance.clue === clue; step = instance.nextStep()) step.use();
      });
    }
    await expect(page.locator("#hud")).toContainText("So is the name.");
  }
  expect(errors).toEqual([]);
});
