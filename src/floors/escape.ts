import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { CONFIG } from "../config";
import { Motions } from "../core/motions";
import type { Picture } from "../puzzles/art";
import { shuffled } from "../puzzles/card-choice";
import { Dials, Order, plates, Switches, WallSafe } from "../puzzles/locks";
import { PictureSheet } from "../puzzles/pictures";
import { COLUMNS, COMPASS, DIRECTIONS, makeCode, makeScales, makeTiles, makeWord, ROMAN, ROWS, SEARCHED } from "../puzzles/roof";
import { nameOf } from "../puzzles/things";
import { Trail, type Link } from "../puzzles/trail";
import { pick } from "../core/rng";
import { beside, fixed, loose, standLamp, treasure, type WallAt } from "./fixtures";
import { Hiding } from "./hiding";
import type { Machine } from "./machine";
import type { FloorContext, Notebook, Usable } from "./types";

const WOOD = "#8a5a3c";
const BRASS = "#c99a3f";
const DARK = "#2a3038";
const PLANTS = [[-6.4, 2.2], [-6.4, 5.6], [-6.4, 7], [6.4, 2.2], [6.4, 7.35], [6.4, 8.4]] as const;
const SUNDIAL = { x: -4.2, z: 3.2, top: 0.95, wide: 0.46 };
const TILES = { x: [2.5, 3.35, 4.2], z: [2.3, 3.15, 4, 4.85], size: 0.76 };
const WINDOWS = 5;
const BELLS = 4;
/** Which parts put a picture over the gate. */
const LIGHTS_UP = [3, 6, 8, 9];

/** Twelve locks, each a different kind of puzzle, between the elevator and the way off the roof. Nothing hunts here, and nothing costs time. */
export class RoofEscape {
  readonly trail: Trail;
  /** What it was all set to, for tests. */
  readonly answers;
  private readonly motions = new Motions();
  private readonly notes: readonly (readonly string[])[];
  private readonly every: ((dt: number) => void)[] = [];

