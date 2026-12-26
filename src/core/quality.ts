import { CONFIG } from "../config";

/**
 * Keeps the game smooth on slow computers by drawing a softer picture.
 * It only ever steps down, so the picture never flickers between two sharpnesses.
 */
export class Quality {
  private time = 0;
  private frames = 0;
  private level = 0;

  constructor(private readonly apply: (scale: number) => void) {}

  /** How many screen pixels one drawn pixel covers, across. */
  get scale(): number {
    return CONFIG.quality.scales[this.level]!;
  }

  /** Call once per frame while playing. */
  frame(seconds: number): void {
    const { watchSeconds, hiccup, goodFps, scales } = CONFIG.quality;
    // One long pause, like building a floor, says nothing about drawing speed.
    if (seconds > hiccup) return this.forget();
    this.time += seconds;
    this.frames++;
    if (this.time < watchSeconds) return;
    const slow = this.frames / this.time < goodFps;
    this.forget();
    if (!slow || this.level === scales.length - 1) return;
    this.level++;
    this.apply(this.scale);
  }

  /** Start watching again, such as after a pause. */
  forget(): void {
    this.time = this.frames = 0;
  }
}
