// Client-side prediction for the whole maze, not just the local player.
//
// Each snapshot is a little old by the time it arrives. We rewind to it and
// re-run the shared simulation up to "now", using what the local player has
// pressed since. Everyone, bugs included, is therefore drawn where they really
// are at the moment of the player's input, so a near miss on screen is a near
// miss on the server too.
import {
  TICK_RATE, UNIT, W, NONE, ALIVE, BUBBLED, EMBER_TICKS,
} from '../../shared/constants.js';
import { Maze } from '../../shared/maze.js';
import { stepActors, tileX, tileY } from '../../shared/actors.js';
import { selfMove } from '../../shared/moves.js';
import { selfPower } from '../../shared/powers.js';
import { unpackBug, unpackPlayer } from '../../shared/protocol.js';
import { Trail } from './trail.js';

const TICK_MS = 1000 / TICK_RATE;
const TARGET_LEAD = 2; // ticks our input should reach the server early
const MAX_AHEAD = 24; // ticks; never extrapolate further than this
const HISTORY = 128;
const SMOOTH_MS = 90;
const EAT_CONFIRM_TICKS = 45;

/** The buttons, as bits. */
const BUTTONS = { use: 1, go: 2 };

/** What someone playing on this device has asked for lately, tick by tick. */
class Hand {
  constructor({ id, send }) {
    this.id = id;
    this.send = send;
    this.want = NONE; // the heading held right now
    this.wants = new Int8Array(HISTORY).fill(NONE);
    this.pressed = 0; // buttons since the last tick
    this.presses = new Uint8Array(HISTORY);
    this.sent = null;
    this.afloat = false;
  }

  /** Note what is asked for at a tick, and tell the server about buttons. */
  commit(tick) {
    this.wants[tick % HISTORY] = this.want;
    this.presses[tick % HISTORY] = this.pressed;
    for (const [t, bit] of Object.entries(BUTTONS)) if (this.pressed & bit) this.send({ t, k: tick });
    this.pressed = 0;
  }

  /** A tick that went by unseen. */
  skip(tick) {
    this.wants[tick % HISTORY] = this.want;
    this.presses[tick % HISTORY] = 0;
  }

  /** A bubble starts out drifting, whichever way its owner was running. */
  settle(player) {
    const afloat = player?.st === BUBBLED;
    if (afloat && !this.afloat) {
      this.want = NONE;
      this.wants.fill(NONE);
    }
    this.afloat = afloat;
  }

  sendHeading(tick) {
    if (this.want === this.sent && tick % 3 !== 0) return;
    this.sent = this.want;
    this.send({ t: 'i', k: tick, d: this.want });
  }
}

export class Predictor {
  /** `people` are those playing on this device: their ids, and how to send for them. */
  constructor(round, people) {
    this.maze = new Maze(round.seed);
    this.coop = !!round.coop;
    this.start = round.start;
    this.eaten = new Set(round.eaten);
    this.info = new Map(round.players.map((p) => [p.id, p]));
    this.hands = people.filter(({ id }) => this.info.has(id)).map((person) => new Hand(person));
    this.me = this.hands[0]?.id ?? 0;
    this.tick = 0;
    this.players = [];
    this.bugs = [];
    this.things = [];
    this.embers = new Map(); // tiles with a light trail on them -> { by, until }
    this.event = null;
    this.slow = 0;
    this.lives = 0; // the team's
    this.glitch = -11 * UNIT;
    this.snap = null;
    this.owed = 0;
    this.nextSync = 0;
    this.trail = new Trail();
    this.guesses = new Map(); // dots we think we ate -> tick to give up on
    this.onEat = () => {};
    this.frozen = false;
  }

  player(id) {
    return this.players.find((p) => p.id === id);
  }

  get self() {
    return this.player(this.me);
  }

  /** Everyone playing on this device. */
  get ours() {
    return this.hands.map((hand) => this.player(hand.id)).filter(Boolean);
  }

  steer(dir, who = 0) {
    if (this.hands[who]) this.hands[who].want = dir;
  }