  constructor(private readonly ctx: FloorContext, private readonly machine: Machine, night: boolean) {
    const { scope, riddleRng: rng, sound } = ctx;
    const { motions } = this;
    const { edge } = CONFIG.roof;
    const before = new Set(scope.scene.meshes);
    const { wanted, dialed, crank } = machine.order;
    const solve = (i: number): void => this.trail.solve(i);

    // 2. The telescope. It takes the numbers on the backs, by the floors they came from.
    const view = this.board(5.3, 9, 2.4, 2.55, 0);
    this.telescope(5.3, 9.35);
    const telescope = new Dials(ctx, dialed.map(({ number }) => number), {
      at: { ...view, y: 1.25 }, labels: dialed.map(({ floor }) => `FL ${floor}`), button: "Look through the telescope", wrong: "Clouds. Only clouds.",
      onSolved: () => solve(1),
    });

    // 3. A building far away, with some of its windows lit. The switches want the same.
    const awake = Array.from({ length: WINDOWS }, () => rng() < 0.5);
    // Never all alike: that could be anybody's guess.
    if (awake.every((one) => one === awake[0])) awake[Math.floor(rng() * WINDOWS)] = !awake[0];
    const tower = { ...view, y: 2.16 };
    fixed(scope, tower, [-1.1, 1.1, -0.26, 0.26, 0.004, 0.02], "#1d2742");
    const lights = awake.map((lit, i) => {
      const at = beside(tower, (i - (WINDOWS - 1) / 2) * 0.42);
      fixed(scope, at, [-0.13, 0.13, -0.17, 0.17, 0.02, 0.025], "#10172a");
      const light = lit ? loose(scope, at, [-0.11, 0.11, -0.15, 0.15, 0.025, 0.03], "#ffd970", 1, "window") : null;
      light?.setEnabled(false);
      return light;
    });
    const switches = new Switches(ctx, motions, awake, {
      at: { ...this.board(-4, 7.22, 2.7, 2, Math.PI), y: 1.35 }, lever: "Pull the big lever", wrong: "Something hums, and gives up.",
      onSolved: () => solve(2),
    });

    // 4. Four bells, and lamps that teach the order to ring them in.
    const belfry = this.board(-4, 9.6, 3, 2.3, 0);
    const bells = Array.from({ length: BELLS }, (_, i) => beside({ ...belfry, y: 1.35 }, (i - (BELLS - 1) / 2) * 0.68));
    const teachers = bells.map((at) => {
      fixed(scope, at, [-0.13, 0.13, -0.16, 0.08, 0.02, 0.2], BRASS, 0.15);
      fixed(scope, at, [-0.17, 0.17, -0.2, -0.15, 0.01, 0.23], BRASS, 0.15);
      fixed(scope, at, [-0.03, 0.03, 0.08, 0.16, 0.02, 0.12], WOOD);
      fixed(scope, at, [-0.12, 0.12, 0.5, 0.74, 0.004, 0.02], DARK);
      const lamp = loose(scope, at, [-0.09, 0.09, 0.53, 0.71, 0.02, 0.06], "#ffe27a", 1, "teacher");
      lamp.setEnabled(false);
      return lamp;
    });
    const song = shuffled(rng, bells.map((_, i) => i));
    const key = treasure(scope, motions, "key", { x: belfry.x, y: 1.7, z: belfry.z - 0.35 });
    const chimes = new Order(ctx, song, {
      places: bells, label: (i) => `Ring bell ${i + 1}`, wrong: "Not quite the song. Listen again.", lamp: [0.26, 0.02],
      onPress: () => sound.ding(),
      onSolved: () => {
        key.find();
        solve(3);
      },
    });
    let time = 0;
    this.every.push((dt) => {
      const { note, rest } = CONFIG.roof.song;
      time = (time + dt) % (note * BELLS + rest);
      const now = this.trail.at === 3 ? song[Math.floor(time / note)] : undefined;
      // A little dark between two notes.
      teachers.forEach((lamp, i) => lamp.setEnabled(i === now && time % note < note * 0.75));
    });

    // 5. The pigeon house. Its key was in the bells.
    const loft = this.board(-3.5, 0.45, 1.3, 1.95, Math.PI);
    this.pigeon(-3.5, 1.95, 0.45);
    const flown = shuffled(rng, DIRECTIONS);
    const flight = flown.map((way) => pick(rng, COMPASS[way]));
    const house = new WallSafe(ctx, motions, { ...loft, y: 1.4 }, {
      key: () => this.trail.at >= 4, label: "the pigeon house", color: "#8c6a4a",
      onOpen: () => {
        house.write(flight.join("\n"));
        solve(4);
      },
    });

    // 6. The compass.
    const rose = { ...this.board(3.5, 0.45, 1.7, 2.1, Math.PI), y: 1.4 };
    const points = { north: [0, 0.46], east: [0.52, 0], south: [0, -0.46], west: [-0.52, 0] } as const;
    fixed(scope, rose, [-0.03, 0.03, -0.3, 0.3, 0.01, 0.02], BRASS, 0.2);
    fixed(scope, rose, [-0.35, 0.35, -0.03, 0.03, 0.01, 0.02], BRASS, 0.2);
    const ways = DIRECTIONS.map((way) => beside(rose, points[way][0], points[way][1]));
    plates(ctx, DIRECTIONS.map((way) => ({ text: way[0]!.toUpperCase() })), ways, BRASS, 0.32);
    const compass = new Order(ctx, flown.map((way) => DIRECTIONS.indexOf(way)), {
      places: ways, label: (i) => `Press ${DIRECTIONS[i]}`, wrong: "The needle spins back. The pigeon flew another way.", lamp: [0.2, 0.02],
      onSolved: () => solve(5),
    });

    // 7. The sundial says a number, and so does every plant.
    const hours = shuffled(rng, ROMAN.map((_, i) => i + 1)).slice(0, PLANTS.length);
    const shaded = Math.floor(rng() * PLANTS.length);
    this.sundial(hours[shaded]!, night);
    const tags = new PictureSheet(scope, hours.map((hour) => ({ text: ROMAN[hour - 1]! })), BRASS);
    PLANTS.forEach(([x, z], i) => {
      this.pot(x, z);
      const side = Math.sign(x);
      tags.flat(i, { x: x - side * 0.29, y: 0.66, z }, (side * Math.PI) / 2, 0.36);
    });
    const garden = new Hiding(ctx, rng, "plant", PLANTS.map(([x, z], i) => ({ spot: { x: x - Math.sign(x) * 0.32, y: 0.95, z }, label: `Look behind plant ${ROMAN[hours[i]! - 1]}` })), shaded, () => solve(6));

    // 8. A message in pictures, and a chart to read it with.
    const code = makeCode(rng);
    const chart = this.board(4, 6.55, 2.4, 2.1, 0);
    const signs = new PictureSheet(scope, code.map(({ sign }) => ({ picture: sign })), BRASS);
    const letters = new PictureSheet(scope, code.map(({ letter }) => ({ text: letter })), DARK);
    code.forEach((_, i) => {
      const at = beside({ ...chart, y: i < 7 ? 1.84 : 1.4 }, ((i % 7) - (i < 7 ? 3 : 2.5)) * 0.32);
      signs.flat(i, beside(at, 0, 0.07, 0.02), at.facing, 0.24);
      letters.flat(i, beside(at, 0, -0.13, 0.02), at.facing, 0.17);
    });
    const target = Math.floor(rng() * SEARCHED.length);
    const word = SEARCHED[target]!;
    const strip = { ...chart, y: 0.96 };
    fixed(scope, strip, [-0.86, 0.86, -0.19, 0.19, 0.004, 0.012], DARK);
    const message = [...word].map((letter, i) => signs.flat(code.findIndex((one) => one.letter === letter), beside(strip, (i - 1.5) * 0.4, 0, 0.02), strip.facing, 0.34));
    for (const mesh of message) mesh.setEnabled(false);
    const lamp = standLamp(scope, motions, { x: 2.35, z: 6.5 });
    this.tank(3, 8.5);
    this.dish(-2.1, 1.7);
    // In the order of the words.
    const searched = new Hiding(ctx, rng, "roof", [
      { spot: lamp.spot, label: "Look under the lamp shade", open: () => lamp.open() },
      { spot: { x: 4, y: 0.6, z: 7.68 }, label: "Look in the vent" },
      { spot: { x: 2.52, y: 1.1, z: 8.5 }, label: "Look behind the tank" },
      { spot: { x: -2.1, y: 1.25, z: 1.45 }, label: "Look inside the satellite dish" },
    ], target, () => solve(7));

    // 9. Tiles to cross, with one of the right kind in every row.
    const floor = makeTiles(rng);
    const stones = new PictureSheet(scope, floor.tiles.map((picture) => ({ picture })), WOOD);
    const lit = floor.tiles.map((_, i) => {
      const [x, z] = [TILES.x[i % COLUMNS]!, TILES.z[Math.floor(i / COLUMNS)]!];
      stones.lying(i, { x, y: 0.03, z }, TILES.size - 0.08);
      const rim = scope.box("rim", { minX: x - TILES.size / 2, maxX: x + TILES.size / 2, minY: 0.012, maxY: 0.02, minZ: z - TILES.size / 2, maxZ: z + TILES.size / 2 }, "#5fc26a", { solid: false, glow: 0.9 });
      rim.setEnabled(false);
      return rim;
    });
    let crossed = 0;
    let on = -1;
    this.every.push(() => {
      const { x, y, z } = ctx.player.pos;
      const { tile } = CONFIG.roof;
      const was = on;
      on = y > 0.05 ? -1 : floor.tiles.findIndex((_, i) => Math.abs(x - TILES.x[i % COLUMNS]!) < tile && Math.abs(z - TILES.z[Math.floor(i / COLUMNS)]!) < tile);
      if (on < 0 || on === was || this.trail.at !== 8) return;
      const row = Math.floor(on / COLUMNS);
      if (on % COLUMNS !== floor.right[row] || row > crossed) {
        ctx.say(crossed ? "The tiles go dark. From the first row again." : "That one stays dark. The first row is by the elevator.");
        crossed = 0;
        for (const rim of lit) rim.setEnabled(false);
        return sound.thud();
      }
      if (row < crossed) return;
      crossed++;
      lit[on]!.setEnabled(true);
      sound.tick();
      if (crossed === ROWS) solve(8);
    });

    // 10. On the back of the telescope: three scales, and four buttons.
    const { order, scales } = makeScales(rng);
    const back = { x: view.x, y: 1.15, z: 9.06, facing: Math.PI };
    scales.forEach((one, i) => this.scale(beside(back, (i - 1) * 0.78, 0.82), one));
    const shown = shuffled(rng, order);
    const buttons = shown.map((_, i) => beside(back, (i - 1.5) * 0.56));
    plates(ctx, shown.map((picture) => ({ picture })), buttons, WOOD, 0.44);
    const weighing = new Order(ctx, order.map((picture) => shown.indexOf(picture)), {
      places: buttons, label: (i) => `Press the ${nameOf(shown[i]!)}`, wrong: "The scales disagree.", lamp: [0.29, 0.02],
      onSolved: () => solve(9),
    });

    // 11. Four pictures over the gate, and a word on it.
    const { word: last, pictures, dials } = makeWord(rng);
    const over: WallAt = { x: 0, y: 2.8, z: edge - 0.1, facing: 0 };
    fixed(scope, over, [-1.4, 1.4, -0.32, 0.32, -0.04, 0], DARK);
    const pinned = new PictureSheet(scope, pictures.map((picture) => ({ picture })), BRASS);
    const badges = pictures.map((_, i) => pinned.flat(i, beside(over, (i - 1.5) * 0.62, 0, 0.02), 0, 0.54));
    for (const badge of badges) badge.setEnabled(false);
    let spelling!: Dials;
    // Its parts go up with the gate.
    machine.hang(this.apart(() => {
      spelling = new Dials(ctx, [...last].map((letter, i) => dials[i]!.indexOf(letter)), {
        at: { x: 0, y: 1.35, z: edge - 0.08, facing: 0 }, faces: dials, button: "Try the word", wrong: "The gate has never heard of that word.",
        onSolved: () => {
          machine.ready = true;
          solve(10);
        },
      });
    }));

    this.settle(before, new Set([...message, ...badges]));

    // Whatever the parts before it switch on.
    this.every.push(() => {
      const { at } = this.trail;
      for (const light of lights) light?.setEnabled(at >= 2);
      for (const mesh of message) mesh.setEnabled(at >= 7);
      badges.forEach((badge, i) => {
        if (at < LIGHTS_UP[i]! || badge.isEnabled()) return;
        badge.setEnabled(true);
        ctx.say("A picture lit up over the gate.");
      });
    });

    const lock = (of: { readonly usables: readonly Usable[]; readonly step: Usable | null }, words: Pick<Link, "clue" | "where" | "hints">): Link => ({
      ...words, placed: true, get usables() { return of.usables; }, get step() { return of.step; },
    });
    const floors = (which: readonly { floor: number }[]): string => which.map(({ floor }) => `floor ${floor}'s`).join(", then ");
    const line = <T,>(all: readonly T[], say: (one: T) => string): string => all.map(say).join(", ");
    this.answers = { awake, song, flown, flight, hour: hours[shaded]!, code, word, floor, order, scales, last, pictures, dialed, crank };
    this.trail = new Trail([
      {
        clue: "The gate wants the keepsakes the elevator had no use for.",
        where: "The machine on the left. Each note is a riddle for one keepsake from the tables by the gate. Fill the plates, left to right.",
        get usables() { return []; },
        get step() { return machine.step; },
        hints: ["Each line in the notebook is a riddle for one keepsake.", "The first riddle is for the plate on the left.", `From the left: ${line(wanted, ({ name }) => name)}.`],
      },
      lock(telescope, {
        clue: `Telescope numbers: ${floors(dialed)}.`,
        where: "The machine shows every keepsake's number. Your notes say which floor each is from. Turn the dials on the telescope, on the right.",
        hints: ["Every plate on the machine has a number now.", "Find the keepsake from each floor, and use its number.", `The numbers are ${line(dialed, ({ number }) => String(number))}.`],
      }),
      lock(switches, {
        clue: "Somebody out there left a message in their windows.",
        where: "Some of the five windows over the telescope's dials are lit. Match the five switches behind the machine: lit is up. Pull the lever.",
        hints: ["There are five windows over the telescope's dials. Remember them.", "The switches are on the back of the machine. Lit means up.", `Left to right: ${line(awake, (one) => (one ? "up" : "down"))}.`],
      }),
      lock(chimes, {
        clue: "The bells would like to teach you a song.",
        where: "The four bells, far back on the left. The lamps over them flash in order. Ring the bells in that order.",
        hints: ["Watch the lamps over the bells. There's a rest before it starts again.", "One lamp for every bell. Ring them in the order they flash.", `Bells ${line(song, (i) => String(i + 1))}.`],
      }),
      lock({ get usables() { return house.open ? [] : [house.usable]; }, get step() { return house.open ? null : house.usable; } }, {
        clue: "A little key. Somebody small lives up here, too.",
        where: "The pigeon house, left of the doors as you step out. Unlock it.",
        hints: ["Who else lives on a roof?", "Look back toward the elevator.", "Unlock the pigeon house, left as you step out."],
      }),
      lock(compass, {
        clue: "The compass wants to know which way the pigeon flew.",
        where: "The compass, right of the doors as you step out. The pigeon's letter names four directions. Press them in that order.",
        hints: ["Each line of the letter belongs to one direction.", "The sun gets up in the east.", `Press ${line(flown, (way) => way)}.`],
      }),
      lock(garden, {
        clue: night ? "The moon has been pointing at it all night." : "The sun has been pointing at it all day.",
        where: "The stone dial on the left. Its shadow points at a number. Look behind the plant with that number, in Roman numerals.",
        hints: ["The shadow on the dial points at a number.", "V is five, X is ten. An I in front takes one away.", `It's number ${hours[shaded]}. Look behind plant ${ROMAN[hours[shaded]! - 1]}.`],
      }),
      lock(searched, {
        clue: "A message in pictures. The chart knows how to read.",
        where: "The chart on the right turns pictures into letters. The bottom row spells something up here. Go search it. (A dish is a satellite dish.)",
        hints: ["Find each picture of the bottom row in the chart.", "It's four letters, and it's something up here on the roof.", `It says ${word}.`],
      }),
      {
        clue: `Cross the tiles. Step only on ${floor.name}.`,
        where: "The picture tiles on the right. Start near the elevator. Step on one tile in every row.", placed: true,
        look: { spot: { x: TILES.x[1]!, y: 0, z: TILES.z[1]! }, see: () => solve(8) },
        hints: ["One tile in every row is right. Start with the row by the elevator.", "You can walk between the tiles. Only their middles count.", `Step on: ${line(floor.right, (col) => ["left", "middle", "right"][col]!)}.`],
      },
      lock(weighing, {
        clue: "Everything here has been weighed. Lightest first, please.",
        where: "The back of the telescope's board. On each scale, the lower side is heavier. Press the four pictures, lightest to heaviest.",
        hints: ["Three scales, four things. One is never the heavy one.", "Find the lightest. Then see what it was weighed against.", `${line(order, nameOf)}.`],
      }),
      lock(spelling, {
        clue: "Four pictures over the gate. Listen to how each one starts.",
        where: "The gate. Turn its dials to the first letter of each picture above it, left to right.",
        hints: ["Say what each picture shows. The first letter is all you need.", "Together, the four letters make a word.", `The word is ${last}.`],
      }),
      {
        clue: crank ? `One last thing: turn the crank. Floor ${crank.floor} knows how often.` : "Turn the crank.",
        where: "The red crank on the machine. Turn it as often as the number of that floor's keepsake, then let it rest.",
        get usables() { return []; },
        get step() { return machine.step; },
        hints: ["The machine still shows the numbers.", "Your notes say which keepsake is from that floor.", `Turn it ${machine.crankTurns} times, then wait.`],
      },
    ]);
    const from = wanted.map(({ name, floor: at }) => `The ${name}: from floor ${at}.`);
    this.notes = [wanted.map(({ riddle }) => riddle), from, [], [], [], flight.map((one) => `${one[0]!.toUpperCase()}${one.slice(1)}.`), [], [], [], [], [], from];
  }

