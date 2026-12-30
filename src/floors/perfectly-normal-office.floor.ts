import { CreateCylinder } from "@babylonjs/core/Meshes/Builders/cylinderBuilder";
import { CONFIG } from "../config";
import type { Box, Vec3 } from "../core/physics";
import { pick } from "../core/rng";
import { TextPanel } from "../core/text-panel";
import { canSee } from "../core/view";
import { shuffled } from "../puzzles/card-choice";
import type { Picture } from "../puzzles/art";
import { GlassCase } from "../puzzles/case";
import { Motions } from "../core/motions";
import { WALL_RIDDLES } from "../puzzles/wall-riddles";
import { follow, PickOne, Trail, type Link } from "../puzzles/trail";
import { PictureSheet } from "../puzzles/pictures";
import { brief, OBJECT_NAMES, OBJECTS } from "../puzzles/riddles";
import { nameOf, Things } from "../puzzles/things";
import { beside, fixed, hang, hangPictures, onFar, onLeft, onNear, onRight, type Kind } from "./fixtures";
import { buildShell, hangPosters } from "./kit";
import { armchair } from "./furniture";
import { shape } from "./shapes";
import { garland } from "./decor";
import type { FloorDef, Usable } from "./types";

/** Three rooms in a row. The first two end in a locked door, and the last one has the card. */
const DOORS = [8, 16] as const;
const DOOR = { half: 0.9, height: 2.2, thick: 0.2 };
const BOUNDS = { minX: -9, maxX: 9, maxZ: 24 };

const DESKS = [[-5.5, 4], [5.5, 4]] as const;
const TABLE = { x: -3.5, z: 12 };
const CHAIRS = [[-5.5, 3.5], [5.5, 3.5], [-5.2, 11.1], [-3.5, 11.1], [-1.8, 11.1], [7, 19]] as const;

/** Everywhere in the first room that each kind of thing can be. */
const CLOCKS = [
  { x: -8.97, y: 1.9, z: 2, facing: -Math.PI / 2 }, { x: -8.97, y: 1.9, z: 6, facing: -Math.PI / 2 },
  { x: 8.97, y: 1.9, z: 2, facing: Math.PI / 2 }, { x: 8.97, y: 1.9, z: 6, facing: Math.PI / 2 },
  { x: -4, y: 1.9, z: 0.03, facing: Math.PI }, { x: 4, y: 1.9, z: 0.03, facing: Math.PI }, { x: -5.5, y: 1.9, z: 7.97, facing: 0 },
] as const;
const MUGS = DESKS.flatMap(([x, z]) => [-0.8, 0, 0.8].map((dx) => ({ x: x + dx, y: 0.83, z: z + 0.3 })));
const PLANTS = [[-8.5, 0.6], [8.5, 0.6], [-8.5, 7.4], [8.5, 7.4], [-2.6, 0.6], [2.6, 0.6], [-2.4, 7.4]].map(([x, z]) => ({ x: x!, y: 0.2, z: z! }));

/** Below each of these is a stand that may hold the card. */
const STANDS = [[-6, 21], [-2, 19], [2.5, 19.5], [6, 21.5]] as const;

/** Where the key may be. Each riddle fits only one of them. */
const HIDING = [
  { name: "rug", riddle: "Everyone walks all over me. I never get up.", spot: { x: 0, y: 0.35, z: 4.2 } },
  { name: "air vent", riddle: "I breathe all day for the whole building.", spot: { x: -6.5, y: 1.55, z: 0.12 } },
  { name: "lamp", riddle: "I have a shade and I'm never in it.", spot: { x: 3, y: 1.1, z: 2.62 } },
  { name: "copier", riddle: "Show me anything. I'll say exactly the same.", spot: { x: -8, y: 1.15, z: 4 } },
  { name: "armchair", riddle: "I have two arms and I never hug anyone.", spot: { x: 7.7, y: 0.3, z: 3.85 } },
] as const;
const DRAWER = { x: -4.85, y: 0.5, z: 3.98 };
const FUSE_BOX = { x: 4.3, y: 1.4, z: 7.9 };

