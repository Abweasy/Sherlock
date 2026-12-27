import test from 'node:test';
import assert from 'node:assert/strict';
import {
  UNIT, W, UP, NONE, ALIVE, BUBBLED, MOVE_COST, LEAP_TICKS, CLOAK_TICKS, TRAIL_TICKS, DECOY_TICKS, PLAYER_SPEED,
  HUNTER, WORM,
} from '../shared/constants.js';
import {
  CHARACTERS, CAPTAIN, NINJA, ASTRONAUT, ROBOT, KAIJU, CAPYBARA, POPSTAR,
} from '../shared/characters.js';
import {
  PAUSE, CAPS, CTRL, ALT, END, LINK, MOUSE,
} from '../shared/items.js';
import { distance, wormBody } from '../shared/actors.js';
import {
  bugOn, kinds, press, put, running, shaft, useKey,
} from './helpers.js';

/** A round with this character ready to make their move, clear of the glitch. */
function ready(ch, options) {
  const world = running(2, options);
  world.glitch = -90 * UNIT;
  const [p, q] = world.players;
  Object.assign(p, { ch, charge: MOVE_COST });
  put(p, ...shaft(world.maze, 3, 12));
  put(q, ...shaft(world.maze, 3, 40));
  return { world, p, q };
}

/** A bug some tiles away from a player, going nowhere for now. */
const near = (p, dx, dy, id = 1) => ({ ...bugOn(p), id, x: p.x + dx * UNIT, y: p.y + dy * UNIT });

test('every character has a move that uses up the charge', () => {
  CHARACTERS.forEach((who, ch) => {
    const { world, p } = ready(ch);
    press(world, p, 'go');
    assert.ok(p.charge <= 1, who.name);
    assert.equal(p.stats.moves, 1);
    const [, id, made] = world.drain().events.find((e) => e[0] === 'move');
    assert.deepEqual([id, made], [p.id, ch]);
    press(world, p, 'go');
    assert.equal(p.stats.moves, 1, 'only when charged');
  });
});

test('Slam leaps like the Leap key, but lands far harder', () => {
  const { world, p } = ready(CAPTAIN);
  const [tx, ty] = world.maze.leapTarget(p.x / UNIT, p.y / UNIT);
  press(world, p, 'go');
  assert.equal(p.air, LEAP_TICKS - 1);
  while (p.air > 1) world.step();
  world.bugs = [near({ x: tx * UNIT, y: ty * UNIT }, 0, 3), near({ x: tx * UNIT, y: ty * UNIT }, 0, 6, 2)];
  world.step();
  assert.deepEqual(world.bugs.map((b) => b.id), [2]);
});

test('Vanish hides you from everything', () => {
  const { world, p } = ready(NINJA);
  press(world, p, 'go');
  assert.equal(p.clk, CLOAK_TICKS - 1);
  world.bugs = [bugOn(p)];
  world.step();
  assert.equal(p.st, ALIVE);
  assert.equal(world.exposed(p), false);
  p.clk = 0;
  world.bugs = [bugOn(p)];
  world.step();
  assert.notEqual(p.st, ALIVE);
});

test('a black hole swallows whatever comes near, walls or not', () => {
  const { world, p } = ready(ASTRONAUT);
  press(world, p, 'go');
  const spot = { x: p.x, y: p.y };
  world.addBug(WORM, p.x / UNIT, p.y / UNIT + 3);
  world.bugs.push(near(p, 1, 2, 50), near(p, 0, 9, 51));
  world.bugs[2].nap = 1e6; // out of reach, and staying there
  put(p, ...shaft(world.maze, 3, 24));
  for (let i = 0; i < 30; i++) world.step();
  assert.deepEqual(world.bugs.map((b) => b.id), [51]);
  // One caught just before it closes goes too, rather than being left in a wall.
  while (world.things[0].t > 3) world.step();
  world.bugs.push({ ...bugOn(spot), id: 52, x: spot.x + UNIT, y: spot.y + 2 * UNIT });
  for (let i = 0; i < 4; i++) world.step();
  assert.equal(world.things.length, 0);
  assert.deepEqual(world.bugs.map((b) => b.id), [51]);
});