  /** Everything the locks offer right now. The machine offers its own. */
  get usables(): readonly Usable[] {
    return this.machine.open ? [] : this.trail.usables;
  }

  get notebook(): Notebook {
    const { at, links } = this.trail;
    return { title: `The way off the roof: ${at} of ${links.length} solved.`, heading: "", lines: this.notes[at]!, enough: false };
  }

  update(dt: number): void {
    this.motions.update(dt);
    if (this.machine.fed) this.trail.solve(0);
    for (const each of this.every) each(dt);
  }

  /** Pictures that never move or go away are drawn together, one draw for every sheet. */
  private settle(before: ReadonlySet<unknown>, changing: ReadonlySet<Mesh>): void {
    const { scope } = this.ctx;
    const sheets = new Map<unknown, Mesh[]>();
    for (const mesh of scope.scene.meshes as Mesh[]) {
      if (before.has(mesh) || changing.has(mesh) || mesh.name !== "picture" || mesh.parent || mesh.getTotalVertices() !== 4) continue;
      sheets.set(mesh.material, [...(sheets.get(mesh.material) ?? []), mesh]);
    }
    for (const planes of sheets.values()) {
      const merged = Mesh.MergeMeshes(planes, true, true)!;
      merged.name = "pictures";
      merged.isPickable = false;
      merged.freezeWorldMatrix();
      scope.onDispose(() => merged.dispose());
    }
  }

