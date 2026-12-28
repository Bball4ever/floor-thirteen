import { CreateCylinder } from "@babylonjs/core/Meshes/Builders/cylinderBuilder";
import { CONFIG } from "../config";
import type { Box, Vec3 } from "../core/physics";
import { pick } from "../core/rng";
import { TextPanel } from "../core/text-panel";
import { canSee } from "../core/view";
import { shuffled } from "../puzzles/card-choice";
import type { Picture } from "../puzzles/art";
import { GlassCase } from "../puzzles/case";
import { PictureSheet } from "../puzzles/pictures";
import { OBJECT_NAMES, OBJECTS } from "../puzzles/riddles";
import { nameOf, Things } from "../puzzles/things";
import { buildShell } from "./kit";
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
  { name: "bin", riddle: "Feed me what nobody wants. I'm never full for long.", spot: { x: -3, y: 0.8, z: 3 } },
  { name: "lamp", riddle: "I have a shade and I'm never in it.", spot: { x: 3, y: 1.1, z: 2.62 } },
  { name: "copier", riddle: "Show me anything. I'll say exactly the same.", spot: { x: -8, y: 1.15, z: 4 } },
  { name: "coat rack", riddle: "I have many arms, and I only wear your clothes.", spot: { x: 8, y: 1.2, z: 4 } },
] as const;
const DRAWER = { x: -4.85, y: 0.5, z: 3.98 };
const FUSE_BOX = { x: 4.3, y: 1.4, z: 7.9 };

/** On the table in the second room. Only one of them is any help. */
const TABLE_TOP = [-5.4, -3.5, -1.6].map((x) => ({ x, y: 1, z: 12.1 }));
const COLD_NOTE = "This page is cold.\nIt has nothing to say to you.";

/** Crates around the last room, with something on each. */
const CRATES = [[-8.4, 17.2], [-8.4, 22.6], [8.4, 18], [8.2, 23.4], [2.6, 23.2], [-4, 16.8]] as const;
/** One riddle over each of these shelves. */
const SHELVES = [
  { x: -8.6, z: 19.8, facing: -Math.PI / 2, wall: { x: -8.97, z: 19.8 } },
  { x: 5, z: 16.6, facing: Math.PI, wall: { x: 5, z: 16.23 } },
  { x: 8.6, z: 20.6, facing: Math.PI / 2, wall: { x: 8.97, z: 20.6 } },
] as const;
const LEVER = { x: -0.6, y: 1.3, z: 23.8 };

const SIGNS = [
  "NOTHING HAS HAPPENED HERE\nin 0 days",
  "Please do not look behind you.\nThere is no reason to.",
  "This floor is safe.\nThank you for asking.",
  "Reminder: the noise is normal.",
] as const;

