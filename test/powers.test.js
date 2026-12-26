import test from 'node:test';
import assert from 'node:assert/strict';
import {
  UNIT, W, PITCH, UP, NONE, ALIVE, DEAD, OUT, START_LIVES, LEAP_TICKS, STREAK_KEY, HAUNT_TICKS,
  PLAYER_SPEED, OVERCLOCK, SWARM, KEY_DROP, GOLD_RUSH, EVENT_KINDS, WORM, CRAWLER, HOP_WAIT, HOP_TICKS,
} from '../shared/constants.js';
import {
  ITEMS, rollItem, DEL, ESC, SHIFT, TAB, UNDO, INS, BREAK, ALL,
} from '../shared/items.js';
import { distance, tileX, tileY, wormBody } from '../shared/actors.js';
import { multiplier } from '../shared/world.js';
import { giveAwards } from '../shared/awards.js';
import { Room } from '../shared/room.js';
import { mulberry32 } from '../shared/rng.js';
import { bugOn, kinds, running } from './helpers.js';

function press(world, p, item) {
  p.item = item;
  world.requestUse(p.id, world.tick + 1);
  world.step();
}

/** A junction with at least `length` open tiles straight above it. */
function shaft(maze, length = 3, from = 6) {
  for (let y = Math.ceil(from / PITCH) * PITCH; ; y += PITCH) {
    for (let x = PITCH; x < W - 1; x += PITCH) {
      let open = 0;
      while (open < length && maze.canGo(x, y + open, UP) && !maze.hasPad(x, y + open + 1)) open++;
      if (open === length && !maze.hasPad(x, y)) return [x, y];
    }
  }
}
const put = (p, x, y) => Object.assign(p, { x: x * UNIT, y: y * UNIT, d: NONE, w: NONE });

test('the delete ray hits everything in line, and nothing behind a wall', () => {
  const world = running(3);
  const [a, b, c] = world.players;
  const [x, y] = shaft(world.maze);
  put(a, x, y);
  put(b, x, y + 2);
  put(c, x, y + 30);
  a.f = UP;
  world.bugs.push({ ...bugOn(a), y: (y + 1) * UNIT }, { ...bugOn(a), id: 2, y: (y + 40) * UNIT });
  a.inv = 90;
  press(world, a, DEL);
  assert.equal(b.st, DEAD);
  assert.equal(c.st, ALIVE);
  assert.deepEqual(world.bugs.map((bug) => bug.id), [2]);
  assert.equal(a.item, 0);
});

test('Esc leaps over walls, untouchable on the way and heavy on landing', () => {
  const world = running();
  const [a, b] = world.players;
  const [x, y] = shaft(world.maze);
  put(a, x, y);
  const [tx, ty] = world.maze.leapTarget(x, y);
  press(world, a, ESC);
  assert.equal(a.air, LEAP_TICKS - 1);
  world.bugs.push(bugOn(a));
  world.step();
  assert.equal(a.st, ALIVE, 'nothing reaches you in the air');
  world.bugs = [];
  put(b, tx, ty);
  while (a.air > 0) {
    world.bugs = a.air === 1 ? [{ ...bugOn(b), id: 7 }] : [];
    if (a.air === 1) b.inv = 0;
    world.step();
  }
  assert.deepEqual([a.x, a.y], [tx * UNIT, ty * UNIT]);
  assert.equal(world.bugs.length, 0, 'bug squashed');
  assert.ok(b.frz > 0, 'rival flattened');
  assert.ok(ty >= y + 7);
});

test('launch pads throw whoever steps on them', () => {
  const world = running(1);
  const [p] = world.players;
  let pad;
  for (let y = 0; !pad; y++) for (let x = 0; x < W; x++) if (world.maze.hasPad(x, y)) pad = [x, y];
  put(p, ...pad);
  world.step();
  assert.ok(p.air > 0);
  while (p.air > 0) world.step();
  assert.ok(p.y >= (pad[1] + 7) * UNIT);
  assert.ok(world.maze.isOpen(tileX(p), tileY(p)));
});

