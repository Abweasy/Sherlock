import {
  DX, DY, W, HUNTER, NONE,
} from '../shared/constants.js';
import { World } from '../shared/world.js';

export const roster = (n, bot = false) =>
  Array.from({ length: n }, (_, i) => ({ id: i + 1, name: `P${i + 1}`, color: i, bot }));

/** A round that is already under way, without stray bugs or system events. */
export function running(n = 2, seed = 9) {
  const world = new World({ seed, players: roster(n) });
  world.nextBugRow = Infinity;
  world.nextEvent = Infinity;
  while (world.tick < world.start) world.step();
  world.drain();
  return world;
}

export const kinds = (world) => world.drain().events.map((e) => e[0]);

export const bugOn = (p, k = HUNTER) => ({
  id: 1, k, x: p.x, y: p.y, d: NONE, w: NONE, z: 0, t: 0,
});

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