/** On the table in the second room. Only one of them is any help. */
const TABLE_TOP = [-5.4, -3.5, -1.6].map((x) => ({ x, y: 1, z: 12.1 }));
const COLD_NOTE = "This page is cold.\nIt has nothing\nto say to you.";
const COLD_PAGE = { at: { x: 5, y: 1.6, z: 8.23 }, facing: Math.PI, spot: { x: 5, y: 1.6, z: 8.35 } };

/** Pegs on the walls of the last room, with something on each. */
const PEGS = [onFar(-7.4, 24), onFar(-4.4, 24), onFar(2.4, 24), onFar(5.6, 24), onNear(-6.2, 16.2), onNear(-3.2, 16.2)];
/** One riddle over each of these shelves. */
const SHELVES = [
  { x: -8.6, z: 19.8, facing: -Math.PI / 2, wall: { x: -8.97, z: 19.8 } },
  { x: 5, z: 16.6, facing: Math.PI, wall: { x: 5, z: 16.23 } },
  { x: 8.6, z: 20.6, facing: Math.PI / 2, wall: { x: 8.97, z: 20.6 } },
] as const;

/** Employees of the month, on the left wall of the second room, and what each has to say. */
const EMPLOYEES: Partial<Record<Picture, string>> = {
  crab: "I go to every meeting sideways.",
  giraffe: "I look down on everyone. It's my neck.",
  frog: "I catch my lunch with my tongue.",
  ostrich: "I'm a bird who never got off the ground.",
  fish: "I have fins, and no feet to put under a desk.",
  teddy: "I was stuffed before lunch.",
};
const FRAMES = [9.1, 10.2, 11.3, 12.4].map((z) => onLeft(-9, z));
/** Three things on the wall across from them. */
const FIXTURES = [9.6, 11.8, 14].map((z) => onRight(9, z));
const KEPT: readonly Kind[] = ["calendar", "mirror", "bell", "barometer", "map", "telephone"];

/** The last question. Each has one answer among the three, or it isn't asked. */
export const LAST_QUESTIONS: readonly { readonly ask: string; of(name: string): number | string }[] = [
  { ask: "comes first in the alphabet", of: (name) => name },
  { ask: "has the shortest name", of: (name) => name.length },
  { ask: "has the longest name", of: (name) => -name.length },
];

