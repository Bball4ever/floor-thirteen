import { describe, expect, it } from "vitest";
import { CONFIG } from "../../src/config";
import { Quality } from "../../src/core/quality";

const { scales, watchSeconds, goodFps } = CONFIG.quality;

describe("picture sharpness", () => {
  const play = () => {
    const applied: number[] = [];
    const quality = new Quality((scale) => applied.push(scale));
    const run = (fps: number, seconds: number): void => {
      for (let i = 0; i < fps * seconds; i++) quality.frame(1 / fps);
    };
    return { applied, quality, run };
  };

  it("stays full on a computer that keeps up", () => {
    const { applied, run } = play();
    run(60, 60);
    run(goodFps + 2, 60);
    expect(applied).toEqual([]);
  });

  it("steps down one notch at a time while it stays slow, and stops at the softest", () => {
    const { applied, run } = play();
    run(30, watchSeconds + 0.5);
    expect(applied).toEqual([scales[1]]);
    run(30, watchSeconds * 10);
    expect(applied).toEqual(scales.slice(1));
  });

  it("ignores single hiccups and forgets slow moments", () => {
    const { applied, quality, run } = play();
    for (let i = 0; i < 20; i++) {
      run(60, watchSeconds / 2);
      quality.frame(0.4);
    }
    for (let i = 0; i < 5; i++) {
      run(25, watchSeconds * 0.7);
      quality.forget();
    }
    expect(applied).toEqual([]);
  });
});
