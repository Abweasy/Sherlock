import test from 'node:test';
import assert from 'node:assert/strict';
import {
  UNIT, W, LEFT, ALIVE, DEAD, OUT, BUBBLED, BUBBLE_TICKS, TEAM_LIVES, MOST_LIVES, MOVE_COST,
  POWER_TICKS, TETHER, TICK_RATE,
} from '../shared/constants.js';
import {
  rollItem, TAB, INS, HOME, BREAK,
} from '../shared/items.js';
import { distance } from '../shared/actors.js';
import { Room } from '../shared/room.js';
import { mulberry32 } from '../shared/rng.js';
import {
  bugOn, kinds, press, put, running, shaft, useKey,
} from './helpers.js';

/** Two on one team, a few rows apart, the glitch well out of the way. */
function pair() {
  const world = running(2, { coop: true });
  world.glitch = -60 * UNIT;
  const [a, b] = world.players;
  put(a, ...shaft(world.maze, 3, 12));
  put(b, ...shaft(world.maze, 3, 18));
  return { world, a, b };
}

test('one hit puts you in a bubble, and a teammate pops it', () => {
  const { world, a, b } = pair();
  world.bugs.push(bugOn(a));
  world.step();
  assert.equal(a.st, BUBBLED);
  assert.equal(world.lives, TEAM_LIVES, 'which costs nothing yet');
  world.bugs = [];

  put(b, a.x / UNIT, Math.round(a.y / UNIT));
  for (let i = 0; i < BUBBLE_TICKS - 2; i++) world.step();
  assert.equal(a.st, BUBBLED, 'not the very moment it forms');
  for (let i = 0; i < 3; i++) world.step();
  assert.equal(a.st, ALIVE);
  assert.ok(a.inv > 0, 'safe at first');
  assert.deepEqual([a.x % UNIT, a.y % UNIT], [0, 0], 'on a tile, so able to run');
  assert.equal(b.stats.revives, 1);
  assert.ok(kinds(world).includes('revive'));
});

test('with nobody left to pop them the team loses a life, and the last one ends it', () => {
  const { world, a, b } = pair();
  for (let left = TEAM_LIVES - 1; left >= 0; left--) {
    a.inv = b.inv = 0;
    world.hurt(a, 'bug', 0);
    world.step();
    assert.equal(world.over, false);
    world.hurt(b, 'bug', 0);
    world.step();
    assert.equal(world.lives, left);
    if (left === 0) break;
    assert.deepEqual([a.st, b.st], [DEAD, DEAD]);
    while (a.st === DEAD || b.st === DEAD) world.step();
    assert.deepEqual([a.st, b.st], [ALIVE, ALIVE]);
  }
  assert.equal(world.over, true);
});

test('bubbles float over walls: where you steer, or else to your partner', () => {
  const { world, a, b } = pair();
  world.hurt(a, 'bug', 0);
  const gap = distance(a, b);
  for (let i = 0; i < 40; i++) world.step();
  assert.ok(distance(a, b) < gap - 30 * 40, 'drifts closer');

  Object.assign(a, { x: 9 * UNIT, y: 14 * UNIT, bub: 1e6 });
  world.input(a.id, world.tick + 1, LEFT);
  for (let i = 0; i < 30; i++) world.step();
  assert.ok(a.x < 8 * UNIT && a.y === 14 * UNIT, `${a.x},${a.y}`);
  for (let i = 0; i < 300; i++) world.step();
  assert.equal(a.x, 0, 'but not out of the maze');

  world.glitch = a.y + 2 * UNIT;
  b.y = a.y + 12 * UNIT;
  for (let i = 0; i < 60; i++) world.step();
  assert.ok(a.y > world.glitch, 'and the glitch cannot swallow it');
  assert.equal(a.st, BUBBLED);
});

test('teammates cannot hurt each other, and share power chips', () => {
  const { world, a, b } = pair();
  put(b, a.x / UNIT, a.y / UNIT);
  a.pow = 100;
  a.charge = MOVE_COST;
  press(world, a, 'go');
  useKey(world, a, BREAK);
  for (let i = 0; i < 5; i++) world.step();
  assert.deepEqual([b.st, b.frz], [ALIVE, 0]);

  a.pow = b.pow = 0;
  let chip;
  for (let y = 0; !chip; y++) for (let x = 0; x < W; x++) if (world.maze.hasPower(x, y)) chip = [x, y];
  put(a, ...chip);
  put(b, ...shaft(world.maze, 3, chip[1]));
  world.step();
  assert.ok(a.pow > POWER_TICKS - 3 && b.pow > POWER_TICKS - 3);
});