test('lasers fire down the corridors, and fire breath goes through walls', () => {
  const lasers = ready(ROBOT);
  lasers.world.bugs = [near(lasers.p, 0, 2), near(lasers.p, 1.5, 2, 2)];
  press(lasers.world, lasers.p, 'go');
  assert.deepEqual(lasers.world.bugs.map((b) => b.id), [2], 'only what is in line');
  const [, , , , , , lengths] = lasers.world.drain().events.find((e) => e[0] === 'move');
  assert.ok(lengths.length === 4 && lengths[UP] >= 3, `${lengths}`);

  const breath = ready(KAIJU);
  breath.p.f = UP;
  breath.world.bugs = [near(breath.p, 1, 7), near(breath.p, 0, -2, 2), near(breath.p, 4, 4, 3)];
  press(breath.world, breath.p, 'go');
  assert.deepEqual(breath.world.bugs.map((b) => b.id), [2, 3]);
});

test('good vibes put bugs to sleep, and pop a teammate’s bubble', () => {
  const { world, p, q } = ready(CAPYBARA, { coop: true });
  world.bugs = [near(p, 0, 1), near(p, 0, 20, 2)];
  put(q, p.x / UNIT, p.y / UNIT + 3);
  world.hurt(q, 'bug', 0);
  assert.equal(q.st, BUBBLED);
  press(world, p, 'go');
  assert.equal(q.st, ALIVE);
  assert.deepEqual(world.bugs.map((b) => b.nap > 0), [true, false]);
  put(p, world.bugs[0].x / UNIT, world.bugs[0].y / UNIT);
  world.step();
  assert.equal(p.st, ALIVE, 'sleeping bugs do no harm');
  while (world.bugs.find((b) => b.id === 1).nap > 0) {
    Object.assign(p, { x: 0, y: 0 });
    world.step();
  }
  put(p, world.bugs[0].x / UNIT, world.bugs[0].y / UNIT);
  p.inv = 0;
  world.step();
  assert.equal(p.st, BUBBLED, 'until they wake up');
});

test('a dance off makes bugs edible', () => {
  const { world, p, q } = ready(POPSTAR);
  world.bugs = [near(p, 0, 2)];
  put(q, p.x / UNIT, p.y / UNIT + 1);
  press(world, p, 'go');
  assert.ok(q.frz > 0, 'rivals lose their step');
  const [bug] = world.bugs;
  const { x, y } = bug;
  world.step();
  assert.deepEqual([bug.x, bug.y], [x, y]);
  put(p, x / UNIT, y / UNIT);
  world.step();
  assert.equal(p.st, ALIVE);
  assert.equal(world.bugs.length, 0);
});

test('bullet time slows the bugs and the glitch, not you', () => {
  const run = (item) => {
    const world = running(1);
    const [p] = world.players;
    const [x, y] = shaft(world.maze, 5, 12);
    put(p, x, y);
    world.addBug(HUNTER, ...shaft(world.maze, 5, 24));
    const [bug] = world.bugs;
    if (item) useKey(world, p, item);
    const from = { bug: { x: bug.x, y: bug.y }, glitch: world.glitch, y: p.y };
    world.input(1, world.tick + 1, UP);
    let travelled = 0;
    for (let i = 0; i < 20; i++) {
      const last = { x: bug.x, y: bug.y };
      world.step();
      travelled += distance(last, bug);
    }
    return { bug: travelled, glitch: world.glitch - from.glitch, me: p.y - from.y };
  };
  const usual = run(0);
  const slow = run(PAUSE);
  assert.ok(slow.bug < usual.bug * 0.4 && slow.glitch < usual.glitch * 0.4, JSON.stringify({ usual, slow }));
  assert.equal(usual.me, 20 * PLAYER_SPEED);
  assert.equal(slow.me, usual.me);
});