const office: FloorDef = {
  id: "perfectly-normal-office",
  number: 4,
  name: "Perfectly Normal Office",
  riddle: "Nothing is wrong here.\nExcept, maybe, your answers.",
  accent: "#d9a441",
  allows: [],
  timeBonus: CONFIG.office.timeBonus,
  build(ctx) {
    const { scope, player, rng, riddleRng, sound } = ctx;
    const { flicker, shadow } = CONFIG.office;
    const between = (least: number, most: number): number => least + Math.floor(riddleRng() * (most - least + 1));
    const wall = "#cfc7ae";
    const paper = { paint: { pattern: "wallpaper", accent: "#d9a441", height: 3 } } as const;
    buildShell(scope, BOUNDS, 3, { floor: "#8f8a78", wall, ceiling: "#e6e0cf", accent: "#d9a441", ground: "carpet" });

    const doors = DOORS.map((z) => {
      const maxZ = z + DOOR.thick;
      scope.box("inner-wall", { minX: BOUNDS.minX, maxX: -DOOR.half, minY: 0, maxY: 3, minZ: z, maxZ }, wall, paper);
      scope.box("inner-wall", { minX: DOOR.half, maxX: BOUNDS.maxX, minY: 0, maxY: 3, minZ: z, maxZ }, wall, paper);
      scope.box("over-door", { minX: -DOOR.half, maxX: DOOR.half, minY: DOOR.height, maxY: 3, minZ: z, maxZ }, wall, paper);
      const box: Box = { minX: -DOOR.half, maxX: DOOR.half, minY: 0, maxY: DOOR.height, minZ: z, maxZ };
      const mesh = scope.box("door", box, "#7a5638", { moves: true });
      const handle = scope.box("handle", { minX: 0.45, maxX: 0.7, minY: -0.03, maxY: 0.03, minZ: -0.18, maxZ: -0.1 }, "#d9a441", { solid: false, glow: 0.4, moves: true });
      handle.parent = mesh;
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
      scope.box("desk", { minX: x - 1, maxX: x + 1, minY: 0, maxY: 0.75, minZ: z + 0.1, maxZ: z + 0.8 }, "#7a5638");
      scope.box("monitor", { minX: x - 0.6, maxX: x - 0.2, minY: 0.8, maxY: 1.1, minZ: z + 0.55, maxZ: z + 0.62 }, "#2c2c2c", { solid: false });
    }
    scope.box("table", { minX: TABLE.x - 2.4, maxX: TABLE.x + 2.4, minY: 0, maxY: 0.75, minZ: TABLE.z - 0.5, maxZ: TABLE.z + 0.7 }, "#7a5638");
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
    panel("key-riddle", { x: -8.97, y: 1.9, z: 4 }, 2, 0.8, 0.15, "#f7efd8", -Math.PI / 2).set(`THE KEY IS WITH ME\n${hides.riddle}`, "#3a2a1c");
    scope.box("rug", { minX: -0.8, maxX: 0.8, minY: 0, maxY: 0.02, minZ: 3.4, maxZ: 5 }, "#9a3f4a", { solid: false });
    scope.box("bin", { minX: -3.2, maxX: -2.8, minY: 0, maxY: 0.55, minZ: 2.8, maxZ: 3.2 }, "#6b7a80");
    scope.box("lamp", { minX: 2.96, maxX: 3.04, minY: 0, maxY: 1.4, minZ: 2.96, maxZ: 3.04 }, "#3a2a1c");
    scope.box("lampshade", { minX: 2.75, maxX: 3.25, minY: 1.35, maxY: 1.75, minZ: 2.75, maxZ: 3.25 }, "#f2d9a0", { solid: false, glow: 0.7 });
    scope.box("copier", { minX: -9, maxX: -8.1, minY: 0, maxY: 0.95, minZ: 3.4, maxZ: 4.6 }, "#d8d4c8");
    scope.box("copier-lid", { minX: -9, maxX: -8.2, minY: 0.95, maxY: 1.02, minZ: 3.5, maxZ: 4.5 }, "#4a5358", { solid: false });
    scope.box("coat-rack", { minX: 8.36, maxX: 8.44, minY: 0, maxY: 1.9, minZ: 3.96, maxZ: 4.04 }, "#7a5638");
    for (const y of [1.45, 1.8]) scope.box("arm", { minX: 8.1, maxX: 8.7, minY: y, maxY: y + 0.05, minZ: 3.97, maxZ: 4.03 }, "#7a5638", { solid: false });
    scope.box("coat", { minX: 8.05, maxX: 8.3, minY: 0.7, maxY: 1.5, minZ: 3.85, maxZ: 4.15 }, "#4f7a9a", { solid: false });
    const drawer = scope.box("drawer", { minX: DRAWER.x - 0.3, maxX: DRAWER.x + 0.3, minY: 0.35, maxY: 0.65, minZ: 4.04, maxZ: 4.1 }, "#a8713f", { solid: false, moves: true });
    /** What has been found so far: nothing, the key, or the fuse out of the drawer. */
    const found = { picture: null as Picture | null, looked: new Set<string>() };
    const hiding = HIDING.map(({ name, spot }): Usable & { name: string } => ({
      name, spot,
      label: `Look ${name === "rug" || name === "bin" || name === "lamp" ? "under" : "behind"} the ${name}`,
      use() {
        found.looked.add(name);
        if (name !== hides.name) {
          ctx.mistake();
          ctx.say("Nothing here. The building is a little hurt.");
          return;
        }
        found.picture = "key";
        sound.pickup();
        ctx.say("A key. It was never lost, only shy.");
      },
    }));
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
          return openDoor(0);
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
    const pinned = shuffled(riddleRng, notes);
    // One of them is in ink that only shows when it's warm.
    const cold = Math.floor(riddleRng() * pinned.length);
    const sheets = [
      { at: { x: -8.97, y: 1.6, z: 13.5 }, facing: -Math.PI / 2, spot: { x: -8.85, y: 1.6, z: 13.5 } },
      { at: { x: 8.97, y: 1.6, z: 10.5 }, facing: Math.PI / 2, spot: { x: 8.85, y: 1.6, z: 10.5 } },
      { at: { x: 5, y: 1.6, z: 8.23 }, facing: Math.PI, spot: { x: 5, y: 1.6, z: 8.35 } },
    ].map(({ at, facing, spot }, i) => {
      const note = panel(`note-${i}`, at, 1.7, 0.8, 0.17, i === cold ? "#cfe0ea" : "#ffe98a", facing);
      note.set(i === cold ? COLD_NOTE : pinned[i]!, "#3a2a1c");
      return { note, spot };
    });
    let warmed = false;
    const others = shuffled(riddleRng, ["bottle", "comb", "coin", "umbrella", "glasses"] as const).slice(0, TABLE_TOP.length - 1);
    const onTable = shuffled(riddleRng, ["candle", ...others] as Picture[]);
    const table = new Things(ctx, onTable.map((picture, i) => ({ picture, home: TABLE_TOP[i]! })));
    const warmNote: Usable = {
      spot: sheets[cold]!.spot,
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
        sheets[cold]!.note.set(pinned[cold]!, "#3a2a1c");
        sound.flip();
        ctx.say("The page warmed up to you.");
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
        if (shown === due) return openDoor(1);
        ctx.mistake();
        sound.thud();
      },
    };

    // Room 3: six things, and three shelves that each want one of them.
    const lock = new GlassCase(ctx);
    const pictures = shuffled(riddleRng, OBJECT_NAMES).slice(0, CRATES.length);
    const answers = shuffled(riddleRng, pictures).slice(0, SHELVES.length);
    const riddles = answers.map((answer) => pick(riddleRng, OBJECTS[answer]!));
    for (const [x, z] of CRATES) scope.box("crate", { minX: x - 0.3, maxX: x + 0.3, minY: 0, maxY: 0.75, minZ: z - 0.3, maxZ: z + 0.3 }, "#a8713f");
    SHELVES.forEach(({ x, z, facing, wall: { x: wx, z: wz } }, i) => {
      scope.box("shelf", { minX: x - 0.35, maxX: x + 0.35, minY: 0, maxY: 0.75, minZ: z - 0.35, maxZ: z + 0.35 }, "#d9a441");
      panel(`riddle-${i}`, { x: wx, y: 1.95, z: wz }, 2.1, 0.9, 0.15, "#f7efd8", facing).set(`THIS SHELF IS FOR ME\n${riddles[i]}`, "#3a2a1c");
    });
    const things3 = new Things(
      ctx,
      pictures.map((picture, i) => ({ picture, home: { x: CRATES[i]![0], y: 1, z: CRATES[i]![1] } })),
      SHELVES.map(({ x, z }) => ({ x, y: 1, z })),
    );
    scope.box("lever-plate", { minX: LEVER.x - 0.2, maxX: LEVER.x + 0.2, minY: 1, maxY: 1.6, minZ: 23.92, maxZ: 24 }, "#59636a", { solid: false });
    const handle3 = scope.box("lever", { minX: LEVER.x - 0.04, maxX: LEVER.x + 0.04, minY: 1.3, maxY: 1.65, minZ: 23.8, maxZ: 23.88 }, "#d4553f", { solid: false, glow: 0.4, moves: true });
    const lever: Usable = {
      spot: LEVER,
      get label() {
        return things3.full ? "Pull the lever" : "Every shelf needs something first";
      },
      use() {
        if (!things3.full) return sound.thud();
        if (things3.holds(answers)) {
          handle3.position.y -= 0.35;
          return lock.unlock();
        }
        // Judged only once all three are in, so the first wrong one gives nothing away.
        ctx.mistake();
        sound.thud();
        things3.clear();
      },
    };
    const cardSpots = STANDS.map(([x, z]) => {
      scope.box("stand", { minX: x - 0.35, maxX: x + 0.35, minY: 0, maxY: 0.95, minZ: z - 0.35, maxZ: z + 0.35 }, "#8fa39a");
      return { x, y: 1.25, z };
    });

    const first = Math.floor(rng() * SIGNS.length);
    [
      { at: { x: 6.5, y: 1.9, z: 7.97 }, facing: 0 },
      { at: { x: -5, y: 1.9, z: 15.97 }, facing: 0 },
      { at: { x: -6.8, y: 1.9, z: 23.97 }, facing: 0 },
    ].forEach((place, i) => {
      const sign = new TextPanel(scope, `sign-${i}`, { width: 2.2, height: 0.9, size: 0.15, background: "#f2ead2", ...place });
      sign.set(SIGNS[(first + i) % SIGNS.length]!, "#4a3b2a");
    });

    const room = (): number => doors.filter((door) => door.open).length;
    const inRoom: readonly (() => readonly Usable[])[] = [
      () => [
        ...(found.picture || found.looked.has(hides.name) ? [] : hiding.filter(({ name }) => !found.looked.has(name))),
        ...(found.picture === "fuse" ? [] : [openDrawer]),
        ...dials.map(({ usable }) => usable), fuseBox,
      ],
      () => [...(warmed ? [] : [...table.usables, warmNote]), turnClock, tryDoor],
      () => (lock.open ? [] : [...things3.usables, lever]),
    ];
    const steps: readonly (() => Usable | null)[] = [
      () => {
        if (!found.picture) return hiding.find(({ name }) => name === hides.name)!;
        if (found.picture === "key") return openDrawer;
        return dials.find(({ kind, value }) => value !== things[kind].length)?.usable ?? fuseBox;
      },
      () => {
        if (!warmed) return table.carrying === "candle" ? warmNote : table.find("candle").usable;
        return shown === due ? tryDoor : turnClock;
      },
      () => (lock.open ? null : (things3.stepToward(answers) ?? lever)),
    ];

    let next: number = CONFIG.office.firstNoise;
    let time = 0;
    /** What's going on right now, and for how long. */
    let act: { kind: "flicker" | "shadow"; left: number; pan: number } | null = null;
    const events = [
      () => sound.phone(),
      () => sound.knock(),
      () => sound.creak(),
      () => sound.warning(),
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

    const instance = {
      bounds: BOUNDS,
      height: 3,
      cardSpots,
      chairs,
      doors,
      gates: doors.map((door) => door.box),
      things,
      dials,
      notes: pinned,
      riddles,
      pictures,
      things3,
      table,
      sheets,
      hides,
      lock,
      get time() {
        return time12.text;
      },
      get clue() {
        const first = found.picture === "fuse" ? "The fuse box only cares how many." : found.picture ? "Small key. Small lock." : "Something in here is hiding a key.";
        const second = warmed ? "This door waits for the right time. Three notes know it." : "Three notes know the time. One is giving you the cold shoulder.";
        return [first, second, "Three shelves, three riddles, six things. Then the lever."][room()]!;
      },
      get carrying() {
        return [found.picture, table.carrying, things3.carrying][room()]!;
      },
      cardPlaced: (spot: Vec3) => lock.place(spot),
      outOfReach: () => lock.outOfReach(),
      get usables() {
        return inRoom[room()]!();
      },
      nextStep: () => steps[room()]!(),
      update(dt: number) {
        time += dt;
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
    };
    return instance;
  },
};

export default office;