  /** Someone is at the part that comes next, whatever else hangs nearby. */
  get busy(): boolean {
    const { x, z } = this.ctx.player.pos;
    return !this.machine.open && this.trail.usables.some(({ spot }) => Math.hypot(spot.x - x, spot.z - z) < CONFIG.roof.busy);
  }

  /** Builds something with details of its own, so that all of it can move. */
  private apart(build: () => void): Mesh[] {
    const { scope } = this.ctx;
    scope.finishDetails();
    const before = new Set(scope.scene.meshes);
    build();
    scope.finishDetails();
    return scope.scene.meshes.filter((mesh) => !before.has(mesh)) as Mesh[];
  }

  /** A wooden board on two posts. Too tall to climb, all the way down. */
  private board(x: number, z: number, wide: number, tall: number, facing: 0 | typeof Math.PI): WallAt {
    const { scope } = this.ctx;
    const half = wide / 2;
    scope.solid({ minX: x - half, maxX: x + half, minY: 0, maxY: tall, minZ: z - 0.05, maxZ: z + 0.05 });
    scope.detail({ minX: x - half, maxX: x + half, minY: 0.62, maxY: tall, minZ: z - 0.03, maxZ: z + 0.03 }, "#b98a5c");
    scope.detail({ minX: x - half - 0.06, maxX: x + half + 0.06, minY: tall, maxY: tall + 0.07, minZ: z - 0.09, maxZ: z + 0.09 }, WOOD);
    for (const side of [-1, 1]) scope.detail({ minX: x + side * half - 0.05, maxX: x + side * half + 0.05, minY: 0, maxY: tall, minZ: z - 0.05, maxZ: z + 0.05 }, WOOD);
    return { x, y: 1.5, z: facing ? z + 0.035 : z - 0.035, facing };
  }

