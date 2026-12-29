import { expect, test } from "@playwright/test";
import { play, watchErrors } from "./helpers";

test("every word on every sign fits, even where the letters are much wider", async ({ page }) => {
  test.slow();
  const errors = watchErrors(page);
  await page.addInitScript(() => {
    const cut = new Set<string>();
    let drawn = 0;
    (window as any).__signs = { cut, count: () => drawn };
    const pen = CanvasRenderingContext2D.prototype;
    const font = Object.getOwnPropertyDescriptor(pen, "font")!;
    // The widest font of its kind on this machine, in place of the usual one.
    Object.defineProperty(pen, "font", { ...font, set(value: string) { font.set!.call(this, value.replace("Georgia, serif", "'DejaVu Serif', serif")); } });
    const write = pen.fillText;
    pen.fillText = function (text: string, x: number, y: number, ...rest: []) {
      if (this.textAlign === "center" && this.textBaseline === "middle") {
        drawn++;
        const half = this.measureText(text).width / 2;
        const size = parseFloat(this.font);
        if (x - half < 0 || x + half > this.canvas.width || y - size / 2 < 0 || y + size / 2 > this.canvas.height) cut.add(text);
      }
      return write.call(this, text, x, y, ...rest);
    };
  });
  await page.goto("./?debug=1&seed=signs");
  await play(page);
  const floors: string[] = await page.evaluate(() => (window as any).__game.game.parts.floors.filter((floor: any) => !floor.debugOnly).map((floor: any) => floor.id));
  expect(floors.length).toBeGreaterThan(12);
  for (const id of floors) {
    await page.evaluate((id) => {
      const { game } = (window as any).__game;
      // Different books are out each time.
      for (let i = 0; i < (id === "quiet-please" ? 5 : 1); i++) {
        game.seed = `signs-${i}`;
        game.jumpTo(id);
      }
    }, id);
  }
  expect(await page.evaluate(() => (window as any).__signs.count())).toBeGreaterThan(100);
  expect(await page.evaluate(() => [...(window as any).__signs.cut])).toEqual([]);
  expect(errors).toEqual([]);
});