  /** Press a button: 'use' for the special key, 'go' for the character's move. */
  press(button, who = 0) {
    if (this.hands[who]) this.hands[who].pressed |= BUTTONS[button];
  }

  /** Start of a new round's clock, or a snapshot to reconcile with. */
  receive(s) {
    const first = !this.snap;
    this.snap = s;
    for (let i = 0; i < s.dots.length; i += 2) {
      this.eaten.add(s.dots[i]);
      this.guesses.delete(s.dots[i]);
    }
    for (const [index, { until }] of this.embers) if (until < s.k) this.embers.delete(index);
    for (const [kind, by, index] of s.e) if (kind === 'ember') this.embers.set(index, { by, until: s.k + EMBER_TICKS });
    if (first) this.tick = s.k + TARGET_LEAD + 1;
    this.#syncClock(s);
    this.#rebuild();
  }

  /** Nudge our clock so inputs land just before the server needs them. */
  #syncClock(s) {
    const lead = this.me ? s.l[this.me] : undefined;
    let shift = 0;
    if (lead !== undefined && this.hands[0].sent !== null && this.tick >= this.nextSync) {
      const error = TARGET_LEAD - lead;
      if (error > 0 || error < -2) shift = error;
    }
    const ahead = this.tick + shift - s.k;
    if (ahead < 1) shift += TARGET_LEAD - ahead;
    else if (ahead > (this.me ? MAX_AHEAD : 6)) shift += TARGET_LEAD - ahead;
    if (!shift) return;
    for (let t = this.tick + 1; t <= this.tick + shift; t++) for (const hand of this.hands) hand.skip(t);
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
    this.things = s.th.map(([id, k, x, y, by, t]) => ({ id, k, x, y, by, t }));
    this.event = s.ev ? { kind: s.ev[0], from: s.ev[1], to: s.ev[2] } : null;
    this.slow = s.sl;
    this.lives = s.tl;
    this.glitch = s.g;
    for (const hand of this.hands) hand.settle(this.player(hand.id));
    const target = this.tick;
    this.trail.remember(this);
    for (this.tick = s.k; this.tick < target;) this.#advance();
    this.trail.absorb(this, this.back, drawn);
  }

  /** One simulation step using the recorded input for that tick. */
  #advance() {
    this.tick++;
    this.trail.remember(this);
    for (const { id, wants, presses } of this.hands) {
      const p = this.player(id);
      if (!p) continue;
      p.w = wants[this.tick % HISTORY];
      if (this.tick <= this.start) continue;
      if (presses[this.tick % HISTORY] & BUTTONS.use) selfPower(this.maze, p);
      if (presses[this.tick % HISTORY] & BUTTONS.go) selfMove(this.maze, p);
    }
    stepActors(this);
    this.glitch += this.snap.gv;
    for (const thing of this.things) if (thing.t > 0) thing.t--;
    this.trail.turn(this);
  }

  /** Run local time forward. Call once per animation frame. */
  update(ms) {
    if (!this.snap || this.frozen) return;
    this.owed = Math.min(this.owed + ms, 500);
    for (; this.owed >= TICK_MS; this.owed -= TICK_MS) {
      // Stop guessing if the server has gone quiet.
      if (this.tick - this.snap.k >= MAX_AHEAD + 6) continue;
      for (const hand of this.hands) hand.commit(this.tick + 1);
      this.#advance();
      for (const hand of this.hands) hand.sendHeading(this.tick);
      this.#guessDots();
    }
    this.trail.fade(Math.exp(-ms / SMOOTH_MS));
  }

  /** Hide the dot under us at once instead of a round trip later. */
  #guessDots() {
    for (const [i, giveUp] of this.guesses) if (this.tick > giveUp) this.guesses.delete(i);
    if (this.tick <= this.start) return;
    for (const p of this.ours) {
      if (p.st !== ALIVE || p.air > 0) continue;
      const x = tileX(p);
      const y = tileY(p);
      const index = y * W + x;
      if (this.eaten.has(index) || this.guesses.has(index) || !this.maze.hasDot(x, y)) continue;
      this.guesses.set(index, this.tick + EAT_CONFIRM_TICKS);
      this.onEat(x, y, p.str);
    }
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