test('a giant flattens what it walks into', () => {
  const { world, p, q } = ready(0);
  put(q, p.x / UNIT, p.y / UNIT + 1);
  world.bugs = [near(p, 0, 1)];
  useKey(world, p, CAPS);
  world.step();
  assert.equal(world.bugs.length, 0);
  assert.ok(q.frz > 0);
  assert.equal(p.st, ALIVE);
});

test('a light trail fries bugs and stops rivals, but not whoever left it', () => {
  const { world, p, q } = ready(0);
  const { x, y } = p;
  useKey(world, p, CTRL);
  assert.equal(p.trl, TRAIL_TICKS - 1);
  world.input(p.id, world.tick + 1, UP);
  for (let i = 0; i < 20; i++) world.step();
  assert.ok(p.y > y + 2 * UNIT);
  assert.equal(p.frz, 0);
  world.bugs = [{ ...bugOn(p), x, y: y + UNIT }];
  put(q, x / UNIT, y / UNIT);
  world.step();
  assert.equal(world.bugs.length, 0);
  assert.ok(q.frz > 0);
  p.trl = 0;
  for (let i = 0; i < 200; i++) world.step();
  assert.equal(world.embers.size, 0, 'and it cools down');
});

test('a decoy draws the bugs, then takes them with it', () => {
  const { world, p } = ready(0);
  const [x, y] = [p.x / UNIT, p.y / UNIT];
  world.addBug(HUNTER, ...shaft(world.maze, 3, y + 6));
  useKey(world, p, ALT);
  put(p, ...shaft(world.maze, 3, 40));
  const [bug] = world.bugs;
  for (let i = 0; i < DECOY_TICKS - 2; i++) world.step();
  assert.ok(distance(bug, { x: x * UNIT, y: y * UNIT }) < 5 * UNIT, 'comes to look');
  Object.assign(bug, { x: x * UNIT, y: y * UNIT, d: NONE });
  for (let i = 0; i < 3; i++) world.step();
  assert.equal(world.bugs.length, 0);
  assert.ok(kinds(world).includes('bang'));
});

test('Snap takes half the bugs, and lightning up to six in a row', () => {
  const { world, p } = ready(0);
  world.bugs = Array.from({ length: 9 }, (_, i) => near(p, 0, 5 + i, i));
  useKey(world, p, END);
  assert.equal(world.bugs.length, 4);
  world.bugs = Array.from({ length: 9 }, (_, i) => near(p, 0, 4 + i * 3, i));
  useKey(world, p, LINK);
  assert.equal(world.bugs.length, 3);
  world.bugs = [near(p, 0, 9)];
  useKey(world, p, LINK);
  assert.equal(p.item, LINK, 'nothing in reach, so it stays in hand');
});

test('cursors clear a ring around you', () => {
  const { world, p } = ready(0);
  useKey(world, p, MOUSE);
  world.bugs = [near(p, 0, 1.4), near(p, 0, 4, 2)];
  for (const b of world.bugs) b.nap = 1e6;
  world.step();
  assert.deepEqual(world.bugs.map((b) => b.id), [2]);
});

test('a worm can be got by its tail', () => {
  const { world, p } = ready(POPSTAR);
  const [x, y] = shaft(world.maze, 5, 30);
  world.addBug(WORM, x, y);
  const [worm] = world.bugs;
  // Stretched out along a corridor, its head five tiles above the end of its body.
  Object.assign(worm, { y: (y + 5) * UNIT, t: [4, 3, 2, 1, 0].map((i) => (y + i) * W + x) });
  const tail = wormBody(worm).at(-1);
  Object.assign(p, { x: tail.x, y: tail.y - 6 * UNIT, inv: 100 });
  assert.ok(distance(p, worm) > 9 * UNIT);
  press(world, p, 'go');
  assert.ok(worm.jig > 0);
});
