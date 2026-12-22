import { DX, DY, W } from '../shared/constants.js';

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
