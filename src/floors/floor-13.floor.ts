import { CONFIG } from "../config";
import { TextPanel } from "../core/text-panel";
import { Copycat } from "../entities/copycat";
import { buildFigure } from "../entities/figure";
import { GravityFlip } from "../entities/gravity-flip";
import { Mannequins } from "../entities/mannequins";
import { MotionSensor } from "../entities/motion-sensor";
import { Stalker } from "../entities/stalker";
import copycatRule from "../rules/copycat.rule";
import gravityRule from "../rules/gravity-flip.rule";
import mannequinRule from "../rules/mannequins.rule";
import { buildShell } from "./kit";
import type { FloorDef } from "./types";

const HEIGHT = 3.6;

/** Pieces of the other floors, thrown together: minX, maxX, minZ, maxZ, height, color. */
const WRECKAGE = [
  // Shelves from the store and the library.
  [-9, -8, 5, 10, 2.3, "#878787"], [-5, -4, 6, 11, 2.3, "#6b4a30"], [7, 8, 4.5, 9, 2.3, "#6b4a30"],
  // Cubicles from Small Talk.
  [-1.5, 2.5, 7, 7.15, 1.8, "#5f8a83"], [2.5, 2.65, 7, 10, 1.8, "#5f8a83"], [-8, -4, 15, 15.15, 1.8, "#5f8a83"],
  // Office desks.
  [-1, 1, 12, 13, 0.85, "#7a5236"], [5, 7, 13, 14, 0.85, "#7a5236"], [-7, -5, 19, 20, 0.85, "#7a5236"],
  // A wall that used to be a hallway, with its doors.
  [-2, 3, 17, 17.4, HEIGHT, "#d8c39a"], [6, 10.9, 18, 18.4, HEIGHT, "#d8c39a"],
  // The barrier from Upside Down, and one lost table.
  [-2.5, 0, 22, 22.6, 2.2, "#8a4b2a"], [4, 7, 22.5, 23.5, 0.95, "#8a6a48"],
] as const;

/** One card lies in each part of the building, so all three trips are different. */
const CARD_AREAS = [
  [[-10, 7.5], [-6.5, 9], [-9.8, 12.5]],
  [[9.8, 7], [4.8, 11], [9.8, 15.5]],
  [[-9.5, 23], [1.5, 25], [9.5, 25]],
] as const;

/** Where the shapes may wait for the dark. */
const CORNERS = [[-10, 25.5], [10, 21], [10, 3.5], [-10, 3.5], [0, 20]] as const;

interface Turn {
  line: string;
  start(): void;
  update(dt: number): void;
  stop(): void;
  onHit(): void;
}

