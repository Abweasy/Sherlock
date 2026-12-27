import test from 'node:test';
import assert from 'node:assert/strict';
import { World } from '../shared/world.js';
import { Room } from '../shared/room.js';
import { holeAround, tileX, tileY } from '../shared/actors.js';
import {
  UNIT, WU, UP, DOWN, LEFT, RIGHT, NONE, ALIVE, DEAD, OUT, CRAWLER, MOVE_COST, START_LIVES, TICK_RATE,
} from '../shared/constants.js';
import { mulberry32 } from '../shared/rng.js';
import {
  bugOn, kinds, press, roster, running,
} from './helpers.js';

test('bot rounds finish, and nobody leaves the corridors except in the air', () => {
  for (let seed = 1; seed <= 15; seed++) {
    const world = new World({ seed: seed * 1009, players: roster(8, true), coop: seed % 5 === 0 });
    while (!world.over) {
      world.step();
      assert.ok(world.tick < 30 * 900, `seed ${seed}: round never ended`);
      for (const e of [...world.players.filter((p) => p.st === ALIVE), ...world.bugs]) {
        assert.ok(Number.isInteger(e.x) && Number.isInteger(e.y));
        assert.ok(e.x >= 0 && e.x < WU, `x out of range: ${e.x}`);
        if (e.air > 0 || (e.k === CRAWLER && e.z < 0) || (e.k !== undefined && holeAround(world, e))) continue;
        assert.ok(e.x % UNIT === 0 || e.y % UNIT === 0, 'off the grid lines');
        assert.ok(world.maze.isOpen(tileX(e), tileY(e)), `in a wall at ${e.x},${e.y}`);
      }
    }
    if (!world.coop) assert.ok(world.players.filter((p) => p.st !== OUT).length <= 1);
  }
});

test('nobody moves during the countdown', () => {
  const world = new World({ seed: 4, players: roster(3, true) });
  const before = world.players.map((p) => [p.x, p.y]);
  while (world.tick < world.start) world.step();
  assert.deepEqual(world.players.map((p) => [p.x, p.y]), before);
});

test('turns pressed early or slightly late are both honoured', () => {
  const world = running(1);
  const { maze } = world;
  const p = world.players[0];
  // Find a junction with a straight run up to it and an upward branch.
  let spot;
  for (let y = 3; y < 60 && !spot; y += 3) {
    for (let x = 3; x < 16 && !spot; x += 3) {
      const run = [1, 2, 3].every((i) => maze.canGo(x - i, y, RIGHT));
      if (run && maze.canGo(x, y, UP) && maze.canGo(x, y, RIGHT)) spot = [x, y];
    }
  }
  const [x, y] = spot;
  const put = (px) => Object.assign(p, { x: px, y: y * UNIT, d: RIGHT, w: RIGHT, st: ALIVE });

  put((x - 2) * UNIT);
  world.input(1, world.tick + 1, UP);
  for (let i = 0; i < 16; i++) world.step();
  assert.equal(p.x, x * UNIT, 'early press turns at the junction');
  assert.ok(p.y > y * UNIT);

  put(x * UNIT + 200);
  world.input(1, world.tick + 1, UP);
  world.step();
  assert.equal(p.x, x * UNIT, 'late press still turns');
  assert.ok(p.y > y * UNIT);

  put(x * UNIT + 600);
  world.input(1, world.tick + 1, UP);
  world.step();
  assert.equal(p.y, y * UNIT, 'too late carries straight on');
});

test('tunnels wrap around the sides', () => {
  const world = running(1);
  const p = world.players[0];
  let y = 0;
  while (!world.maze.isTunnel(y)) y++;
  Object.assign(p, { x: 0, y: y * UNIT, d: LEFT, w: LEFT });
  world.step();
  assert.ok(p.x > WU - UNIT, `x is ${p.x}`);
  assert.equal(p.d, LEFT);
});

