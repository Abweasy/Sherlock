// Client-side prediction for the whole maze, not just the local player.
//
// Each snapshot is a little old by the time it arrives. We rewind to it and
// re-run the shared simulation up to "now", using what the local player has
// pressed since. Everyone, bugs included, is therefore drawn where they really
// are at the moment of the player's input, so a near miss on screen is a near
// miss on the server too.
import {
  TICK_RATE, UNIT, W, NONE, ALIVE,
} from '../../shared/constants.js';
import { Maze } from '../../shared/maze.js';
import { stepActors, tileX, tileY } from '../../shared/actors.js';
import { selfPower } from '../../shared/powers.js';
import { unpackBug, unpackPlayer } from '../../shared/protocol.js';
import { Trail } from './trail.js';

const TICK_MS = 1000 / TICK_RATE;
const TARGET_LEAD = 2; // ticks our input should reach the server early
const MAX_AHEAD = 24; // ticks; never extrapolate further than this
const HISTORY = 128;
const SMOOTH_MS = 90;
const EAT_CONFIRM_TICKS = 45;

export class Predictor {
  constructor(round, me, send) {
    this.maze = new Maze(round.seed);
    this.start = round.start;
    this.eaten = new Set(round.eaten);
    this.info = new Map(round.players.map((p) => [p.id, p]));
    this.me = this.info.has(me) ? me : 0;
    this.send = send;
    this.tick = 0;
    this.players = [];
    this.bugs = [];
    this.traps = [];
    this.event = null;
    this.glitch = -9 * UNIT;
    this.snap = null;
    this.want = NONE;
    this.wants = new Int8Array(HISTORY).fill(NONE); // heading asked for at each tick
    this.pressed = false;
    this.presses = new Uint8Array(HISTORY); // special key pressed at each tick
    this.sent = null;
    this.owed = 0;
    this.nextSync = 0;
    this.trail = new Trail();
    this.guesses = new Map(); // dots we think we ate -> tick to give up on
    this.onEat = () => {};
    this.frozen = false;
  }

  get self() {
    return this.players.find((p) => p.id === this.me);
  }

  steer(dir) {
    this.want = dir;
  }

  /** Press the special key. */
  use() {
    this.pressed = true;
  }

  /** Start of a new round's clock, or a snapshot to reconcile with. */
  receive(s) {
    const first = !this.snap;
    this.snap = s;
    for (let i = 0; i < s.dots.length; i += 2) {
      this.eaten.add(s.dots[i]);
      this.guesses.delete(s.dots[i]);
    }
    if (first) this.tick = s.k + TARGET_LEAD + 1;
    this.#syncClock(s);
    this.#rebuild();
  }

  /** Nudge our clock so inputs land just before the server needs them. */
  #syncClock(s) {
    const lead = this.me ? s.l[this.me] : undefined;
    let shift = 0;
    if (lead !== undefined && this.sent && this.tick >= this.nextSync) {
      const error = TARGET_LEAD - lead;
      if (error > 0 || error < -2) shift = error;
    }
    const ahead = this.tick + shift - s.k;
    if (ahead < 1) shift += TARGET_LEAD - ahead;
    else if (ahead > (this.me ? MAX_AHEAD : 6)) shift += TARGET_LEAD - ahead;
    if (!shift) return;
    for (let t = this.tick + 1; t <= this.tick + shift; t++) {
      this.wants[t % HISTORY] = this.want;
      this.presses[t % HISTORY] = 0;
    }
    this.tick += shift;
    // Wait for the effect to come back before correcting again.
    this.nextSync = this.tick + TICK_RATE;
  }

  /** How much of the latest tick is still to come, from 1 to 0. */
  get back() {
    return 1 - Math.min(1, this.owed / TICK_MS);
  }

  #rebuild() {
    const drawn = this.trail.freeze(this, this.back);
    const s = this.snap;
    this.players = s.p.map(unpackPlayer);
    this.bugs = s.b.map(unpackBug);
    this.traps = s.tr.map(([id, x, y, by]) => ({ id, x, y, by }));
    this.event = s.ev ? { kind: s.ev[0], from: s.ev[1], to: s.ev[2] } : null;
    const target = this.tick;
    this.trail.remember(this);
    for (this.tick = s.k; this.tick < target;) this.#advance();
    this.glitch = s.g + s.gv * (target - s.k);
    this.trail.absorb(this, this.back, drawn);
  }

  /** One simulation step using the recorded input for that tick. */
  #advance() {
    this.tick++;
    const me = this.self;
    this.trail.remember(this);
    if (me) {
      me.w = this.wants[this.tick % HISTORY];
      if (this.presses[this.tick % HISTORY] && this.tick > this.start) selfPower(this.maze, me);
    }
    stepActors(this);
    this.trail.turn(this);
  }

  /** Run local time forward. Call once per animation frame. */
  update(ms) {
    if (!this.snap || this.frozen) return;
    this.owed = Math.min(this.owed + ms, 500);
    for (; this.owed >= TICK_MS; this.owed -= TICK_MS) {
      // Stop guessing if the server has gone quiet.
      if (this.tick - this.snap.k >= MAX_AHEAD + 6) continue;
      const next = this.tick + 1;
      this.wants[next % HISTORY] = this.want;
      this.presses[next % HISTORY] = this.pressed ? 1 : 0;
      if (this.pressed && this.me) this.send({ t: 'use', k: next });
      this.pressed = false;
      this.#advance();
      this.glitch += this.snap.gv;
      this.#sendInput();
      this.#guessDot();
    }
    this.trail.fade(Math.exp(-ms / SMOOTH_MS));
  }

  #sendInput() {
    if (!this.me) return;
    if (this.want === this.sent && this.tick % 3 !== 0) return;
    this.sent = this.want;
    this.send({ t: 'i', k: this.tick, d: this.want });
  }

  /** Hide the dot under us at once instead of a round trip later. */
  #guessDot() {
    for (const [i, giveUp] of this.guesses) if (this.tick > giveUp) this.guesses.delete(i);
    const me = this.self;
    if (!me || me.st !== ALIVE || me.air > 0 || this.tick <= this.start) return;
    const x = tileX(me);
    const y = tileY(me);
    const index = y * W + x;
    if (this.eaten.has(index) || this.guesses.has(index) || !this.maze.hasDot(x, y)) return;
    this.guesses.set(index, this.tick + EAT_CONFIRM_TICKS);
    this.onEat(x, y, me.str);
  }

  isEaten(index) {
    return this.eaten.has(index) || this.guesses.has(index);
  }

  /** Where to draw things right now, in units. */
  playerAt(p) {
    return this.trail.at(`p${p.id}`, p, this.back);
  }

  bugAt(b) {
    return this.trail.at(`b${b.id}`, b, this.back);
  }
}
