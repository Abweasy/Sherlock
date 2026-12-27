import {
  DX, DY, PITCH, UNIT, UP, W, HUNTER, NONE,
} from '../shared/constants.js';
import { World } from '../shared/world.js';

export const roster = (n, bot = false) =>
  Array.from({ length: n }, (_, i) => ({ id: i + 1, name: `P${i + 1}`, color: i, ch: bot ? i : 0, bot }));

/** A round that is already under way, without stray bugs or system events. */
export function running(n = 2, { seed = 9, coop = false } = {}) {
  const world = new World({ seed, players: roster(n), coop });
  world.nextBugRow = Infinity;
  world.nextEvent = Infinity;
  while (world.tick < world.start) world.step();
  world.drain();
  return world;
}

export const kinds = (world) => world.drain().events.map((e) => e[0]);

export const bugOn = (p, k = HUNTER) => ({
  id: 1, k, x: p.x, y: p.y, d: NONE, w: NONE, z: 0, t: 0, nap: 0, jig: 0,
});

/** Press a button and see it through. */
export function press(world, p, button) {
  world.press(p.id, world.tick + 1, button);
  world.step();
}

/** Press the special key, with this one in hand. */
export function useKey(world, p, item) {
  p.item = item;
  press(world, p, 'use');
}

/** A junction with at least `length` open tiles straight above it. */
export function shaft(maze, length = 3, from = 6) {
  for (let y = Math.ceil(from / PITCH) * PITCH; ; y += PITCH) {
    for (let x = PITCH; x < W - 1; x += PITCH) {
      let open = 0;
      while (open < length && maze.canGo(x, y + open, UP) && !maze.hasPad(x, y + open + 1)) open++;
      if (open === length && !maze.hasPad(x, y)) return [x, y];
    }
  }
}

export const put = (p, x, y) => Object.assign(p, { x: x * UNIT, y: y * UNIT, d: NONE, w: NONE });

/** All tiles reachable from (x, y) without leaving rows [0, top]. */
export function reachable(maze, x, y, top) {
  const seen = new Set([y * W + x]);
  const queue = [[x, y]];
  for (const [cx, cy] of queue) {
    for (let d = 0; d < 4; d++) {
      if (!maze.canGo(cx, cy, d)) continue;
      const nx = (cx + DX[d] + W) % W;
      const ny = cy + DY[d];
      if (ny > top || seen.has(ny * W + nx)) continue;
      seen.add(ny * W + nx);
      queue.push([nx, ny]);
    }
  }
  return seen;
}