test('a bug costs a life, then you respawn with brief protection', () => {
  const world = running();
  const p = world.players[0];
  world.bugs.push(bugOn(p));
  world.step();
  assert.equal(p.st, DEAD);
  assert.equal(p.lives, START_LIVES - 1);
  world.bugs = [];
  while (p.st === DEAD) world.step();
  assert.equal(p.st, ALIVE);
  world.bugs.push(bugOn(p));
  world.step();
  assert.equal(p.st, ALIVE, 'protected right after respawning');
});

test('a powered player squashes bugs and hurts rivals', () => {
  const world = running();
  const [a, b] = world.players;
  a.pow = 100;
  world.bugs.push(bugOn(a));
  world.step();
  assert.equal(world.bugs.length, 0);
  assert.ok(a.score >= 200);
  Object.assign(b, { x: a.x, y: a.y });
  world.step();
  assert.equal(b.st, DEAD);
  assert.equal(a.st, ALIVE);
});

test('a pulse needs a full charge, clears bugs and freezes rivals', () => {
  const world = running();
  const [a, b] = world.players;
  Object.assign(b, { x: a.x, y: a.y });
  press(world, a, 'go');
  assert.ok(!kinds(world).includes('move'), 'no charge, no pulse');
  a.charge = MOVE_COST;
  world.bugs.push({ ...bugOn(a), y: a.y + 2 * UNIT });
  press(world, a, 'go');
  assert.equal(world.bugs.length, 0);
  assert.ok(b.frz > 0);
  assert.equal(a.frz, 0);
  assert.ok(a.charge < MOVE_COST);
});

test('the glitch takes a life even through protection, and the last one standing wins', () => {
  const world = running();
  const [a, b] = world.players;
  a.lives = 1;
  a.inv = 90;
  a.y = 0;
  b.y = 60 * UNIT;
  world.glitch = 5 * UNIT;
  world.step();
  assert.equal(a.st, OUT);
  assert.equal(world.over, true);
  assert.equal(world.standings()[0].id, b.id);
});

test('the glitch keeps up with a runaway leader', () => {
  const world = running();
  world.players[0].y = 300 * UNIT;
  const slow = world.glitchStep;
  world.step();
  assert.ok(world.glitchStep > slow + 1000);
});

test('hostile input is ignored', () => {
  const world = running(1);
  for (const [tick, dir] of [
    [NaN, 1], ['5', 1], [world.tick + 1, 7], [world.tick + 1, 1.5], [1e12, 1], [null, null],
    [world.tick + 1, '__proto__'],
  ]) world.input(1, tick, dir);
  world.input(99, world.tick + 1, UP);
  assert.equal(world.players[0].queue.length, 0);
  for (let i = 0; i < 1000; i++) world.input(1, world.tick + 1, DOWN);
  assert.ok(world.players[0].queue.length <= 90);
});

test('rooms: host controls, full rooms, host hand-over and leaving mid-round', () => {
  const inbox = [];
  const room = new Room({ code: 'TEST' });
  const host = room.join({ name: '  Host\u0000\n name that is long ' }, (t) => inbox.push(JSON.parse(t)));
  const guest = room.join({}, () => {});
  assert.equal(room.members.get(host).name, 'Host name th');
  assert.equal(room.members.get(guest).name, 'Guest');

  room.message(guest, { t: 'bots', n: 7 });
  assert.equal(room.bots, 3, 'only the host sets bots');
  room.message(host, { t: 'bots', n: 0 });
  for (const junk of [null, 5, {}, { t: 'bots', n: 'x' }, { t: 'i' }, { t: '__proto__' }]) room.message(host, junk);
  room.message(guest, { t: 'start' });
  assert.equal(room.phase, 'lobby');
  room.message(host, { t: 'start' });
  assert.equal(room.phase, 'play');
  assert.equal(room.world.players.length, 2);

  room.leave(host);
  assert.equal(room.host, guest);
  room.tick();
  assert.equal(room.phase, 'over');
  assert.equal(room.members.get(guest).wins, 1);

  for (let i = 0; i < 7; i++) assert.ok(room.join({ name: `x${i}` }, () => {}));
  assert.equal(room.join({ name: 'late' }, () => {}), 0);
});