const floor13: FloorDef = {
  id: "floor-13",
  number: 13,
  name: "Floor 13",
  riddle: "You've met them all. Now they've met each other.",
  accent: "#ff7a3c",
  allows: [],
  final: true,
  build(ctx) {
    const { scope, player, rng, sound } = ctx;
    const c = CONFIG.finale;
    const bounds = { minX: -11, maxX: 11, maxZ: 27 };
    buildShell(scope, bounds, HEIGHT, { floor: "#5d4a44", wall: "#8f7a5c", ceiling: "#6f6257" });
    for (const [minX, maxX, minZ, maxZ, maxY, color] of WRECKAGE) scope.box("wreck", { minX, maxX, minY: 0, maxY, minZ, maxZ }, color);

    // Flat leftovers: chess squares, a strip of hotel carpet, library books and wet floor tiles.
    const flat = (minX: number, maxX: number, minZ: number, maxZ: number, color: string, top = 0.012): void =>
      void scope.box("scrap", { minX, maxX, minY: 0, maxY: top, minZ, maxZ }, color, { solid: false });
    for (let i = 0; i < 12; i++) {
      const [col, row] = [i % 4, Math.floor(i / 4)];
      flat(3.5 + col * 1.3, 4.7 + col * 1.3, 15 + row * 0.95, 15.9 + row * 0.95, (col + row) % 2 ? "#2f2530" : "#e9d9a8");
    }
    flat(-1.2, 1.2, 2, 6.4, "#7a3b3f");
    flat(-10.5, -8.4, 16.5, 21, "#4d7fa8", 0.01);
    for (const [x, z] of [[-3, 12.4], [-2.6, 13.6], [3.6, 5], [8.6, 11.8], [-3.4, 20.6]] as const) {
      flat(x - 0.17, x + 0.17, z - 0.12, z + 0.12, ["#b0413a", "#2f6f73", "#c99a3f"][Math.abs(Math.round(x)) % 3]!, 0.07);
    }
    // A figure from the chess club, still standing.
    scope.box("pawn-base", { minX: 7.4, maxX: 8.4, minY: 0, maxY: 0.3, minZ: 20.4, maxZ: 21.4 }, "#e9d9a8");
    scope.box("pawn", { minX: 7.65, maxX: 8.15, minY: 0.3, maxY: 1.7, minZ: 20.65, maxZ: 21.15 }, "#e9d9a8");
    const signs = [
      { at: { x: -10.98, y: 1.8, z: 14 }, facing: -Math.PI / 2, text: "ALMOST THERE" },
      { at: { x: 0.5, y: 1.8, z: 16.98 }, facing: 0, text: "Everything is\nperfectly normal." },
      { at: { x: 10.98, y: 1.8, z: 11 }, facing: Math.PI / 2, text: "LOST\none exit" },
    ];
    signs.forEach(({ at, facing, text }, i) => {
      new TextPanel(scope, `sign-${i}`, { width: 1.6, height: 0.8, size: 0.18, background: "#f2ead2", at, facing }).set(text, "#4a2a2a");
    });

    const groups = CARD_AREAS.map((area) =>
      area.map(([x, z]) => {
        scope.box("stand", { minX: x - 0.25, maxX: x + 0.25, minY: 0, maxY: 1.1, minZ: z - 0.25, maxZ: z + 0.25 }, "#8a5a3c");
        return { x, y: 1.35, z };
      }),
    );
    const cardSpots = groups.flat();

    const crowd = new Mannequins(ctx, bounds, CONFIG.stacked.mannequins, { height: HEIGHT, cards: cardSpots });
    const flip = new GravityFlip(ctx);
    const copy = new Copycat(ctx, "#c2477f");
    const sensor = new MotionSensor(ctx);
    const shapes = [0, 1].map(() => new Stalker(ctx, bounds, buildFigure(scope, "shape", "#1a1714", { eyes: "#d8d2a0" }), CONFIG.motionLights));
    /** Puts the shapes in the corners furthest from the player. */
    const scatter = (): void => {
      const away = [...CORNERS].sort((a, b) => Math.hypot(b[0] - player.pos.x, b[1] - player.pos.z) - Math.hypot(a[0] - player.pos.x, a[1] - player.pos.z));
      shapes.forEach((shape, i) => shape.place(away[i]![0], away[i]![1]));
    };
    const showShapes = (on: boolean): void => shapes.forEach((shape) => shape.mesh.setEnabled(on));

    const turns: Turn[] = [
      {
        line: mannequinRule.line,
        start: () => crowd.appear(),
        update: (dt) => crowd.update(dt),
        stop: () => crowd.vanish(),
        onHit: () => crowd.sendHome(),
      },
      { line: gravityRule.line, start: () => flip.start(), update: (dt) => flip.update(dt), stop: () => flip.stop(), onHit() {} },
      { line: copycatRule.line, start: () => copy.reset(), update: (dt) => copy.update(dt), stop: () => copy.reset(), onHit: () => copy.reset() },
      {
        line: "Rest, and you'll be in the dark.",
        start() {
          sensor.reset();
          scatter();
          showShapes(true);
        },
        update(dt) {
          sensor.update(dt);
          if (!ctx.canBeHit()) return;
          for (const shape of shapes) {
            if (sensor.dark) shape.chase(dt);
            shape.warn();
            if (shape.touching() && ctx.hit()) return;
          }
        },
        stop() {
          showShapes(false);
          ctx.setLight(1);
        },
        onHit() {
          sensor.reset();
          scatter();
        },
      },
    ];
    for (const turn of turns) turn.stop();

    /** Every rule comes up once before any comes back, and never twice in a row. */
    const order: Turn[] = [];
    const draw = (): Turn => {
      if (!order.length) {
        const left = [...turns];
        while (left.length) order.push(...left.splice(Math.floor(rng() * left.length), 1));
        if (order[0] === state.now) order.push(order.shift()!);
      }
      return order.shift()!;
    };
    const state = {
      bounds,
      height: HEIGHT,
      cardSpots,
      cardGroups: groups,
      crowd,
      copy,
      flip,
      sensor,
      shapes,
      now: undefined as Turn | undefined,
      next: undefined as Turn | undefined,
      /** Seconds until the rule changes. */
      left: 0,
      update(dt: number) {
        if (!state.now) begin(draw());
        state.left -= dt;
        if (state.left <= c.warning) {
          if (!state.next) {
            state.next = draw();
            sound.warning();
            ctx.hint(state.next.line);
          }
          ctx.alert(0.55 + 0.45 * Math.cos(state.left * Math.PI * 2));
        }
        if (state.left <= 0) begin(state.next!);
        state.now!.update(dt);
      },
      onHit: () => state.now?.onHit(),
    };
    const begin = (turn: Turn): void => {
      state.now?.stop();
      state.now = turn;
      state.next = undefined;
      state.left += c.every;
      ctx.hint(turn.line);
      turn.start();
    };
    return state;
  },
};

export default floor13;