  private telescope(x: number, z: number): void {
    const { scope } = this.ctx;
    // Over the board, looking out at the city.
    scope.round({ x, z: z - 0.35, minY: 2.6, maxY: 2.86, low: 0.05, high: 0.05 }, DARK);
    scope.detail({ minX: x - 0.12, maxX: x + 0.12, minY: 2.86, maxY: 3.1, minZ: z - 0.8, maxZ: z + 0.35 }, BRASS, 0.1);
    scope.detail({ minX: x - 0.16, maxX: x + 0.16, minY: 2.82, maxY: 3.14, minZ: z + 0.35, maxZ: z + 0.6 }, DARK);
  }

  private pigeon(x: number, y: number, z: number): void {
    const { scope } = this.ctx;
    const part = (a: number, b: number, c: number, d: number, e: number, f: number, color: string): void =>
      scope.detail({ minX: x + a, maxX: x + b, minY: y + c, maxY: y + d, minZ: z + e, maxZ: z + f }, color);
    part(-0.16, 0.12, 0.12, 0.28, -0.07, 0.07, "#8f9aa8");
    part(-0.28, -0.16, 0.14, 0.2, -0.04, 0.04, "#6f7a88");
    part(0.06, 0.18, 0.24, 0.4, -0.05, 0.05, "#6b8a86");
    part(0.18, 0.24, 0.31, 0.34, -0.02, 0.02, "#e0a040");
    for (const leg of [-0.04, 0.04]) part(leg - 0.01, leg + 0.01, 0.06, 0.12, -0.01, 0.01, "#d0705a");
  }

