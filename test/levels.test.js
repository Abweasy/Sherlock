import test from 'node:test';
import assert from 'node:assert/strict';
import { Maze, LEVEL_ROWS } from '../shared/maze.js';
import { LEVELS, STAGE, AIRLOCK, DROP_EVERY, DROP_TICKS } from '../shared/levels.js';
import { distance, dropAt } from '../shared/actors.js';
import {
  UNIT, W, UP, NONE, ALIVE, MIMIC, HUNTER, FUSE, FUSE_TICKS, BOOST_TICKS, START_LIVES,
} from '../shared/constants.js';
import {
  bugOn, kinds, put, running, shaft,
} from './helpers.js';

const TOP = LEVEL_ROWS * 21; // three times round

test('every level comes round, never the same twice in a row, and never the dark one first', () => {
  for (let seed = 1; seed <= 200; seed++) {
    const { programme } = new Maze(seed);
    const order = Array.from({ length: 21 }, (_, n) => programme.at(n));
    for (let i = 0; i < 21; i += 7) assert.equal(new Set(order.slice(i, i + 7)).size, LEVELS.length);
    for (let i = 1; i < 21; i++) assert.notEqual(order[i], order[i - 1]);
    assert.ok(!LEVELS[order[0]].dark);
  }
});

test('levels begin with a corridor right across, and look the way they should', () => {
  const found = {};
  for (let seed = 1; seed <= 12; seed++) {
    const maze = new Maze(seed);
    maze.ensure(TOP + 3);
    for (let y = 0; y < TOP; y++) {
      const rules = maze.rulesAt(y);
      for (let x = 0; x < W; x++) {
        if (y > 0 && y % LEVEL_ROWS === 0) assert.ok(maze.isOpen(x, y), `seed ${seed}: gate blocked at ${x},${y}`);
        // The top row of cells meets the next level, which may not be a mirror image.
        if (rules.mirror) assert.equal(maze.isOpen(x, y), maze.isOpen(W - 1 - x, y), `seed ${seed}: ${x},${y}`);
        for (const [has, rule] of [['hasBoost', 'strips'], ['hasCrate', 'crates'], ['hasHeart', 'hearts']]) {
          if (!maze[has](x, y)) continue;
          assert.ok(rules[rule], `${has} on ${rules.name}`);
          found[has] = (found[has] ?? 0) + 1;
        }
      }
    }
  }
  assert.ok(found.hasBoost > 100 && found.hasCrate > 100 && found.hasHeart > 20, JSON.stringify(found));
});

test('boost strips carry you along', () => {
  const world = running(1);
  const [p] = world.players;
  put(p, ...shaft(world.maze, 5, 12));
  world.maze.hasBoost = () => true;
  world.input(1, world.tick + 1, UP);
  world.step();
  assert.equal(p.tur, BOOST_TICKS);
});

test('a crate goes off a little after it is touched', () => {
  const world = running(2);
  world.glitch = -50 * UNIT;
  const [p, q] = world.players;
  const [x, y] = shaft(world.maze, 3, 12);
  world.maze.hasCrate = (cx, cy) => cx === x && cy === y;
  world.maze.hasDot = () => false;
  put(p, x, y);
  put(q, ...shaft(world.maze, 3, 30));
  world.step();
  assert.deepEqual(world.things.map((t) => t.k), [FUSE]);
  world.bugs = [{ ...bugOn(p), y: p.y + 2 * UNIT, nap: 1e6 }, { ...bugOn(p), id: 2, y: p.y + 6 * UNIT, nap: 1e6 }];
  for (let i = 0; i < FUSE_TICKS - 2; i++) world.step();
  assert.equal(world.bugs.length, 2);
  for (let i = 0; i < 2; i++) world.step();
  assert.deepEqual(world.bugs.map((b) => b.id), [2]);
  assert.ok(p.frz > 0, 'and whoever lingers sees stars');
  assert.equal(p.lives, START_LIVES);
  assert.ok(kinds(world).includes('bang'));
  assert.equal(world.things.length, 0);
});

test('a mimic plays dead until you come close, then gives chase and settles down again', () => {
  const world = running(1);
  world.glitch = -50 * UNIT;
  const [p] = world.players;
  const [x, y] = shaft(world.maze, 3, 12);
  world.addBug(MIMIC, x, y);
  const [bug] = world.bugs;
  put(p, ...shaft(world.maze, 3, y + 9));
  for (let i = 0; i < 60; i++) world.step();
  assert.deepEqual([bug.x, bug.y, bug.d], [x * UNIT, y * UNIT, NONE]);
  put(p, x, y + 3);
  world.step();
  assert.ok(bug.z > 0, 'shows its teeth first');
  p.inv = 0;
  for (let i = 0; i < 40; i++) world.step();
  assert.ok(bug.d !== NONE || p.st !== ALIVE);
  put(p, ...shaft(world.maze, 3, y + 18));
  Object.assign(p, { st: ALIVE, lives: 3, inv: 1e6 });
  for (let i = 0; i < 300; i++) world.step();
  assert.deepEqual([bug.d, bug.z, bug.x % UNIT, bug.y % UNIT], [NONE, 0, 0, 0]);
  assert.ok(LEVELS[AIRLOCK].bugs.includes(MIMIC));
});

test('on the main stage every drop has the bugs dancing, and good to eat', () => {
  const world = running(1);
  const { maze } = world;
  const level = maze.programme.order.concat(Array.from({ length: 7 }, (_, n) => maze.programme.at(n))).indexOf(STAGE);
  world.glitch = (level * LEVEL_ROWS - 20) * UNIT;
  const [p] = world.players;
  const [x, y] = shaft(maze, 3, level * LEVEL_ROWS + 6);
  assert.equal(maze.levelAt(y), STAGE);
  put(p, x, y);
  p.row = y;
  while (world.tick % DROP_EVERY !== DROP_EVERY - 1) world.step();
  world.bugs = [{ ...bugOn(p, HUNTER), y: p.y + 2 * UNIT }];
  const [bug] = world.bugs;
  p.inv = 0;
  for (let i = 0; i < DROP_TICKS - 1; i++) {
    world.step();
    assert.ok(dropAt(world, bug.y));
    assert.equal(distance(bug, p), 2 * UNIT, 'stands still');
  }
  put(p, x, y + 2);
  world.step();
  assert.equal(p.st, ALIVE);
  assert.equal(world.bugs.length, 0);
});