test('turbo is faster, and overclocking speeds everyone up', () => {
  const run = (setup) => {
    const world = running(1);
    const [p] = world.players;
    const [x, y] = shaft(world.maze, 6);
    put(p, x, y);
    setup(world, p);
    world.input(1, world.tick + 1, UP);
    for (let i = 0; i < 5; i++) world.step();
    return p.y - y * UNIT;
  };
  assert.equal(run(() => {}), 5 * PLAYER_SPEED);
  const turbo = run((world, p) => press(world, p, SHIFT));
  const boosted = run((world) => (world.event = { kind: OVERCLOCK, from: 0, to: 1e6 }));
  assert.ok(turbo > 6 * PLAYER_SPEED && boosted > 5.5 * PLAYER_SPEED, `${turbo} ${boosted}`);
});

test('swap trades places with the leader, and waits if you are the leader', () => {
  const world = running(3);
  const [a, b, c] = world.players;
  put(a, ...shaft(world.maze));
  put(b, ...shaft(world.maze, 3, 15));
  put(c, ...shaft(world.maze, 3, 30));
  const [low, top] = [a.y, c.y];
  press(world, a, TAB);
  assert.deepEqual([a.y, c.y], [top, low]);
  press(world, a, TAB);
  assert.equal(a.item, TAB, 'nobody ahead, so it stays in hand');
  assert.ok(kinds(world).includes('nope'));
});

test('a shield takes one hit, whether from a bug or the glitch', () => {
  const world = running();
  const [p] = world.players;
  press(world, p, UNDO);
  world.bugs.push(bugOn(p));
  world.step();
  assert.deepEqual([p.lives, p.shd, world.bugs.length], [START_LIVES, 0, 0]);
  p.inv = 0;
  world.bugs.push(bugOn(p));
  world.step();
  assert.equal(p.lives, START_LIVES - 1);

  const [, q] = world.players;
  put(q, ...shaft(world.maze, 3, 12));
  q.shd = 100;
  world.glitch = q.y + UNIT;
  world.step();
  assert.equal(q.st, ALIVE);
  while (q.air > 0) world.step();
  assert.ok(q.y > world.glitch, 'thrown clear');
});

test('a trap spares its owner, freezes rivals and stops bugs', () => {
  const world = running();
  const [a, b] = world.players;
  put(a, ...shaft(world.maze));
  put(b, ...shaft(world.maze, 3, 30));
  press(world, a, BREAK);
  world.step();
  assert.equal(a.frz, 0);
  assert.equal(world.traps.length, 1);
  put(b, a.x / UNIT, a.y / UNIT);
  world.step();
  assert.ok(b.frz > 0);
  assert.equal(world.traps.length, 0);
  put(b, ...shaft(world.maze, 3, 30));
  press(world, a, BREAK);
  a.inv = 90;
  world.bugs.push(bugOn(a));
  world.step();
  assert.equal(world.bugs.length, 0);
});

test('select all takes the dots around you, and pop-ups reach every rival', () => {
  const world = running(3);
  const [a, b, c] = world.players;
  put(a, ...shaft(world.maze, 3, 12));
  world.drain();
  press(world, a, ALL);
  const { dots, events } = world.drain();
  const mine = dots.filter((id, i) => i % 2 === 1 && id === a.id).length;
  const grabbed = events.find((e) => e[0] === 'grab')[2];
  assert.ok(grabbed > 15 && mine >= grabbed && a.stats.dots >= grabbed, `${grabbed} grabbed, told of ${mine}`);
  press(world, a, INS);
  assert.deepEqual([a.daze, b.daze > 0, c.daze > 0], [0, true, true]);
});