const office: FloorDef = {
  id: "perfectly-normal-office",
  number: 4,
  name: "Perfectly Normal Office",
  riddle: "Nothing is wrong here.\nExcept, maybe, your answers.",
  accent: "#d9a441",
  keepsake: { picture: "clock" },
  /** Three cheerful notes. They are never quite the same distance apart. */
  air: { beat: 0.55, beats: 16, voice: "box", notes: [[0, 12, 1], [1, 16, 1], [2, 19, 2], [7, 12, 1], [8.5, 16, 1], [10, 19, 2]] },
  allows: [],
  stage: 2,
  mistakeCost: CONFIG.office.mistakeCost,
  timeBonus: CONFIG.office.timeBonus,
  build(ctx) {
    const { scope, player, rng, riddleRng, sound } = ctx;
    const { flicker, shadow } = CONFIG.office;
    const between = (least: number, most: number): number => least + Math.floor(riddleRng() * (most - least + 1));
    const wall = "#cfc7ae";
    const paper = { paint: { pattern: "wallpaper", accent: "#d9a441", height: 3 } } as const;
    buildShell(scope, BOUNDS, 3, { floor: "#8f8a78", wall, ceiling: "#e6e0cf", accent: "#d9a441", ground: "carpet" });
    // Somebody was going to have a party. It would have been perfectly normal.
    for (const z of [6, 14, 20]) garland(scope, [BOUNDS.minX, z], [BOUNDS.maxX, z], 2.95, ["#d9a441", "#8fa39a", "#f7efd8"], 30);

    const doors = DOORS.map((z) => {
      const maxZ = z + DOOR.thick;
      scope.box("inner-wall", { minX: BOUNDS.minX, maxX: -DOOR.half, minY: 0, maxY: 3, minZ: z, maxZ }, wall, paper);
      scope.box("inner-wall", { minX: DOOR.half, maxX: BOUNDS.maxX, minY: 0, maxY: 3, minZ: z, maxZ }, wall, paper);
      scope.box("over-door", { minX: -DOOR.half, maxX: DOOR.half, minY: DOOR.height, maxY: 3, minZ: z, maxZ }, wall, paper);
      const box: Box = { minX: -DOOR.half, maxX: DOOR.half, minY: 0, maxY: DOOR.height, minZ: z, maxZ };
      const mesh = scope.box("door", box, "#7a5638", { moves: true });
      const handle = scope.box("handle", { minX: 0.45, maxX: 0.7, minY: -0.03, maxY: 0.03, minZ: -0.18, maxZ: -0.1 }, "#d9a441", { solid: false, glow: 0.4, moves: true });
      handle.parent = mesh;
      for (const [minY, maxY] of [[-0.95, -0.1], [0.1, 0.95]] as const) {
        scope.box("door-panel", { minX: -0.65, maxX: 0.65, minY, maxY, minZ: -0.125, maxZ: 0.125 }, "#8f6845", { solid: false, moves: true }).parent = mesh;
      }
      return { z, box, mesh, open: false };
    });
    const openDoor = (i: number): void => {
      const door = doors[i]!;
      door.open = true;
      scope.world.solids.delete(door.box);
      sound.ding();
      ctx.say(i ? "Another door. Still nothing wrong." : "That opened a door. Nobody looked up.");
    };
    for (const [x, z] of DESKS) {
      shape(scope, "desk", { minX: x - 1, maxX: x + 1, minY: 0, maxY: 0.75, minZ: z + 0.1, maxZ: z + 0.8 }, "#7a5638");
      scope.box("monitor", { minX: x - 0.6, maxX: x - 0.2, minY: 0.8, maxY: 1.1, minZ: z + 0.55, maxZ: z + 0.62 }, "#2c2c2c", { solid: false });
    }
    shape(scope, "table", { minX: TABLE.x - 2.4, maxX: TABLE.x + 2.4, minY: 0, maxY: 0.75, minZ: TABLE.z - 0.5, maxZ: TABLE.z + 0.7 }, "#7a5638");
    const chairs = CHAIRS.map(([x, z]) => {
      const seat: Box = { minX: x - 0.24, maxX: x + 0.24, minY: 0, maxY: 0.9, minZ: z - 0.24, maxZ: z + 0.24 };
      // A mover, because a solid would hide the chair from its own check for being watched.
      scope.world.movers.add(seat);
      scope.onDispose(() => scope.world.movers.delete(seat));
      const mesh = scope.box("chair", { ...seat, minY: 0.4, maxY: 0.5 }, "#3f4a52", { solid: false, moves: true });
      for (const [name, w, minY, maxY, dz] of [["leg", 0.05, -0.45, -0.05, 0], ["back", 0.22, 0.05, 0.5, -0.21]] as const) {
        const part = scope.box(name, { minX: -w, maxX: w, minY, maxY, minZ: dz - 0.03, maxZ: dz + 0.03 }, "#3f4a52", { solid: false, moves: true });
        part.parent = mesh;
      }
      return { mesh, box: seat };
    });

    // Room 1: how many of each thing are there? Nothing in the other rooms looks like them.
    const { least, most } = CONFIG.office.count;
    const some = <T>(places: readonly T[]): T[] => shuffled(riddleRng, places).slice(0, between(least, most));
    const things = { clocks: some(CLOCKS), mugs: some(MUGS), plants: some(PLANTS) };
    const face = new PictureSheet(scope, [{ picture: "clock" }], "#4a3b2a");
    for (const { facing, ...at } of things.clocks) face.flat(0, at, facing, 0.7);
    scope.copies(CreateCylinder("mug", { diameter: 0.13, height: 0.16, tessellation: 12 }, scope.scene), "#d4553f", things.mugs, 0.3);
    scope.copies(CreateCylinder("pot", { diameterTop: 0.46, diameterBottom: 0.32, height: 0.4, tessellation: 12 }, scope.scene), "#b8693f", things.plants);
    scope.copies(CreateCylinder("leaves", { diameterTop: 0, diameterBottom: 0.7, height: 0.95, tessellation: 8 }, scope.scene), "#4f8a4a", things.plants.map(({ x, z }) => ({ x, y: 0.87, z })), 0.15);
    for (const { x, z } of things.plants) scope.round({ x, z, minY: 0.75, maxY: 1.6, low: 0.27, high: 0 }, "#6aa85c", 0.1, 8);
    const panel = (name: string, at: Vec3, width: number, height: number, size: number, background = "#f7efd8", facing = 0) =>
      new TextPanel(scope, name, { width, height, size, background, frame: "#4a3b2a", at, facing });
    const dials = (["clocks", "mugs", "plants"] as const).map((kind, i) => {
      const x = 1.6 + i * 0.8;
      panel(`dial-name-${i}`, { x, y: 1.88, z: 7.97 }, 0.7, 0.25, 0.55).set(kind.toUpperCase(), "#3a2a1c");
      const digit = panel(`dial-${i}`, { x, y: 1.4, z: 7.97 }, 0.55, 0.6, 0.7, "#2c2c2c");
      const dial = {
        kind,
        value: 0,
        usable: {
          spot: { x, y: 1.4, z: 7.86 },
          label: "Turn the dial",
          use() {
            dial.value = (dial.value + 1) % 10;
            digit.set(String(dial.value), "#ffd27a");
            sound.creak();
          },
        },
      };
      digit.set("0", "#ffd27a");
      return dial;
    });
    const hides = pick(riddleRng, HIDING);
    const motions = new Motions();
    hangPosters(scope, BOUNDS, "#d9a441", [
      { wall: "left", along: 14.4, text: "Nothing has\nhappened here\nin 0 days." },
      { wall: "left", along: 22.4, text: "This floor is safe.\nThank you\nfor asking." },
      { wall: "right", along: 17.6, text: "Reminder:\nthe noise\nis normal." },
    ]);
    const vent = hang(scope, motions, "vent", onNear(-6.5));
    scope.box("rug", { minX: -0.8, maxX: 0.8, minY: 0, maxY: 0.02, minZ: 3.4, maxZ: 5 }, "#9a3f4a", { solid: false });
    scope.box("lamp", { minX: 2.96, maxX: 3.04, minY: 0, maxY: 1.4, minZ: 2.96, maxZ: 3.04 }, "#3a2a1c");
    scope.round({ x: 3, z: 3, minY: 0, maxY: 0.05, low: 0.2, high: 0.18 }, "#3a2a1c");
    scope.round({ x: 3, z: 3, minY: 1.35, maxY: 1.75, low: 0.32, high: 0.2 }, "#f2d9a0", 0.7, 14);
    scope.box("copier", { minX: -9, maxX: -8.1, minY: 0, maxY: 0.95, minZ: 3.4, maxZ: 4.6 }, "#d8d4c8");
    scope.box("copier-lid", { minX: -9, maxX: -8.2, minY: 0.95, maxY: 1.02, minZ: 3.5, maxZ: 4.5 }, "#4a5358", { solid: false });
    armchair(scope, { x: 8.3, z: 4 });
    const drawer = scope.box("drawer", { minX: DRAWER.x - 0.3, maxX: DRAWER.x + 0.3, minY: 0.35, maxY: 0.65, minZ: 4.04, maxZ: 4.1 }, "#a8713f", { solid: false, moves: true });
    /** What has been found so far: nothing, the key, or the fuse out of the drawer. */
    const found = { picture: null as Picture | null };
    const under: readonly string[] = ["rug", "lamp", "armchair"];
    const hiding = new PickOne(ctx, HIDING.map(({ name, spot }) => ({ spot, label: `Look ${under.includes(name) ? "under" : name === "air vent" ? "in" : "behind"} the ${name}` })), HIDING.indexOf(hides), () => {
      found.picture = "key";
      if (hides.name === "air vent") vent.open("Mind the draft.");
      sound.pickup();
      ctx.say("A key. It was never lost, only shy.");
      trail.solve(0);
    }, "Nothing here. The building is a little hurt.");
    const openDrawer: Usable = {
      spot: DRAWER,
      get label() {
        return found.picture === "key" ? "Unlock the drawer" : "The drawer needs a key";
      },
      use() {
        if (found.picture !== "key") return sound.thud();
        found.picture = "fuse";
        drawer.position.z -= 0.25;
        sound.pickup();
        ctx.say("A fuse, under a stack of blank forms.");
        trail.solve(1);
      },
    };
    panel("fuse-box", { ...FUSE_BOX, z: 7.97 }, 0.6, 0.6, 0.3, "#59636a").set("FUSE", "#ffd27a");
    const counted = (): boolean => dials.every(({ kind, value }) => value === things[kind].length);

    /** Trying it with the wrong counts costs time, so guessing never pays. */
    const fuseBox: Usable = {
      spot: { ...FUSE_BOX, z: 7.86 },
      get label() {
        return found.picture === "fuse" ? "Put the fuse in" : "The fuse is missing";
      },
      use() {
        if (found.picture !== "fuse") return sound.thud();
        if (counted()) {
          found.picture = null;
          openDoor(0);
          return trail.solve(2);
        }
        ctx.mistake();
        sound.thud();
      },
    };

    // Room 2: three notes, and each only makes sense with the others.
    const [arrive, wait, talk] = [between(7, 10), between(2, 4), between(1, 3)];
    const hour = (n: number): number => ((n - 1) % 12) + 1;
    const early = riddleRng() < 0.5;
    const due = hour(arrive + wait + (early ? -talk : talk));
    let shown = hour(due + between(3, 8));
    const notes = [
      `Everyone arrives at ${arrive}:00.`,
      `The meeting starts ${wait} hours after everyone arrives.`,
      `This door opens ${talk} ${talk > 1 ? "hours" : "hour"} ${early ? "before" : "after"} the meeting starts.`,
    ];
    // Somebody in a frame knows the first one.
    const staff = shuffled(riddleRng, Object.keys(EMPLOYEES) as Picture[]).slice(0, FRAMES.length);
    const honest = Math.floor(riddleRng() * staff.length);
    const frames = hangPictures(scope, motions, staff.map((picture) => ({ picture })), FRAMES, "#d9a441", (i) => ({ name: `the ${nameOf(staff[i]!)}` }));
    new TextPanel(scope, "staff", { width: 2.4, height: 0.26, size: 0.62, background: "#d9a441", at: { x: BOUNDS.minX + 0.02, y: 2.3, z: 10.75 }, facing: -Math.PI / 2 }).set("EMPLOYEES OF THE MONTH", "#3a2a1c");
    const employee = new PickOne(ctx, frames, honest, () => {
      frames[honest]!.open(notes[0]!);
      sound.ding();
      trail.solve(3);
    }, "That employee has never seen you before.");
    // The second is in ink that only shows when it's warm.
    const { at, facing, spot } = COLD_PAGE;
    const page = panel("cold-page", at, 1.1, 0.8, 0.13, "#cfe0ea", facing);
    page.set(COLD_NOTE, "#3a2a1c");
    // And the third is behind something on the other wall.
    const kinds = shuffled(riddleRng, KEPT).slice(0, FIXTURES.length);
    const behind = Math.floor(riddleRng() * kinds.length);
    const across = kinds.map((kind, i) => hang(scope, motions, kind, FIXTURES[i]!));
    const wallRiddle = pick(riddleRng, brief(WALL_RIDDLES[kinds[behind]!]));
    const third = new PickOne(ctx, across, behind, () => {
      across[behind]!.open(notes[2]!);
      table.letGo();
      sound.ding();
      trail.solve(5);
    }, "Nothing. It would like to be left alone.");
    let warmed = false;
    const others = shuffled(riddleRng, ["bottle", "comb", "coin", "umbrella", "glasses"] as const).slice(0, TABLE_TOP.length - 1);
    const onTable = shuffled(riddleRng, ["candle", ...others] as Picture[]);
    const table = new Things(ctx, onTable.map((picture, i) => ({ picture, home: TABLE_TOP[i]! })));
    const warmNote: Usable = {
      spot,
      get label() {
        return table.held ? `Hold the ${nameOf(table.held.picture)} to the page` : "The page is cold";
      },
      use() {
        if (!table.held) return;
        if (table.carrying !== "candle") {
          table.letGo();
          sound.thud();
          return ctx.mistake();
        }
        table.spend();
        warmed = true;
        page.set(notes[1]!.replace(/(.{8,}?) /g, "$1\n"), "#3a2a1c");
        sound.flip();
        ctx.say("The page warmed up to you.");
        trail.solve(4);
      },
    };
    const time12 = panel("door-clock", { x: 2.3, y: 1.5, z: 15.97 }, 1.4, 0.65, 0.6, "#2c2c2c");
    time12.set(`${shown}:00`, "#ffd27a");
    const turnClock: Usable = {
      spot: { x: 2.3, y: 1.5, z: 15.86 },
      label: "Move the clock an hour",
      use() {
        shown = hour(shown + 1);
        time12.set(`${shown}:00`, "#ffd27a");
        sound.creak();
      },
    };

    const tryDoor: Usable = {
      spot: { x: 0.55, y: 1.1, z: DOORS[1] - 0.14 },
      label: "Try the door",
      use() {
        if (doors[1]!.open) return;
        if (shown === due) {
          openDoor(1);
          table.letGo();
          return trail.solve(6);
        }
        ctx.mistake();
        sound.thud();
      },
    };

    // Room 3: six things, and three shelves that each want one of them.
    const lock = new GlassCase(ctx);
    const pictures = shuffled(riddleRng, OBJECT_NAMES).slice(0, PEGS.length);
    const answers = shuffled(riddleRng, pictures).slice(0, SHELVES.length);
    const riddles = answers.map((answer) => pick(riddleRng, brief(OBJECTS[answer]!)));
    for (const at of PEGS) {
      fixed(scope, at, [-0.22, 0.22, 0.28, 0.4, 0, 0.03], "#a8713f");
      fixed(scope, at, [-0.025, 0.025, 0.31, 0.36, 0.03, 0.26], "#d9a441");
    }
    // A shelf says nothing until the one before it is happy.
    const labels = SHELVES.map(({ x, z, facing, wall: { x: wx, z: wz } }, i) => {
      shape(scope, "table", { minX: x - 0.35, maxX: x + 0.35, minY: 0, maxY: 0.75, minZ: z - 0.35, maxZ: z + 0.35 }, "#d9a441");
      return panel(`riddle-${i}`, { x: wx, y: 1.95, z: wz }, 2.1, 0.9, 0.15, "#f7efd8", facing);
    });
    const filled = [false, false, false];
    const ask = (): void => {
      const now = filled.indexOf(false);
      labels.forEach((label, i) => label.set(filled[i] ? nameOf(answers[i]!).toUpperCase() : i === now ? `THIS SHELF IS FOR ME\n${riddles[i]!}` : "PLEASE WAIT\nYOUR TURN", "#3a2a1c"));
    };
    ask();
    const things3 = new Things(
      ctx,
      pictures.map((picture, i) => ({ picture, home: beside(PEGS[i]!, 0, 0.02, 0.24) })),
      SHELVES.map(({ x, z }) => ({ x, y: 1, z })),
    );
    // Each shelf is judged on its own, the moment something is put there.
    const put = things3.slots.map((slot, i): Usable => ({
      spot: slot.spot,
      get label() { return slot.usable.label; },
      use() {
        const right = things3.carrying === answers[i];
        slot.usable.use();
        if (!right) {
          things3.clear((_, n) => filled[n]!);
          sound.thud();
          ctx.mistake();
          return ctx.say("The shelf gives it back. Politely.");
        }
        filled[i] = true;
        sound.ding();
        ask();
        trail.solve(7 + i);
      },
    }));
    const shelfUsables = (i: number): readonly Usable[] => [
      // Whatever is on a shelf already stays there.
      ...things3.all.filter((thing) => thing.at && !things3.slots.some((slot) => slot.thing === thing)).map(({ usable }) => usable),
      ...(things3.held && filled.indexOf(false) === i ? [put[i]!] : []),
    ];
    // One last question, about all three of them.
    const names = answers.map(nameOf);
    const question = pick(riddleRng, LAST_QUESTIONS.filter(({ of }) => {
      const values = names.map(of).sort((a, b) => (a < b ? -1 : 1));
      return values[0] !== values[1] && !(typeof values[0] === "number" && names.some((name) => name.includes(" ")));
    }));
    const lastAnswer = names.reduce((best, name, i) => (question.of(name) < question.of(names[best]!) ? i : best), 0);
    const last = new PickOne(ctx, SHELVES.map(({ x, z }, i) => ({ spot: { x, y: 1, z }, label: `Answer: the ${names[i]!}` })), lastAnswer, () => {
      lock.unlock();
      trail.solve(10);
    }, "Wrong. But nothing is wrong here.");
    const count = (kind: keyof typeof things): number => things[kind].length;
    const WHERE = ["on the left wall", "by the door you came through", "on the wall across from the first one"];
    const trail: Trail = new Trail([
      {
        where: "Something in this first room is talking about itself. Go look there.",
        clue: `Who has the key? \u201c${hides.riddle}\u201d`,
        get usables() { return hiding.usables; },
        get step() { return hiding.step; },
        hints: ["The riddle is something in this room, talking about itself.", `It isn't the ${HIDING.find(({ name }) => name !== hides.name)!.name}.`, `Try the ${hides.name}.`],
      },
      {
        where: "The left desk, by the copier. Unlock the drawer that sticks out.",
        clue: "It's a small key. Something on a desk has a small lock.",
        usables: [openDrawer], step: openDrawer,
        hints: ["A small key opens something small.", "Look at the desks, below the top.", "The lighter drawer that sticks out, on the desk by the copier."],
      },
      {
        where: "Far wall, right of the door. Turn each dial to how many there are in this room, then put in the fuse.",
        clue: "Count what the fuse box asks for. Then it wants its fuse.",
        usables: [...dials.map(({ usable }) => usable), fuseBox],
        get step() { return dials.find(({ kind, value }) => value !== count(kind))?.usable ?? fuseBox; },
        hints: ["The dials say what to count. All of it is in this room.", `There are ${count("clocks")} clocks.`, `Clocks ${count("clocks")}, mugs ${count("mugs")}, plants ${count("plants")}. Then the fuse.`],
      },
      {
        where: "Through the new door, on the left wall: four employees. Look behind the one who would say that.",
        clue: `Find this employee: \u201c${EMPLOYEES[staff[honest]!]!}\u201d`,
        get usables() { return employee.usables; },
        get step() { return employee.step; },
        hints: ["Four employees hang on the left wall. One of them would say that.", "Look behind that picture.", `Look behind the ${nameOf(staff[honest]!)}.`],
      },
      {
        where: "The blue page by the door you came through. Bring it something from the table that makes warmth.",
        clue: "One page here is cold. Warm it up with something from the table.", note: notes[0],
        get usables() { return warmed ? [] : [...table.usables, warmNote]; },
        get step() { return table.carrying === "candle" ? warmNote : table.find("candle").usable; },
        hints: ["The cold page is blue. It hangs next to the door you came through.", "Which of those things could you light?", "Hold the candle to the cold page."],
      },
      {
        where: "The right wall of this room. One of the three things there is talking about itself.",
        clue: `Look here next: ${wallRiddle}`, note: notes[1],
        get usables() { return third.usables; },
        get step() { return third.step; },
        hints: ["It's one of three things on the wall across from the employees.", "Read it again, and picture each one saying it.", `${across[behind]!.label}.`],
      },
      {
        where: "The far door. Your notes say when. Turn the clock to that hour, then try the door.",
        clue: "Work out when this door opens. Set the clock, then try it.", note: notes[2],
        usables: [turnClock, tryDoor],
        get step() { return shown === due ? tryDoor : turnClock; },
        hints: ["In order: everyone arrives, the meeting starts, the door opens.", `The meeting starts at ${hour(arrive + wait)}:00.`, `Set the clock to ${due}:00. Then try the door.`],
      },
      ...answers.map((answer, i): Link => ({
        where: `Last room. Take what the riddle describes off its peg, and bring it to the shelf ${WHERE[i]!}.`,
        clue: `A shelf wants: ${riddles[i]!}`,
        get usables() { return shelfUsables(i); },
        get step() { return things3.carrying === answer ? put[i]! : things3.find(answer).usable; },
        hints: ["It's one of the things on the pegs, talking about itself.", `The shelf is ${WHERE[i]!}.`, `Bring it the ${nameOf(answer)}.`],
      })),
      {
        where: "Go to the shelf holding your answer.",
        clue: `Last question. Which of your three ${question.ask}?`, placed: true,
        get usables() { return last.usables; },
        get step() { return last.step; },
        hints: ["Answer at the shelf with that thing on it.", `Your three: ${names.join(", ")}.`, `It's the ${names[lastAnswer]!}.`],
      },
      {
        where: "The glass case in this room is open.",
        clue: "All correct. Nothing was ever wrong here.",
        hints: ["The glass case is open.", "The card is on its stand, in this room.", "Take it back to the elevator. Nothing will stop you."],
      },
    ]);
    const cardSpots = STANDS.map(([x, z]) => {
      shape(scope, "stand", { minX: x - 0.35, maxX: x + 0.35, minY: 0, maxY: 0.95, minZ: z - 0.35, maxZ: z + 0.35 }, "#8fa39a");
      return { x, y: 1.25, z };
    });

    let next: number = CONFIG.office.firstNoise;
    let time = 0;
    /** What's going on right now, and for how long. */
    let act: { kind: "flicker" | "shadow"; left: number; pan: number } | null = null;
    const events = [
      () => sound.phone(),
      () => sound.knock(),
      () => sound.creak(),
      () => void (act = { kind: "flicker", left: CONFIG.office.flicker.seconds, pan: 0 }),
      () => void (act = { kind: "shadow", left: CONFIG.office.shadow.seconds, pan: rng() < 0.5 ? -1 : 1 }),
      () => {
        // A chair turns to face the player, but only while nobody is looking at it.
        const hidden = chairs.filter(({ box, mesh }) => {
          const far = Math.hypot(mesh.position.x - player.pos.x, mesh.position.z - player.pos.z) > CONFIG.office.chairDistance;
          return far && !canSee(player, box, ctx.aspect(), scope.world);
        });
        if (!hidden.length) return sound.creak();
        const { mesh } = pick(rng, hidden);
        mesh.rotation.y = Math.atan2(player.pos.x - mesh.position.x, player.pos.z - mesh.position.z);
        sound.creak();
      },
    ];

    return follow(trail, {
      bounds: BOUNDS,
      height: 3,
      cardSpots,
      chairs,
      doors,
      gates: doors.map((door) => door.box),
      things,
      dials,
      riddles,
      pictures,
      things3,
      table,
      staff,
      hides,
      lock,
      last: names,
      question,
      get time() {
        return time12.text;
      },
      get carrying() {
        return found.picture ?? table.carrying ?? things3.carrying;
      },
      cardPlaced: (spot: Vec3) => lock.place(spot),
      outOfReach: () => lock.outOfReach(),
      update(dt: number) {
        time += dt;
        motions.update(dt);
        for (const { open, mesh } of doors) if (open) mesh.position.y = Math.max(-DOOR.height / 2, mesh.position.y - CONFIG.office.doorSpeed * dt);
        if (time >= next) {
          const [least, most] = CONFIG.office.noiseGap;
          next = time + least! + rng() * (most! - least!);
          pick(rng, events)();
        }
        ctx.setLight(1);
        if (!act) return;
        act.left -= dt;
        // Two slow dips a second at most. Nothing on this floor ever does anything worse.
        if (act.kind === "flicker") ctx.setLight(1 - flicker.depth * (1 - Math.cos(act.left * Math.PI * 2 * flicker.perSecond)));
        else ctx.warn(Math.sin(Math.min(1, act.left / shadow.seconds) * Math.PI) * shadow.strength, act.pan);
        if (act.left <= 0) act = null;
      },
    });
  },
};

export default office;