  /** A stone with the hours on top, and a shadow across one of them. */
  private sundial(hour: number, night: boolean): void {
    const { scope } = this.ctx;
    const { x, z, top, wide } = SUNDIAL;
    const half = wide * 0.7;
    scope.solid({ minX: x - half, maxX: x + half, minY: 0, maxY: top, minZ: z - half, maxZ: z + half });
    scope.round({ x, z, minY: 0, maxY: 0.12, low: 0.42, high: 0.36 }, "#8f8a80");
    scope.round({ x, z, minY: 0.12, maxY: top - 0.1, low: 0.22, high: 0.2 }, "#a8a297");
    scope.round({ x, z, minY: top - 0.1, maxY: top, low: wide, high: wide }, night ? "#aab4c8" : "#d8d2c2", 0.15, 24);
    const numbers = new PictureSheet(scope, ROMAN.map((_, i) => ({ text: String(i + 1) })), "", null);
    ROMAN.forEach((_, i) => {
      const angle = ((i + 1) / 12) * Math.PI * 2;
      numbers.lying(i, { x: x + Math.sin(angle) * wide * 0.8, y: top + 0.006, z: z + Math.cos(angle) * wide * 0.8 }, 0.17);
    });
    const angle = (hour / 12) * Math.PI * 2;
    const long = wide * 0.62;
    const shadow = scope.box("shadow", { minX: x - 0.02, maxX: x + 0.02, minY: top + 0.002, maxY: top + 0.005, minZ: z - long / 2, maxZ: z + long / 2 }, "#2a2622", { solid: false, moves: true });
    shadow.position.x += (Math.sin(angle) * long) / 2;
    shadow.position.z += (Math.cos(angle) * long) / 2;
    shadow.rotation.y = angle;
    scope.detail({ minX: x - 0.015, maxX: x + 0.015, minY: top, maxY: top + 0.07, minZ: z - 0.015, maxZ: z + 0.015 }, BRASS, 0.2);
  }

