import { describe, expect, it } from "vitest";
import { CONFIG } from "../../src/config";
import { ACTIONS, canUseKey, defaults, keyLabel, parse, rebind } from "../../src/core/settings";

describe("changing keys", () => {
  it("starts with a different, allowed key for every action", () => {
    const keys = Object.values(defaults().keys);
    expect(new Set(keys).size).toBe(Object.keys(ACTIONS).length);
    for (const key of keys) expect(canUseKey(key, key === "Escape" ? "pause" : undefined), key).toBe(true);
  });

  it("swaps when the key is taken, so nothing is left without one", () => {
    const { keys, swapped } = rebind(defaults().keys, "jump", "KeyE");
    expect(swapped).toBe("interact");
    expect(keys.jump).toBe("KeyE");
    expect(keys.interact).toBe("Space");
    expect(new Set(Object.values(keys)).size).toBe(Object.keys(ACTIONS).length);
  });

  it("changes nothing when an action is given its own key", () => {
    const before = defaults().keys;
    expect(rebind(before, "jump", "Space")).toEqual({ keys: before, swapped: null });
  });

  it("treats both Shift keys as one", () => {
    expect(rebind(defaults().keys, "jump", "ShiftRight").swapped).toBe("sprint");
  });

  it("refuses keys the browser needs", () => {
    for (const code of ["Escape", "ControlLeft", "AltRight", "MetaLeft", "F5", "F11", ""]) {
      expect(canUseKey(code), code).toBe(false);
    }
    for (const code of ["KeyF", "Tab", "Digit1", "Enter", "Numpad4", "ArrowUp"]) expect(canUseKey(code), code).toBe(true);
  });

  it("keeps every key of someone who saved before there was a Master key", () => {
    const { master, ...old } = { ...defaults().keys, jump: "KeyG" };
    expect(master).toBe("KeyG");
    const { keys } = parse(JSON.stringify({ keys: old }));
    expect(keys.jump).toBe("KeyG");
    expect(new Set(Object.values(keys)).size).toBe(Object.keys(ACTIONS).length);
  });

  it("starts with Esc for pause and no keys for looking around", () => {
    expect(defaults().keys.pause).toBe("Escape");
    expect(Object.keys(ACTIONS).filter((name) => name.startsWith("look"))).toEqual([]);
  });

  it("moves old saves from P to Esc, unless pause had a key they chose", () => {
    const old = { ...defaults().keys, jump: "KeyJ", lookLeft: "ArrowLeft", lookRight: "ArrowRight", lookUp: "ArrowUp", lookDown: "ArrowDown" };
    expect(parse(JSON.stringify({ keys: { ...old, pause: "KeyP" } })).keys).toEqual({ ...defaults().keys, jump: "KeyJ" });
    expect(parse(JSON.stringify({ keys: { ...old, pause: "KeyO" } })).keys.pause).toBe("KeyO");
    expect(parse(JSON.stringify({ keys: { ...defaults().keys, pause: "KeyP" } })).keys.pause).toBe("KeyP");
  });

  it("never leaves an action without a working key when pause takes its key", () => {
    for (const name of Object.keys(ACTIONS) as (keyof typeof ACTIONS)[]) {
      if (name === "pause") continue;
      const { keys } = rebind(defaults().keys, "pause", ACTIONS[name].key);
      for (const [action, key] of Object.entries(keys)) expect(canUseKey(key, action as keyof typeof ACTIONS), `${action} on ${key}`).toBe(true);
      expect(new Set(Object.values(keys)).size).toBe(Object.keys(keys).length);
      expect(parse(JSON.stringify({ keys })).keys).toEqual(keys);
    }
  });

  it("lets pause have Esc, and nothing else", () => {
    expect(canUseKey("Escape", "pause")).toBe(true);
    expect(canUseKey("Escape", "jump")).toBe(false);
    const { keys } = rebind(defaults().keys, "pause", "Escape");
    expect(keys.pause).toBe("Escape");
    expect(parse(JSON.stringify({ keys })).keys).toEqual(keys);
    // Jump takes P, then pause wants P back. Jump can't get Esc in return.
    const jumpOnP = rebind(keys, "jump", "KeyP").keys;
    const after = rebind(jumpOnP, "pause", "KeyP").keys;
    expect(after.pause).toBe("KeyP");
    expect(after.jump).toBe("Space");
    expect(new Set(Object.values(after)).size).toBe(Object.keys(after).length);
  });

  it("names keys the way a keyboard does", () => {
    expect(["KeyW", "Digit3", "ShiftLeft", "ArrowUp", "Space", "Slash", "Numpad4"].map(keyLabel)).toEqual(
      ["W", "3", "Shift", "↑", "Space", "/", "Num 4"],
    );
  });
});

describe("saved settings", () => {
  it("from before a new control existed keep every choice, and the new control gets a free key", () => {
    const { skip: _, ...old } = { ...defaults().keys, jump: "KeyQ" };
    const { keys } = parse(JSON.stringify({ keys: old }));
    expect(keys).toMatchObject(old);
    expect(new Set(Object.values(keys)).size).toBe(Object.keys(ACTIONS).length);
    const { skip: __, ...plain } = defaults().keys;
    expect(parse(JSON.stringify({ keys: plain })).keys).toEqual(defaults().keys);
  });

  it("come back as they were", () => {
    const saved = { ...defaults(), volume: 0.25, reducedMotion: true, keys: rebind(defaults().keys, "forward", "KeyI").keys };
    expect(parse(JSON.stringify(saved))).toEqual(saved);
  });

  it("fall back safely when missing, broken or out of range", () => {
    for (const text of [null, "", "{oops", "5", "null", "[]", '{"keys":null}', '{"keys":"x"}', '{"keys":5}', '{"keys":{"jump":7}}']) {
      expect(parse(text), String(text)).toEqual(defaults());
    }
    expect(parse('{"volume":99,"sensitivity":-1,"riddleSize":"big"}')).toEqual(defaults());
  });

  it("keep good values next to bad ones", () => {
    expect(parse('{"volume":0.5,"sensitivity":-1}')).toEqual({ ...defaults(), volume: 0.5 });
  });

  it("never load two actions onto one key", () => {
    expect(parse('{"keys":{"jump":"KeyW"}}').keys).toEqual(defaults().keys);
  });

  it("have starting values inside their ranges", () => {
    for (const { min, max, start } of Object.values(CONFIG.settings)) {
      expect(start).toBeGreaterThanOrEqual(min);
      expect(start).toBeLessThanOrEqual(max);
    }
  });
});