test('everyone starts on a tile of their own, and two people start close together', () => {
  for (let seed = 1; seed <= 200; seed++) {
    for (const n of [1, 2, 3, 5, 8]) {
      const { players, maze } = new World({ seed, players: roster(n) });
      const spots = players.map((p) => [tileX(p), tileY(p)]);
      assert.equal(new Set(spots.map(String)).size, n);
      assert.ok(spots.every(([x, y]) => maze.isOpen(x, y)));
      if (n === 2) assert.ok(Math.abs(spots[0][0] - spots[1][0]) <= 9, `seed ${seed}: ${spots.join(' | ')}`);
    }
  }
});

test('bots never go by the name of somebody in the room', () => {
  for (let seed = 1; seed <= 20; seed++) {
    const room = new Room({ bots: 5, random: mulberry32(seed) });
    const ids = ['Ada', 'knuth', 'HOPPER'].map((name) => room.join({ name }, () => {}));
    room.message(ids[0], { t: 'start' });
    assert.equal(new Set(room.world.players.map((p) => p.name.toLowerCase())).size, 8);
  }
});

test('joining a public round takes over a bot; private rounds make you wait', () => {
  const room = new Room({ code: 'PUBL', isPublic: true });
  const inbox = [];
  const ann = room.join({ name: 'Ann' }, (t) => inbox.push(JSON.parse(t)));
  while (room.phase !== 'play') room.tick();
  for (let i = 0; i < 120; i++) room.tick();
  assert.equal(room.world.players.length, 5);

  const ben = room.join({ name: 'Ben' }, () => {});
  const seat = room.world.player(ben);
  assert.equal(room.world.players.length, 5, 'takes a seat instead of adding one');
  assert.deepEqual([seat.name, seat.bot, seat.lives > 1, seat.inv > 0], ['Ben', false, true, true]);
  assert.notEqual(room.members.get(ann).color, room.members.get(ben).color);
  room.tick();
  room.tick();
  assert.ok(inbox.some((m) => m.t === 's' && m.e.some((e) => e[0] === 'joined' && e[2] === 'Ben')));

  for (let i = 0; i < 3; i++) assert.ok(room.welcoming && room.join({ name: `p${i}` }, () => {}));
  assert.equal(room.welcoming, false, 'no bots left to replace');

  const hidden = new Room({ code: 'PRIV' });
  hidden.join({ name: 'Host' }, () => {});
  hidden.startRound();
  const late = hidden.join({ name: 'Late' }, () => {});
  assert.equal(hidden.world.player(late), undefined);
});

test('once every person is out, the bots play on until the people skip ahead', () => {
  for (const [skips, expected] of [[true, 2], [false, 25]]) {
    const seen = [];
    const room = new Room({ bots: 3, random: mulberry32(9) });
    const id = room.join({ name: 'Ann' }, (text) => seen.push(JSON.parse(text)));
    room.message(id, { t: 'start' });
    while (room.world.tick <= room.world.start) room.tick();
    // Make the bots safe, so that only the person decides when it ends.
    for (const p of room.world.players) p.lives = p.id === id ? 1 : 99;
    room.world.hurt(room.world.player(id), 'glitch', 0);
    assert.equal(room.world.player(id).st, OUT);
    if (skips) room.message(id, { t: 'skip' });
    const from = room.world.tick;
    while (room.phase === 'play' && room.world.tick < from + 40 * TICK_RATE) room.tick();
    assert.equal(room.phase, 'over');
    const waited = (room.world.tick - from) / TICK_RATE;
    assert.ok(Math.abs(waited - expected) < 0.2, `${waited} s`);
    assert.equal(seen.at(-1).phase ?? seen.at(-2).t, 'over');
  }
});