  /** Tall enough that nobody can climb it. */
  private pot(x: number, z: number): void {
    const { scope } = this.ctx;
    scope.solid({ minX: x - 0.26, maxX: x + 0.26, minY: 0, maxY: 1.5, minZ: z - 0.26, maxZ: z + 0.26 });
    for (const [minY, maxY, low, high, color] of [
      [0, 0.86, 0.2, 0.28, "#b8693f"], [0.86, 0.94, 0.31, 0.31, "#cf7f50"], [0.94, 1.35, 0.34, 0.26, "#3f7a45"], [1.35, 1.62, 0.26, 0.05, "#569a55"],
    ] as const) scope.round({ x, z, minY, maxY, low, high }, color);
  }

  private tank(x: number, z: number): void {
    const { scope } = this.ctx;
    scope.solid({ minX: x - 0.42, maxX: x + 0.42, minY: 0, maxY: 2.2, minZ: z - 0.42, maxZ: z + 0.42 });
    for (const dx of [-0.3, 0.3]) for (const dz of [-0.3, 0.3]) scope.detail({ minX: x + dx - 0.03, maxX: x + dx + 0.03, minY: 0, maxY: 0.8, minZ: z + dz - 0.03, maxZ: z + dz + 0.03 }, DARK);
    scope.round({ x, z, minY: 0.75, maxY: 1.95, low: 0.42, high: 0.42 }, "#9a6b45", 0, 14);
    for (const y of [0.95, 1.7]) scope.round({ x, z, minY: y, maxY: y + 0.05, low: 0.435, high: 0.435 }, DARK, 0, 14);
    scope.round({ x, z, minY: 1.95, maxY: 2.35, low: 0.48, high: 0.02 }, "#6d7f86", 0, 14);
  }

