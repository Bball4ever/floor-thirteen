import { expect, test, type Page } from "@playwright/test";
import { checkIn, play, rideToRoof, watchErrors } from "./helpers";

const gifts = (page: Page) => page.evaluate(() => [...(window as any).__game.game.gifts]);
const keptGifts = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem("floor-thirteen/progress")!).gifts);

test("a run starts in the lobby, where solving a puzzle earns a perk for that run", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("./?debug=1&seed=gifts");
  await play(page);
  await expect(page.locator("#timer")).toBeHidden();

  // Read the guest book, then ring as often as it says.
  await page.evaluate(() => {
    const { game, player } = (window as any).__game;
    game.instance.usables.find((one: any) => one.label === "Read the guest book").use();
    player.place(3.5, 0, 6.4, 0);
    player.pitch = 0.35;
  });
  await expect(page.locator("#notebook b")).toHaveText("The guest book");
  await expect(page.locator("#prompt")).toContainText("Ring the bell");
  const rings: number = await page.evaluate(() => (window as any).__game.game.instance.puzzles.bell.verse.rings);
  for (let i = 1; i <= rings; i++) {
    await page.keyboard.press("KeyE");
    // Looks every frame. Any slower, and the bell decides that was the last ring.
    await page.waitForFunction((i) => document.getElementById("prompt")!.textContent!.includes(`(${i} so far)`), i);
  }
  await expect(page.locator("#notebook b")).toHaveText("The bell was answered.", { timeout: 10_000 });
  await checkIn(page);
  expect(await gifts(page)).toEqual(["thick-skin"]);
  expect(errors).toEqual([]);
});

test("naming the manager first try gives a perk that waits for the next run", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("./?debug=1&seed=gifts");
  await play(page);
  await rideToRoof(page);
  await page.evaluate(() => {
    const { game, player } = (window as any).__game;
    game.instance.portraits.usables.find((one: any) => one.person === game.mystery.manager).use();
    player.place(0, 0, 13, 0);
  });
  await page.keyboard.down("KeyW");
  const details = page.locator("#overlay-details");
  await expect(details).toContainText("Named on the first try", { timeout: 20_000 });
  await page.keyboard.up("KeyW");
  await expect(details).toContainText("Door Stop");
  await page.locator("#perks-button").click();
  await expect(page.locator('[data-perk="door-stop"]')).toContainText("Free next run");
  await page.locator("#perks-done").click();
  await play(page);
  await expect(page.locator("#line")).toHaveText("From the roof: Door Stop.");

  // Kept until the run has cleared a floor. From there the run remembers it.
  expect(await keptGifts(page)).toEqual(["door-stop"]);
  await page.evaluate(() => {
    const { game } = (window as any).__game;
    game.inLobby = false;
    game.cleared = 1;
    game.board();
  });
  expect(await keptGifts(page)).toEqual([]);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("floor-thirteen/run")!).gifts)).toEqual(["door-stop"]);
  expect(errors).toEqual([]);
});

test("the first trip up from the lobby is called practice, once", async ({ page }) => {
  await page.goto("./?debug=1&seed=new");
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await play(page);
  await checkIn(page);
  await expect(page.locator("#line")).toContainText("That was practice");
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("floor-thirteen/progress")!).practiced)).toBe(true);
});
