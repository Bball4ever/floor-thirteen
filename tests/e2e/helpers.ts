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

/** Solves everything on the roof the way the unit tests do, then waits for the gate. */
export async function openGate(page: Page): Promise<void> {
  await expect.poll(() => page.evaluate(() => {
    const { machine, escape } = (window as any).__game.game.instance;
    // Whatever the next part needs shows up a frame later.
    if (machine.open) return true;
    for (let at = escape.trail.at, i = 0; !machine.open && escape.trail.at === at && i < 20; i++) {
      const { step, look } = escape.trail;
      if (step) step.use();
      else if (look) look.see();
      else break;
    }
    return machine.open;
  }), { timeout: 60_000, intervals: [100] }).toBe(true);
}