test('streaks raise the points, hand out a key, and end after a pause', () => {
  const world = running(1);
  const [p] = world.players;
  assert.deepEqual([0, 14, 15, 60, 500].map(multiplier), [1, 1, 2, 5, 5]);
  p.item = 0;
  p.lastDot = world.tick;
  p.str = STREAK_KEY - 1;
  world.eat(p, 1e6);
  assert.ok(p.item > 0);
  const held = p.item;
  p.str = STREAK_KEY - 1;
  world.eat(p, 1e6 + 1);
  assert.equal(p.item, held, 'a full hand gets points instead');
  put(p, 0, 0);
  world.maze.ensure(0);
  world.eaten.add(0);
  world.glitch = -50 * UNIT;
  for (let i = 0; i < 30; i++) world.step();
  assert.equal(p.str, 0);
});

test('mystery keys favour whoever is behind', () => {
  const count = (rank) => {
    const random = mulberry32(5);
    const tally = ITEMS.map(() => 0);
    for (let i = 0; i < 4000; i++) tally[rollItem(random, rank)]++;
    return tally;
  };
  const first = count(0);
  const last = count(1);
  assert.equal(first[0] + last[0], 0, 'never an empty key');
  assert.equal(first[TAB], 0, 'nobody for the leader to swap with');
  assert.ok(last[ESC] > first[ESC] * 3 && first[UNDO] > last[UNDO]);
  assert.ok(last.slice(1).every((n) => n > 0));
});

test('system events are announced, happen, and pass', () => {
  const world = running(3);
  for (const kind of EVENT_KINDS) {
    world.bugs = [];
    for (const p of world.players) p.item = 0;
    world.event = null;
    world.nextEvent = world.tick + 1;
    world.random = () => 0;
    world.lastEvent = kind === OVERCLOCK ? 0 : OVERCLOCK;
    if (kind !== OVERCLOCK) world.random = () => (EVENT_KINDS.indexOf(kind) - 0.5) / (EVENT_KINDS.length - 1);
    world.step();
    assert.equal(world.event.kind, kind);
    assert.ok(world.event.from > world.tick + 30, 'there is a warning');
    world.random = mulberry32(kind);
    world.glitch = -50 * UNIT;
    while (world.tick < world.event.from) world.step();
    if (kind === SWARM) assert.ok(world.bugs.length >= 2, `${world.bugs.length} bugs`);
    if (kind === KEY_DROP) assert.ok(world.players.every((p) => p.item > 0));
    if (kind === GOLD_RUSH) {
      const [p] = world.players;
      const { score } = p;
      p.str = 0;
      world.eat(p, 2e6 + kind);
      assert.equal(p.score - score, 50);
    }
    while (world.event) world.step();
    assert.ok(world.nextEvent > world.tick);
  }
});

test('players who are out can drop bugs, within limits', () => {
  const world = running(3);
  const [ghost, near, far] = world.players;
  const [x, y] = shaft(world.maze, 3, 18);
  put(near, x, y);
  put(far, ...shaft(world.maze, 3, 30));
  world.haunt(1, x, y);
  assert.equal(world.bugs.length, 0, 'not while still running');
  ghost.lives = 1;
  world.hurt(ghost, 'bug', 0);
  assert.equal(ghost.st, OUT);
  world.haunt(1, x, y + 1);
  assert.equal(world.bugs.length, 0, 'not on top of somebody');
  const rows = world.maze.rows.length;
  for (const [hx, hy] of [[3, 1e9], [NaN, 20], ['3', 20], [1.5, 20], [-1, 20], [99, 20], [3, -5]]) world.haunt(1, hx, hy);
  assert.equal(world.bugs.length, 0);
  assert.equal(world.maze.rows.length, rows, 'a silly height does not build a silly maze');
  const spot = shaft(world.maze, 3, 6);
  world.haunt(1, ...spot);
  assert.equal(world.bugs.length, 1);
  world.haunt(1, ...spot);
  assert.equal(world.bugs.length, 1, 'one at a time');
  world.tick += HAUNT_TICKS;
  world.haunt(1, ...spot);
  assert.equal(world.bugs.length, 2);
});

