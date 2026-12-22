import test from 'node:test';
import assert from 'node:assert/strict';
import { Maze } from '../shared/maze.js';
import { W, opposite, DX, DY } from '../shared/constants.js';
import { reachable } from './helpers.js';

const TOP = 300;

test('same seed gives the same maze regardless of how it is explored', () => {
  const a = new Maze(42);
  const b = new Maze(42);
  a.ensure(TOP);
  for (let y = 0; y <= TOP; y += 7) b.ensure(y);
  for (let y = 0; y <= TOP - 5; y++) assert.deepEqual(a.rows[y], b.rows[y]);
});

test('no dead ends, no sealed-off corridors, and passages are two-way', () => {
  for (let seed = 1; seed <= 60; seed++) {
    const maze = new Maze(seed);
    const open = [];
    for (let y = 0; y <= TOP; y++) {
      for (let x = 0; x < W; x++) if (maze.isOpen(x, y)) open.push([x, y]);
    }
    // A corridor may only join up again above TOP, so look a little higher.
    const seen = reachable(maze, ...open[0], TOP + 30);
    for (const [x, y] of open) {
      assert.ok(seen.has(y * W + x), `seed ${seed}: ${x},${y} unreachable`);
      let exits = 0;
      for (let d = 0; d < 4; d++) {
        if (!maze.canGo(x, y, d)) continue;
        exits++;
        const nx = (x + DX[d] + W) % W;
        assert.ok(maze.canGo(nx, y + DY[d], opposite(d)), `seed ${seed}: one-way at ${x},${y}`);
      }
      assert.ok(exits >= 2, `seed ${seed}: dead end at ${x},${y}`);
    }
  }
});

test('power nodes and tunnels keep turning up', () => {
  const maze = new Maze(7);
  let powers = 0;
  let tunnels = 0;
  for (let y = 0; y < TOP; y++) {
    if (maze.isTunnel(y)) tunnels++;
    for (let x = 0; x < W; x++) if (maze.hasPower(x, y)) powers++;
  }
  assert.ok(powers >= 10, `${powers} power nodes`);
  assert.ok(tunnels >= 5, `${tunnels} tunnels`);
});