  private dish(x: number, z: number): void {
    const { scope } = this.ctx;
    scope.solid({ minX: x - 0.2, maxX: x + 0.2, minY: 0, maxY: 1.5, minZ: z - 0.12, maxZ: z + 0.2 });
    scope.round({ x, z, minY: 0, maxY: 1.2, low: 0.06, high: 0.05 }, DARK);
    for (const [size, near, color] of [[0.4, 0, "#dfe4e6"], [0.3, -0.03, "#c4ccd0"], [0.16, -0.06, "#aab4ba"]] as const) {
      scope.detail({ minX: x - size, maxX: x + size, minY: 1.25 - size * 0.75, maxY: 1.25 + size * 0.75, minZ: z - 0.05 + near, maxZ: z + near }, color);
      scope.detail({ minX: x - size * 0.75, maxX: x + size * 0.75, minY: 1.25 - size, maxY: 1.25 + size, minZ: z - 0.05 + near, maxZ: z + near }, color);
    }
    scope.detail({ minX: x - 0.015, maxX: x + 0.015, minY: 1.235, maxY: 1.265, minZ: z - 0.3, maxZ: z - 0.1 }, DARK);
  }

  /** Two things on a beam. The heavier one hangs lower. */
  private scale(at: WallAt, { left, right, heavier }: { left: Picture; right: Picture; heavier: "left" | "right" }): void {
    const { scope } = this.ctx;
    const down = heavier === "right" ? 1 : -1;
    fixed(scope, at, [-0.36, 0.36, -0.36, 0.3, 0.004, 0.01], "#f0e6c8");
    fixed(scope, at, [-0.02, 0.02, -0.32, 0.2, 0.01, 0.025], DARK);
    const beam = loose(scope, beside(at, 0, 0.18), [-0.24, 0.24, -0.015, 0.015, 0.025, 0.035], WOOD, 0, "beam");
    // Seen from the other side, so its right is the other way.
    beam.rotation.z = down * 0.38;
    const sheet = new PictureSheet(scope, [{ picture: left }, { picture: right }], WOOD);
    for (const [i, side] of [[0, -1], [1, 1]] as const) {
      const low = 0.18 - side * down * 0.09;
      fixed(scope, at, [side * 0.21 - 0.006, side * 0.21 + 0.006, low - 0.16, low, 0.025, 0.03], DARK);
      sheet.flat(i, beside(at, side * 0.2, low - 0.27, 0.03), at.facing, 0.25);
    }
  }
}
