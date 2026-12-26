import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../shared/room.js';
import { Predictor } from '../public/js/predictor.js';
import { TICK_RATE, UNIT, ALIVE, NONE } from '../shared/constants.js';
import { distance } from '../shared/actors.js';
import { mulberry32 } from '../shared/rng.js';

const MS = 1000 / TICK_RATE;

/** Play a round through a fake network with the given one-way delay (ticks). */
function play({ delay, jitter = 0, seed, ticks = 900 }) {
  const random = mulberry32(seed);
  const room = new Room({ bots: 3, random });
  let now = 0;
  const wire = [];
  let lastUp = 0;
  let lastDown = 0;
  const later = (fn, up) => {
    // TCP keeps order, so a delayed message holds up those behind it.
    let at = now + delay + Math.floor(random() * (jitter + 1));
    if (up) at = lastUp = Math.max(at, lastUp);
    else at = lastDown = Math.max(at, lastDown);
    wire.push({ at, fn });
  };
  let me;
  let predictor;
  const receive = (msg) => {
    if (msg.t === 'round') {
      predictor = new Predictor(msg, me, (m) => later(() => room.message(me, m), true));
    } else if (msg.t === 's') predictor.receive(msg);
  };
  me = room.join({ name: 'Tester' }, (text) => later(() => receive(JSON.parse(text)), false));
  room.startRound();

  const truth = new Map(); // tick -> where the server had us
  const guess = new Map(); // tick -> where we drew ourselves at that tick
  for (now = 1; now <= ticks && room.phase === 'play'; now++) {
    for (let i = 0; i < wire.length;) {
      if (wire[i].at <= now) wire.splice(i, 1)[0].fn();
      else i++;
    }
    room.tick();
    const mine = room.world.player(me);
    truth.set(room.world.tick, { x: mine.x, y: mine.y, st: mine.st });
    if (!predictor) continue;
    // Press arrows like a person would: every so often, whatever is open.
    if (now % 11 === 0) predictor.steer(Math.floor(random() * 4));
    predictor.update(MS + 1e-6);
    const self = predictor.self;
    if (self) guess.set(predictor.tick, { x: self.x, y: self.y, st: self.st });
  }
  return { truth, guess, room, predictor };
}

function errors({ truth, guess }) {
  const out = [];
  for (const [tick, g] of guess) {
    const t = truth.get(tick);
    if (tick > 120 && t && t.st === ALIVE && g.st === ALIVE) out.push(distance(g, t));
  }
  return out;
}

test('prediction matches the server exactly on a steady connection', () => {
  for (const delay of [0, 1, 3]) {
    const e = errors(play({ delay, seed: 11 + delay }));
    assert.ok(e.length > 100, `only ${e.length} samples`);
    const exact = e.filter((d) => d === 0).length / e.length;
    // The rest is unavoidable: being hit, frozen or powered up by surprise.
    assert.ok(exact > 0.95, `delay ${delay}: ${(exact * 100).toFixed(1)}% exact`);
  }
});

test('prediction stays close on a jittery connection', () => {
  const e = errors(play({ delay: 3, jitter: 3, seed: 5 }));
  assert.ok(e.length > 100, `only ${e.length} samples`);
  const close = e.filter((d) => d < UNIT).length / e.length;
  assert.ok(close > 0.9, `${(close * 100).toFixed(1)}% within a tile`);
});

test('a player who sends nothing stays put', () => {
  const room = new Room({ bots: 2, random: mulberry32(3) });
  const id = room.join({ name: 'Idle' }, () => {});
  room.startRound();
  const p = room.world.player(id);
  const { x, y } = p;
  for (let i = 0; i < 120; i++) room.tick();
  assert.equal(p.w, NONE);
  assert.deepEqual([p.x, p.y], [x, y]);
});