test('a worm is dangerous along its whole body', () => {
  const world = running(1);
  const [p] = world.players;
  world.glitch = -90 * UNIT;
  put(p, 0, 0);
  p.y = 60 * UNIT;
  p.inv = 1e6;
  world.maze.ensure(200);
  const [x, y] = shaft(world.maze, 3, 48);
  world.addBug(WORM, x, y);
  const [worm] = world.bugs;
  for (let i = 0; i < 120; i++) world.step();
  const body = wormBody(worm);
  assert.equal(body.length, 5);
  for (const part of body) assert.ok(world.maze.isOpen(tileX(part), tileY(part)));
  assert.ok(distance(worm, body[0]) <= 720 && distance(body[3], body[4]) <= 720);
  Object.assign(p, { x: body[4].x, y: body[4].y, inv: 0, d: NONE, w: NONE });
  world.step();
  assert.equal(p.lives, START_LIVES - 1);
});

test('a crawler jumps walls, and only bites on the ground', () => {
  const world = running(1);
  const [p] = world.players;
  put(p, ...shaft(world.maze, 3, 12));
  world.addBug(CRAWLER, p.x / UNIT, p.y / UNIT + 6);
  p.inv = 1e6;
  const [bug] = world.bugs;
  const from = { x: bug.x, y: bug.y };
  world.step();
  assert.equal(bug.z, HOP_WAIT);
  for (let i = 0; i < HOP_WAIT + 2; i++) world.step();
  assert.ok(bug.z < -3);
  p.inv = 0;
  Object.assign(p, { x: bug.x, y: bug.y });
  p.d = NONE;
  world.step();
  assert.equal(p.st, ALIVE);
  p.inv = 1e6;
  for (let i = 0; i < HOP_TICKS; i++) world.step();
  assert.ok(distance(bug, from) >= PITCH * UNIT);
  assert.ok(world.maze.isOpen(tileX(bug), tileY(bug)));
});

test('awards go to the best at each thing, two at most', () => {
  const none = { dots: 0, bugs: 0, rivals: 0, keys: 0, leaps: 0, streak: 0, haunts: 0 };
  const star = { id: 1, stats: { ...none, dots: 200, bugs: 9, rivals: 3, keys: 5 } };
  const awards = giveAwards([star, { id: 2, stats: { ...none, leaps: 4 } }, { id: 3, stats: none }]);
  assert.equal(awards.filter((a) => a.id === 1).length, 2);
  assert.ok(awards.some((a) => a.id === 2 && a.value === 4));
  assert.ok(!awards.some((a) => a.id === 3));
});

test('emotes and hats are checked and passed on', () => {
  const room = new Room({ code: 'TEST' });
  const inbox = [];
  const id = room.join({ name: 'Ann', hat: 3 }, (t) => inbox.push(JSON.parse(t)));
  const said = () => inbox.filter((m) => m.t === 'say').length;
  for (const n of [-1, 4, 1.5, '1', null]) room.message(id, { t: 'say', n });
  assert.equal(said(), 0);
  for (let i = 0; i < 5; i++) room.message(id, { t: 'say', n: 1 });
  assert.equal(said(), 1, 'no spamming');
  for (let i = 0; i < 30; i++) room.tick();
  room.message(id, { t: 'say', n: 2 });
  assert.equal(said(), 2);
  assert.equal(inbox.findLast((m) => m.t === 'room').members[0].hat, 3);
  room.message(id, { t: 'hat', n: 999 });
  assert.equal(inbox.findLast((m) => m.t === 'room').members[0].hat, 0);
  assert.equal(room.members.get(room.join({ hat: 'crown' }, () => {})).hat, 0);
});
