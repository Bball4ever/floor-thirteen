import { expect, type Page } from "@playwright/test";

/** Collects anything the browser reports as an error. */
export function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  page.on("pageerror", (error) => errors.push(String(error)));
  return errors;
}

export async function play(page: Page): Promise<void> {
  await page.locator("#overlay-button").click();
  await expect(page.locator("#overlay")).toBeHidden();
}

/** Takes the lobby's keycard into the elevator, and waits for the first ride to begin. */
export async function checkIn(page: Page): Promise<void> {
  await page.evaluate(() => {
    const { game, player } = (window as any).__game;
    game.takeCard();
    player.place(0, 0, -1.6, 0);
  });
  await expect(page.locator("#place")).toHaveText("Floor 1", { timeout: 20_000 });
}

/** Goes to the roof, as if every floor had been cleared. */
export async function rideToRoof(page: Page): Promise<void> {
  await page.evaluate(() => {
    const { game, player } = (window as any).__game;
    game.inLobby = false;
    game.cleared = game.run.length;
    game.board();
    player.place(0, 0, -1.6, 0);
  });
  await expect.poll(() => page.evaluate(() => (window as any).__game.game.phase), { timeout: 20_000 }).toBe("floor");
}

/** Works the machine on the roof the way the unit tests do, then waits for the gate. */
export async function openGate(page: Page): Promise<void> {
  await page.evaluate(() => {
    const { machine } = (window as any).__game.game.instance;
    for (let step = machine.step; !machine.things.full; step = machine.step) step.use();
  });
  await expect.poll(() => page.evaluate(() => (window as any).__game.game.instance.machine.fed)).toBe(true);
  await page.evaluate(() => {
    const { machine } = (window as any).__game.game.instance;
    for (let i = 0; i < machine.order.turns; i++) machine.step.use();
  });
  await expect.poll(() => page.evaluate(() => (window as any).__game.game.instance.machine.open), { timeout: 20_000 }).toBe(true);
}
