import { CONFIG } from "../config";
import { onLeft, onRight, type WallAt } from "../floors/fixtures";
import { wallText } from "../floors/chambers";
import { garland } from "../floors/decor";
import { plant } from "../floors/furniture";
import { shape } from "../floors/shapes";
import { pick } from "../core/rng";
import { FROG_RULES, frogBoard, PIPE_RULES, pipeBoard } from "../puzzles/boards";
import { shuffled } from "../puzzles/card-choice";
import { Order } from "../puzzles/locks";
import { HIDDEN } from "../puzzles/truths";
import { boardRoom, chamber, HALF, HEIGHT, possibleRoom } from "./parts";

const PAINT: Readonly<Record<string, string>> = { pink: "#ef9ab8", gold: "#e0b23c", green: "#4f9a52", orange: "#e8833a", white: "#fdfaf2", brown: "#7a4a2c", black: "#2a2624", plum: "#7d3f78" };
const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"];

export default possibleRoom({
  id: "greenhouse", number: 3, name: "Greenhouse", accent: "#6fae6a",
  riddle: "Please don't feed the plants.\nThey know where you live.",
  look: { floor: "#9a7f5e", wall: "#bcd0b0", ceiling: "#e6f0e4", trim: "#6f9a6a", wood: "#7a5638", ground: "tiles" },
  many: 3, deep: 7, finish: "Everything is blooming. One of them grew a card.", locked: "Locked. The flowers are thirsty.",
  rooms(ctx, middle, end) {
    const { scope, riddleRng } = ctx;
    const { pipes, pond } = CONFIG.possible;
    const water = boardRoom(ctx, middle(0), (rng) => pipeBoard(rng, pipes), (rng) => pipeBoard(rng, 3), PIPE_RULES, {
      title: "The pipes", clue: "Water goes anywhere it's allowed. Allow it everywhere.", after: "The pipes gurgle. The wall takes that personally.",
    }, 0.42);
    const frogs = boardRoom(ctx, middle(1), (rng) => frogBoard(rng, pond.size, pond.plants), (rng) => frogBoard(rng, 4, 3), FROG_RULES, {
      title: "The frogs", clue: "Every plant wants a frog. No frog wants company.", after: "Every frog is home. The wall hops away.",
    }, 0.33);
    // Five flowers, and a diary that never says out loud which one it means.
    const colors = shuffled(riddleRng, Object.keys(HIDDEN)).slice(0, DAYS.length);
    const diary = colors.map((color, i) => `${DAYS[i]}: ${pick(riddleRng, HIDDEN[color]!)}`);
    const hung = shuffled(riddleRng, DAYS.map((_, i) => i)).slice(0, 2);
    const walls: WallAt[] = [onRight(HALF, middle(0) + 2.9, 1.6), onLeft(-HALF, middle(1) + 2.4, 1.6)];
    walls.forEach((at, i) => wallText(ctx, at, `From a diary\n${diary[hung[i]!]}`, i ? 1.3 : 1, 0.8, 0.15));
    const bench = shuffled(riddleRng, colors);
    const places = bench.map((_, i) => onLeft(-HALF, middle(2) + (i - 2) * 1.05, 1.15));
    shape(scope, "table", { minX: -HALF, maxX: -4.45, minY: 0, maxY: 0.8, minZ: middle(2) - 2.6, maxZ: middle(2) + 2.6 }, "#7a5638");
    bench.forEach((color, i) => {
      const { z } = places[i]!;
      scope.round({ x: -4.72, z, minY: 0.8, maxY: 1, low: 0.12, high: 0.17 }, "#b8693f");
      scope.round({ x: -4.72, z, minY: 1, maxY: 1.2, low: 0.02, high: 0.02 }, "#4f8a4a");
      scope.round({ x: -4.72, z, minY: 1.2, maxY: 1.42, low: 0.07, high: 0.2 }, PAINT[color]!, 0.25);
    });
    // They have been here longer than the building.
    for (const [x, z] of [[3.9, end - 1], [2.6, end - 0.7], [-3.9, end - 0.6], [4.4, middle(2) + 0.4], [4.4, middle(2) - 1.6], [-3.4, 0.7], [-4.4, 0.8]] as const) plant(scope, { x, z });
    garland(scope, [-HALF, middle(2) - 1], [HALF, middle(2) - 1], HEIGHT - 0.1, ["#6fae6a", "#4f9a52", "#8fc27a"], 30);
    garland(scope, [-HALF, 1.2], [HALF, 1.2], HEIGHT - 0.1, ["#6fae6a", "#4f9a52", "#8fc27a"], 30);
    let watered = false;
    const order = new Order(ctx, colors.map((color) => bench.indexOf(color)), {
      places, label: (i) => `Water the ${bench[i]} one`, lamp: [0.75, 0], wrong: "They all droop. Start again, on a Monday.",
      onSolved: () => (watered = true),
    });
    const flowers = chamber({
      get usables() { return order.usables; },
      get step() { return order.step; },
      get done() { return watered; },
    }, {
      title: "The diary", clue: "One flower a day. The diary grows their colors between the words.", heading: "A gardener's diary, with pages missing:",
      lines: [...diary.filter((_, i) => !hung.includes(i)), "The other days are pinned up where the gardener was working."], after: "One flower opens, and yawns.",
    });
    return [water, frogs, flowers];
  },
});