test('whoever falls far behind floats after the other', () => {
  const { world, a, b } = pair();
  put(b, ...shaft(world.maze, 3, a.y / UNIT + TETHER));
  world.step();
  assert.equal(a.st, BUBBLED);
  assert.equal(world.lives, TEAM_LIVES);
  assert.ok(kinds(world).includes('behind'));
  const gap = distance(a, b);
  for (let i = 0; i < 120; i++) world.step();
  assert.ok(distance(a, b) < gap);
});

test('hearts add a life for the team, up to a limit', () => {
  const { world, a } = pair();
  const { maze } = world;
  const [x, y] = shaft(maze, 3, 12);
  maze.hasHeart = (hx, hy) => hx === x && hy === y;
  maze.hasDot = () => false;
  for (let i = 0; i < 4; i++) {
    put(a, x, y);
    world.eaten.clear();
    world.step();
  }
  assert.equal(world.lives, MOST_LIVES);
  assert.ok(a.score >= 500, 'and points beyond that');
});

test('Assemble fetches everybody; keys against rivals are never dealt to a team', () => {
  const { world, a, b } = pair();
  world.hurt(b, 'bug', 0);
  useKey(world, a, HOME);
  assert.deepEqual([b.st, b.x, b.y], [ALIVE, a.x, a.y]);
  assert.equal(a.item, 0);

  const random = mulberry32(3);
  const dealt = new Set(Array.from({ length: 3000 }, () => rollItem(random, 0.5, 'coop')));
  assert.equal(dealt.size, 14);
  assert.ok(dealt.has(HOME) && !dealt.has(TAB) && !dealt.has(INS));
});

test('leaving a team hands the rescue to whoever is left', () => {
  const { world, a, b } = pair();
  world.hurt(a, 'bug', 0);
  world.removePlayer(b.id);
  assert.deepEqual([a.st, b.st, world.lives, world.over], [DEAD, OUT, TEAM_LIVES - 1, false]);
  world.removePlayer(a.id);
  assert.equal(world.over, true);
});

test('a bot teammate comes to the rescue', () => {
  let rescued = 0;
  for (let seed = 1; seed <= 10; seed++) {
    const room = new Room({ coop: true, bots: 1, random: mulberry32(seed) });
    const id = room.join({ name: 'Ann' }, () => {});
    room.startRound();
    const { world } = room;
    while (world.tick <= world.start) room.tick();
    const p = world.player(id);
    world.nextBugRow = Infinity;
    world.hurt(p, 'bug', 0);
    for (let i = 0; i < 12 * TICK_RATE && p.st !== ALIVE; i++) room.tick();
    if (p.st === ALIVE && world.lives === TEAM_LIVES) rescued++;
  }
  assert.ok(rescued >= 9, `${rescued} of 10`);
});

test('the host picks the kind of game, and a new look waits for the next return', () => {
  const room = new Room({ code: 'TEST' });
  const seen = [];
  const host = room.join({ name: 'Ann', ch: 1 }, (t) => seen.push(JSON.parse(t)));
  const guest = room.join({ name: 'Ben' }, () => {});
  room.message(guest, { t: 'mode', coop: true });
  assert.equal(room.coop, false);
  for (const junk of [1, 'yes', null, undefined]) room.message(host, { t: 'mode', coop: junk });
  assert.equal(room.coop, false);
  room.message(host, { t: 'mode', coop: true });
  room.message(host, { t: 'bots', n: 0 });
  room.message(host, { t: 'start' });
  const { world } = room;
  assert.equal(world.coop, true);
  room.message(host, { t: 'mode', coop: false });
  assert.equal(room.coop, true, 'not in the middle of a round');
  while (world.tick <= world.start) room.tick();

  const [a, b] = world.players;
  assert.equal(a.ch, 1);
  room.message(host, { t: 'look', ch: 6, hat: 2 });
  room.tick();
  assert.equal(a.ch, 1);
  world.hurt(a, 'bug', 0);
  world.bring(a, b);
  assert.deepEqual([a.ch, a.hat], [6, 2]);

  world.lives = 1;
  a.inv = b.inv = 0;
  world.hurt(a, 'bug', 0);
  world.hurt(b, 'bug', 0);
  room.tick();
  assert.equal(room.phase, 'over');
  const over = seen.findLast((m) => m.t === 'over');
  assert.equal(over.coop, true);
  assert.equal([...room.members.values()].some((m) => m.wins), false, 'a team has no winner');
});
