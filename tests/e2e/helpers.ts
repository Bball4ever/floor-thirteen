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
