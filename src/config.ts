/** Every number that changes how the game plays lives here. Distances are meters, times are seconds. */
export const CONFIG = {
  player: {
    /** Share of speed lost on the way from full size down to nothing. */
    smallSlowdown: 0.5,
    walkSpeed: 3.5,
    sprintSpeed: 5.6,
    /** How quickly velocity reaches the target speed (higher is snappier). */
    response: 14,
    /** Kept below the height of any furniture, so nothing can be climbed. */
    jumpHeight: 0.8,
    gravity: 18,
    height: 1.75,
    eyeHeight: 1.6,
    halfWidth: 0.3,
    sprintSeconds: 4,
    sprintRefillSeconds: 5,
    sprintRefillDelay: 0.6,
    /** After running dry, sprint works again at this share of a full bar. */
    sprintRestartAt: 0.25,
  },
  camera: {
    /** Vertical field of view, in radians. */
    fov: 1.1,
    mouseSensitivity: 0.0022,
    maxPitch: 1.5,
    /** How long the view takes to roll over when gravity flips. */
    flipSeconds: 0.5,
    /** How quickly the view catches up with the eyes after a flip. */
    flipCatchUp: 9,
    /** Browsers sometimes report one huge mouse jump. Anything above this is trimmed. */
    maxMouseStep: 250,
    /** Mouse movement this soon after the mouse locks is the browser's doing, not the player's. */
    lockSettleSeconds: 0.25,
    /** Slow computers get that jump late. For this long, a step too big to be real is dropped instead of trimmed. */
    lateJumpSeconds: 2,
  },
  run: {
    /** Floors to clear in a full run. */
    floors: 12,
    /** Starting time on Floor 13. */
    finalSeconds: 430,
    /** Starting time by place in the run. */
    tiers: [
      { upTo: 4, seconds: 90 },
      { upTo: 8, seconds: 75 },
      { upTo: 12, seconds: 60 },
    ],
  },
  difficulty: {
    easy: {
      name: "Easy",
      effect: "No clock on the first two floors, 30 more seconds on the rest, and hints.",
      /** This many floors at the start of a run have no clock. */
      calmFloors: 2,
      extraSeconds: 30,
      hints: true,
      floorsBack: 0,
      hitCost: 5,
    },
    normal: {
      name: "Normal",
      effect: "No hints. Lose a floor, and you go back one.",
      calmFloors: 0,
      extraSeconds: 0,
      hints: false,
      floorsBack: 1,
      hitCost: 5,
    },
    /** Every floor was measured with this much less time, and a careful player can still clear them all. */
    hard: {
      name: "Hard",
      effect: "No hints, 10 fewer seconds, hits cost double. Lose a floor, and you go back one.",
      calmFloors: 0,
      extraSeconds: -10,
      hints: false,
      floorsBack: 1,
      hitCost: 10,
    },
  },
  floor: {
    /** The timer turns red and ticks from here down. */
    urgentAt: 10,
    mistakeCost: 5,
    /** Nothing can hit the player this long after the timer starts. */
    safeStart: 4,
    /** Protection after a hit. */
    hitProtection: 2,
    /** Sprint handed back on a hit, so nobody respawns unable to run. */
    hitStamina: 0.5,
  },
  elevator: {
    rideSeconds: 5,
    doorSeconds: 1,
    /** Whenever something in here is used, the ride lasts at least this much longer. */
    patience: 8,
    /** With the keycard, being this far in clears the floor. Clear of the doors by a few centimeters. */
    insideZ: -0.6,
  },
  keycard: {
    /** Measured from the eyes. */
    reach: 1.9,
    /** How far off center the card can be, in degrees. */
    aimDegrees: 25,
    /** After grabbing a fake, this long until the next grab. Long enough that guessing is slower than thinking. */
    fakeWait: 3,
    /** Seconds lost for the first wrong card on a floor, then the second, and so on. Trying them all has to be slower than solving. */
    fakeCosts: [10, 20, 30],
    /** Where all of the cards stand close together at the end. */
    strictCosts: [20, 30, 40],
    /** On Floor 13, where the clock is long and every card sits at the end of a puzzle. */
    finalCosts: [5],
    /** Half the size of a card lying among others, for telling which one is being looked at. */
    face: { halfWidth: 0.2, halfHeight: 0.135 },
  },
  /** Riddles, pictures and locks. */
  puzzle: {
    /** Wrong hiding places that cost nothing, before each one is a mistake. */
    freeLooks: 1,
    /** Extra seconds for a floor with a riddle to solve while things chase you. */
    think: 15,
    picture: { pixels: 256, border: 0.04, cube: 0.5, above: 0.75 },
    caseSize: 0.5,
    /** How big something you can carry is. */
    thing: 0.42,
  },
  /** Things on the walls, and lamps with something under the shade. */
  fixtures: {
    /** How high the middle of a thing on a wall is. Everyone can reach it. */
    height: 1.55,
    /** How long one takes to swing aside. */
    moveSeconds: 0.6,
    /** A picture in its frame, across. */
    picture: 0.72,
    /** Between two dials, two switches and two plates of the same lock. */
    dials: 0.5,
    switches: 0.42,
    /** Half the thickness of a lamp's foot, which people walk around. */
    lampFoot: 0.16,
    /** What was under a lampshade rises this far while it is being taken. */
    found: { size: 0.2, rise: 0.3, seconds: 1.4 },
    /** How directly someone has to face something to be looking at it. 1 is dead on. */
    facing: 0.8,
    /** The longest riddle that fits at the top of the screen with a few words before it. */
    riddleWords: 11,
  },
  /** Hints, for whoever is stuck: what the first, second and third cost, and after how long the offer lights up. */
  frontDesk: { costs: [5, 10, 15], stuckAfter: 40 },
  /** Holds the player back until the safe start is over, on floors a sprint would beat. */
  rope: { height: 1.1, dropSeconds: 0.3 },
  gravityFlip: {
    every: 10,
    /** Sound and pulsing border this long before each flip. */
    warning: 2,
    /** Closer to the elevator than this, down is always down. */
    normalBelowZ: 1.5,
    flippedAboveZ: 1.8,
  },
  chess: {
    /** Extra time for Chess Club, where watching is slow and there are three moves to make. */
    timeBonus: 75,
    /** Right moves in a row that open the case. */
    hops: 3,
    /** How far ahead of the eyes a symbol can be claimed, so any way of looking works. */
    claimAhead: 0.2,
    slideSeconds: 0.35,
    knightLift: 1.2,
    /** Chance that a move goes for the squares around the player. The rest just wander closer. */
    boldness: 0.35,
    /** A square must have glowed this long before stepping on it counts. A sprint crosses one in 0.446, and has to be careful, too. */
    fairWarning: 0.42,
    /** How far past a line you must be before it counts as a new square. */
    lineSlack: 0.35,
  },
  office: {
    /** Nothing hurts here, so there is no excuse. */
    mistakeCost: 15,
    /** An escape room needs time: 280 seconds or more, even at the end of a run on Hard. */
    timeBonus: 245,
    /** How many of each thing there can be to count. */
    count: { least: 2, most: 6 },
    /** How fast an unlocked door sinks into the floor. */
    doorSpeed: 2,
    firstNoise: 5,
    noiseGap: [2.5, 5.5],
    flicker: { seconds: 1.2, depth: 0.28, perSecond: 1.65 },
    shadow: { seconds: 1.6, strength: 0.8 },
    /** Chairs closer than this never turn. */
    chairDistance: 1.5,
  },
  /** Bulbs that switch their neighbors: how far apart they are, and half their size. */
  bulbs: { apart: 0.44, half: 0.17 },
  motionLights: {
    /** Extra time, for two sets of bulbs and two clues, behind doors that make you wait. */
    timeBonus: 95,
    /** How far the glowing floor in front of the guard's lamps reaches, and how long the lights stay on after leaving it. */
    booth: 2,
    boothLight: 0.3,
    /** The two sets of bulbs: across, down, and presses away from done. */
    bulbs: [[5, 1, 2], [3, 2, 2]],
    stackedBonus: 20,
    /** You count as moving if you are this far from where you were `window` seconds ago. */
    distance: 0.8,
    window: 1,
    fadeSeconds: 0.4,
    dark: 0.14,
    /** How long it must be dark before a door trusts that nobody is there. */
    doorWait: 0.7,
    /** An added copy hangs back a little longer here, where every door makes you wait. */
    copyDelay: 14,
    doorRange: 3,
    /** Share of the way a door opens each second. */
    doorSpeed: 5,
    speed: 2.2,
    halfWidth: 0.3,
    earshot: 9,
    doorRadius: 3,
  },
  stalkerReplanSeconds: 0.2,
  library: {
    sprintFills: 3,
    jump: 0.35,
    /** Past this the meter turns red and she shushes. */
    loud: 0.7,
    /** Going quiet at once is enough to lose her. Running on is not. */
    drains: 3,
    drainDelay: 0.5,
    speed: 3.8,
    halfWidth: 0.3,
    /** She never starts closer than this. */
    startsAway: 14,
    earshot: 10,
    doorRadius: 3,
  },
  wetFloor: {
    /** From the first touch until the tile drops. */
    wobble: 0.7,
    wobbleSize: 0.03,
    wobbleSpeed: 40,
    fallSpeed: 14,
    /** Chance that a tile nobody needs is already gone. */
    missing: 0.25,
    depth: 8,
    /** Extra time to work out what to sink and how to get home. */
    timeBonus: 75,
    /** How full the emptiest pipe is, how much more each next one has, and how far a locker drops as it opens. */
    gauge: { least: 0.08, step: 0.18 },
    lockerDrops: 1.6,
    /** Pictures to sink, pictures to leave alone, and how big they are. */
    targets: 4,
    others: 5,
    markSize: 0.85,
    /** Falling this far counts. */
    fallen: -2,
  },
  copycat: {
    /** Extra time for a picture and two pairs of buttons, and how wide each is from its middle. */
    timeBonus: 60,
    button: 0.7,
    /** Two that don't belong together count as a mistake after this long. Walking over them doesn't. */
    wrongAfter: 0.6,
    /** How big the paintings in the doorway are. */
    painting: 0.86,
    /** The picture above each button. */
    picture: { y: 2.3, size: 0.62 },
    delay: 5,
    /** It fades in this long before its first step, and can't hurt anyone until then. */
    appears: 1.5,
    /** It starts copying once you are this far from the doorway, and is harmless inside it. */
    doorRadius: 4,
    halfWidth: 0.28,
    earshot: 6,
  },
  /** Rules added on top of other floors. Runs never do this. Only the debug menu does, and Floor 13 borrows some of it. */
  stacked: {
    mannequins: 2,
    /** Added mannequins start at least this far from the doorway, the keycard spots and each other. */
    fromDoor: 7,
    fromCards: 3,
    apart: 3.5,
    /** When they turn up mid-floor, at least this far from the player. */
    fromPlayer: 7,
    /** Small floors can't fit those distances, so each try eases them this much. */
    easing: [1, 0.6, 0.3],
    /** Narrowest way they may enter: one of them, with room for a person on both sides. */
    passing: 1.9,
    /** And they stay this far from anywhere narrower. */
    keepClear: 1,
    /** When gravity flips, they land at least this far from the player. */
    landing: 1.5,
    /** Longer than on its own floor, since other rules can make you wait. */
    copyDelay: 12,
  },
  badLights: {
    /** Never fully dark. */
    dimmest: 0.4,
    dimmer: 0.6,
    /** Seconds of good light between bursts, shortest and longest. */
    steady: [2, 6],
    dim: [0.6, 2.2],
    /** One flicker and the light after it. Together at least a third of a second, which is safe for eyes. */
    flicker: 0.14,
    gap: 0.24,
    mostFlickers: 3,
    /** With reduced motion the light changes no faster than this per second. */
    calmChange: 0.6,
  },
  quality: {
    /** Below this many frames a second for this long, the picture gets one step softer. */
    goodFps: 45,
    watchSeconds: 4,
    /** Screen pixels per drawn pixel, across. */
    scales: [1, 1.25, 1.5, 2],
    /** A frame longer than this is a pause, not slow drawing. */
    hiccup: 0.25,
  },
  look: {
    patternPixels: 128,
    /** How many meters of floor or wall one copy of each pattern covers. */
    patternMeters: { carpet: 1.6, tiles: 2, planks: 2.4, wallpaper: 0.8, paneling: 0.8, ceiling: 1.2, brick: 0.9, tiled: 0.8, stripes: 1.2, greenhouse: 2, canvas: 1.4, panes: 1.4 },
    /** Soft shadows around whatever stands on the floor: how far they reach, how dark, and how high above the floor they lie. */
    shadow: { reach: 0.45, dark: 0.42, lift: 0.022 },
    lamps: { apart: 4.5, width: 1.2, depth: 0.6, headroom: 0.3, color: "#fff3d2" },
    poster: { width: 1.5, height: 0.9, eyeLine: 1.7, size: 0.16 },
  },
  audio: {
    /** Meters walked between footsteps, and how much longer a stride is at a sprint. */
    stride: 1.5,
    sprintStride: 1.35,
    footstep: 0.09,
    /** Being in the air for less than this is not a landing. */
    airtime: 0.12,
    landing: 0.16,
    /** Elevator music while riding, and while standing in the open elevator. */
    music: 0.22,
    musicWaiting: 0.09,
    /** The building's own quiet hum, out on a floor. */
    hum: 0.035,
    /** Each floor's own quiet loop. It fades out as a warning grows, and is gone once the warning is this loud. */
    air: 0.06,
    airGoneBy: 0.3,
    /** How long it takes to stop, so it never clicks. */
    airStop: 0.05,
    fadeSeconds: 0.4,
  },
  perks: {
    /** Floors cleared, across every run, to unlock each perk. */
    unlocks: [3, 8, 15, 25, 40, 60],
    /** Good Shoes: this many times normal speed. */
    shoes: 1.1,
    /** Coffee: sprint refills this many times faster. */
    coffee: 2,
    /** Door Stop: seconds given back at zero. */
    doorStop: 10,
    /** Good Eyes: seconds the keycard shows through walls, and how much bigger it looks. */
    eyesSeconds: 3,
    eyesSize: 2,
  },
  /** Floor 13. */
  finale: {
    /** How many pairs of rules a visit gets: one at the start, and one after each of the first keycards. */
    pairs: 3,
    /** A calm moment after each keycard, before the next pair of rules begins. */
    warning: 3,
    /** The copy follows closer here than on its own floor, except while doors make you stand still. */
    copyDelay: 5,
    mannequins: 9,
    shapes: 3,
    /** A short break from everything after each puzzle, in seconds. */
    breath: 5,
    /** Footprints: how far apart, and how far from the plant they stop. */
    prints: { stride: 0.55, stops: 0.55 },
  },
  /** The ending from the second win on. */
  nightShift: {
    /** How far in each pair of staff stands, and how far from the middle of the carpet. */
    rows: [2.8, 5, 7.2, 9.4],
    aside: 1.7,
    /** Once you are this far past one, it may step in this close to the middle. */
    passedBy: 2.5,
    closeIn: 0.45,
    /** From the front door to the other elevator, and how far inside it the run ends. */
    walk: 7,
    stepIn: 1.2,
  },
  /** The hidden floor: how many windows across, how big a lamp board is and how much of it is wall, how many dishes are there at the start, the frogs' pond and its plants, how wide the squares are, how many beds, and seconds for a wall to sink. */
  between: { mirror: 4, lamps: 6, share: 0.22, cell: 0.34, dishes: 7, frogs: 5, plants: 5, /** The example on the wall. */ pond: { frogs: 4, plants: 3 }, cells: { dishes: 0.52, frogs: 0.4 }, beds: 5, sink: 1.6 },
  /** Paper for the winner: how many clumps, how much paper in each and how loosely, how wide it falls, how fast (at least, and up to this much more) and how much it turns. */
  confetti: { clumps: 8, papers: 14, spread: { flat: 0.6, high: 0.4 }, wide: 2.6, falls: { least: 0.7, more: 0.6 }, turn: 2.5, glow: 0.5, seconds: 5 },
  /** The floors that are several rooms in a row: Dinner Theater, the Carnival and Staff Only. */
  suite: {
    /** Seconds back for every room that is done, except the last. */
    reward: 15,
    /** Extra time on each, on top of the clock for its place in the run. */
    timeBonus: { dinner: 460, carnival: 330, staff: 540 },
    /** How often a walk or a rope is stirred, for every square. */
    stir: 12,
    /** Letters to a wheel, clocks in a row, and notes about the time. */
    letters: 7, clocks: 4, timeNotes: 4,
    /** Flowers on the bench, and how many of them are in the diary. */
    flowers: { bench: 7, thirsty: 4, apart: 0.76 },
    /** Shirts across, and ropes: squares across and how many. */
    shirts: { size: 6, cell: 0.38 }, ropes: { size: 5, many: 4, cell: 0.44 },
    /** The route: tiles across and along, how many are missing, how wide, how much of that the tile fills on each side, and how much of each one counts. */
    route: { columns: 6, rows: 4, missing: 4, tile: 0.95, share: 0.46, counts: 0.72 },
    /** Signs to read each time, and how many times. */
    signs: [3, 4, 5],
    /** The cups: places for one, how far apart, and each round. A hidden one is told, not shown. */
    cups: {
      places: 4, apart: 1.15, wait: 1, show: 1.6, reveal: 1.4, swing: 0.42, lift: 0.5,
      rounds: [{ cups: 3, swaps: 5, seconds: 0.75 }, { cups: 4, swaps: 7, seconds: 0.55 }, { cups: 4, swaps: 5, seconds: 0.5, hidden: true }],
    },
    /** The strongman: how fast he walks and how much faster after each weight, how close is too close, how wide the weights are, how far off he can be felt, how long his steps are, how far he stays from the way in, how far apart the weights are from the middle, and how far from the back wall he waits. */
    strongman: { speed: 1.9, hurry: 0.15, reach: 0.75, plate: 1.1, wide: 0.35, near: 4, stride: 0.8, doorway: 1.1, across: 2.7, along: 2.1, back: 1.4 },
    /** The mime: how close is too close, how wide the marks are, how long to stand on them, how far off it can be felt, the farthest anyone walks at once, and how far from the back wall it waits. */
    mime: { reach: 0.75, mark: 1, stand: 0.6, wide: 0.3, near: 2.5, leap: 1, back: 1.2 },
    /** Where the marks lie, before and after the line, how far to the side they can be, and the stall: how far over, how far back, and half of how wide and deep. */
    act: { you: 1.9, mime: 0.9, side: 0.6, apart: 1.1, stall: { over: 1.6, behind: 2, wide: 0.6, deep: 0.6 } },
  },
  /** What the last guest gives to anyone who learns their name: how many puzzle steps it solves. */
  masterKey: { uses: 3 },
  /** Leaving a place without a clock takes the same key twice, this close together. */
  leaveSeconds: 4,
  /** A puzzle in the elevator, on every third ride: which rides, how many presses from done the lights start, the time it is worth, and how wide a pipe is. Lights and pipes take turns. */
  lift: { size: 3, scale: 0.55, rides: [1, 4, 7, 10], presses: [3, 4, 5, 6], seconds: 20, pipes: 0.26 },
  /** Things the last guest hid on the walls of later floors. */
  secrets: {
    /** How far in they may be if there is room, and how far apart the places tried are. */
    from: 1.4,
    to: 9,
    apart: 0.7,
    height: 1.3,
    /** Nothing else to press may be closer than this. */
    clear: 1.3,
    /** Where someone stands to reach one. */
    stand: 0.8,
    aimDegrees: 14,
    /** Looking this close to a safe is enough to read it. */
    readDegrees: 24,
    /** Seconds back for finding one. */
    ink: 8,
    panel: 12,
    safe: 15,
    cat: 5,
    half: 10,
    /** Where the cat sits: right on the floor. */
    catHeight: 0.33,
    /** This many open safes earn a Door Stop. */
    safesForGift: 5,
  },
  lobby: {
    /** The lessons: meters to walk, seconds to run, how long each one stays, at least and to be read, the most anyone walks in one go, and what counts as a jump. */
    lessons: { walk: 3, run: 0.8, least: 1.5, read: 11, step: 1, jump: 0.3 },
    /** How far the front door is from the elevator, and where a run starts. */
    exit: 12,
    start: 10.4,
    /** Low enough to hop over, for practice. Well under a jump. */
    planter: { z: 8.7, height: 0.45 },
    /** The most the bell ever has to be rung, and how long after the last ring someone answers. */
    mostRings: 10,
    bellWait: 1.8,
    /** Bulbs on the coffee machine. */
    bulbs: 6,
    /** The first of the four keys on the left wall, how far apart they are, and how high. */
    keys: { x: -6.9, z: 3, apart: 0.5, y: 1.45 },
    /** Standing this close to a puzzle opens the notebook at its note. */
    near: 2.8,
  },
  roof: {
    /** How far the edge is from the elevator, how far the balloon's basket is, and how far inside it the run ends. */
    edge: 12,
    balloon: 15.2,
    exit: 14.9,
    /** How many of the keepsakes the elevator had no use for the machine wants, and from which wrong try on it holds on to the right ones. */
    wants: 3,
    patience: 3,
    /** The bells teach their song: seconds for each one, and then a rest. */
    song: { note: 0.7, rest: 1.6 },
    /** How far from the middle of a tile still counts as standing on it. */
    tile: 0.27,
    /** Standing this close to a portrait and looking at it opens the notebook at the pages about the manager. */
    near: 2.6,
    /** How squarely, from 0 to 1. */
    facing: 0.88,
    /** This close to the next part of the escape room, the notebook stays on that. */
    busy: 1.5,
    /** Where the last guest waits, for whoever finished all their puzzles. */
    greeter: { x: 1.75, z: 1.4 },
    /** Pet the cat this often in a run, and it comes along. */
    catComes: 6,
    /** How long the last look lasts, and how fast the balloon rises. */
    lastLook: 2.6,
    rise: 1.7,
    /** Putting back a saved roof: the most presses it could take, and how long things get to finish moving. */
    mostRestoring: 2000,
    settle: 1.5,
    /** Each picture in a portrait, and how high up they hang. */
    portrait: { size: 0.52, y: 1.85 },
  },
  /** `longList` is how many notes it takes before the notebook opens to two pages. A line stays for `lineSeconds`, or longer if it takes longer to notice and read. */
  hud: { longList: 6, lineSeconds: 2.6, noticeSeconds: 1, wordSeconds: 0.3, droppedCard: "You dropped the keycard. It went back where it belongs." },
  hallway: {
    /** Extra time for three gates, and a key with the right number. */
    timeBonus: 45,
    /** Between these distances from the elevator, only one way of walking gets you anywhere. */
    stretches: [{ from: 6, to: 12 }, { from: 15, to: 21 }, { from: 24, to: 30 }],
    /** Meters walked on the spot before the building says something. */
    patience: 10,
    /** Between two rings of the telephone. */
    ringSeconds: 0.8,
    /** How far you must be facing away from where you're going. 0 is sideways, 1 is straight back. */
    backward: 0.8,
    /** Closer to 0 than this counts as sideways. */
    sideways: 0.5,
    /** Looking where you're going, more or less. */
    ahead: 0.6,
    /** Looking up or down less than this is level, and more than `steep` is really looking up or down. In radians. */
    level: 0.5,
    steep: 0.62,
    /** This close to either end you can always walk out. */
    edge: 0.5,
  },
  lostAndFound: {
    /** Extra time for eight steps and one card out of sixty. */
    timeBonus: 230,
    /** Seconds from one blink of the lamps to the next. */
    blink: 1.8,
    cards: 60,
  },
  budget: {
    /** Extra time for Budget Cuts, for a key, a tiny door and a desk, on ever smaller legs. */
    timeBonus: 85,
    smallest: 0.25,
    /** The memos under the desks. They can't be seen by anyone bigger than `hidden`, and are clear below `clear`. */
    print: { width: 1.3, height: 0.42, y: 0.5, size: 0.17, hidden: 0.75, clear: 0.6 },
    shrinkSeconds: 12,
    /** Smaller than this, the card is too high up. */
    cardSize: 0.5,
    /** A chair must have been coming for you this long before it can hit. */
    fairWarning: 0.6,
    cup: 0.5,
    cupReturns: 15,
    cupRange: 0.7,
    /** Highest your feet can be to drink one. */
    cupReach: 0.4,
    /** Bigger than this, coffee does nothing, so it isn't wasted. */
    full: 0.95,
    /** Chairs never roll closer to the doorway than this. */
    doorRadius: 3,
    growPerSecond: 1.5,
    /** Smaller than this, a chair can roll over you. */
    stepSize: 0.6,
    chairSpeed: 2.8,
    chairWanders: 1.6,
    chairSees: 5,
    earshot: 7,
    replanSeconds: 0.25,
  },
  /** Seconds hunters stay away after a clue is solved, and how close to the next wall puzzle they leave you alone, for how long. It runs out, so nowhere is safe forever. */
  breather: { seconds: 12, reach: 2.2, patience: 25 },
  /** Nobody Here. */
  nobody: {
    /** From one word on a board to the next. */
    wordSpacing: 0.92,
    /** Extra time for a poem, three riddles, one errand and being caught on purpose. */
    timeBonus: 43,
    /** Slower than walking, but it never stops, and it goes the long way around to come up from behind. */
    speed: 3,
    sneakCost: 10,
    /** It keeps this far from anyone facing it, until it is behind them. */
    circles: 4,
    /** While you see its footprints this close, it comes straight at you instead. */
    seen: { within: 12, speed: 3.4, /** Seconds it keeps coming after a wall or a turn hides it. */ lingers: 2 },
    /** What you have to be looking toward: as tall as this, so looking straight ahead counts up close, too. */
    feet: 1.6,
    halfWidth: 0.3,
    earshot: 0,
    doorRadius: 3,
    partition: 1.8,
    /** The rope across the way in. */
    rope: 1.5,
    prints: { width: 0.13, length: 0.3, stride: 0.42, apart: 0.24, count: 24, fades: 5 },
  },
  mannequins: {
    /** Faster than walking, slower than sprinting. */
    speed: 4.6,
    /** How long one must be out of sight before it moves. Checking often keeps them still. */
    wakeDelay: 1.1,
    halfWidth: 0.28,
    height: 1.85,
    /** Gap at which a moving one counts as touching. */
    touchGap: 0.1,
    /** While traveling, one hangs back this far from another that is ahead of it. */
    spacing: 1.3,
    /** The closest two can ever be. */
    minSpacing: 0.62,
    /** This close to the player they stop hanging back. */
    closeIn: 2.2,
    /** This close, with a clear line, they walk straight at you. */
    lastStep: 1.5,
    /** They never come this close to the doorway. */
    doorRadius: 3,
    /** How much longer a step through the player's view feels to them. 1 would walk straight in. */
    sneakCost: 8,
    /** How often they rethink the way around. */
    replanSeconds: 0.2,
    /** How far away a moving one can be heard. */
    earshot: 9,
    /** Meters one walks before it stands a different way. */
    poseEvery: 1.5,
    /** This close behind you, its arms are out. */
    reachWithin: 3,
    /** While somebody works on a puzzle: how fast they creep up, how long one backs away after being stared at, and how much room it leaves on the way. */
    polite: { creep: 0.9, backOff: 1.6, room: 1.2 },
  },
  /** The Department Store: where the small puzzles hang, how close counts as working on one, how big each is, and the extra time. */
  store: {
    timeBonus: 290,
    near: 2.2,
    high: 1.5,
    lights: { size: 3, scale: 0.75, presses: 4 },
    ropes: { size: 4, many: 3, cell: 0.28 },
    pipes: { size: 3, cell: 0.32 },
    shirts: { size: 4, cell: 0.28 },
  },
  /** Ranges for the settings menu. All are shown as percentages. */
  settings: {
    sensitivity: { min: 0.2, max: 3, step: 0.1, start: 1 },
    volume: { min: 0, max: 1, step: 0.05, start: 0.8 },
    riddleSize: { min: 0.8, max: 1.5, step: 0.1, start: 1 },
  },
  loop: {
    maxStep: 1 / 60,
    /** The most presses any one part of a puzzle could take. */
    mostSteps: 300,
    /** A longer gap than this is a hiccup, not play time. */
    maxFrame: 0.5,
    /** How often to draw while a menu is open and nothing moves. */
    idleSeconds: 0.1,
  },
};
