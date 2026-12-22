// Client-side prediction for the whole maze, not just the local player.
//
// Each snapshot is a little old by the time it arrives. We rewind to it and
// re-run the shared simulation up to "now", using the directions the local
// player has pressed since. Everyone, bugs included, is therefore drawn where
// they really are at the moment of the player's input, so a near miss on
// screen is a near miss on the server too.
import { TICK_RATE, UNIT, WU, W, NONE, ALIVE } from '../../shared/constants.js';
import { Maze } from '../../shared/maze.js';
import { stepActors, tileX, tileY, wrapDelta } from '../../shared/actors.js';
import { unpackBug, unpackPlayer } from '../../shared/protocol.js';

const TICK_MS = 1000 / TICK_RATE;
const TARGET_LEAD = 2; // ticks our input should reach the server early
const MAX_AHEAD = 24; // ticks; never extrapolate further than this
const HISTORY = 128;
const SMOOTH_MS = 90;
const SNAP_DISTANCE = 4 * UNIT; // corrections this large are teleports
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
    this.glitch = -9 * UNIT;
    this.snap = null;
    this.want = NONE;
    this.wants = new Int8Array(HISTORY).fill(NONE);
    this.sent = null;
    this.owed = 0;
    this.nextSync = 0;
    this.trail = new Map(); // entity key -> { px, py, ox, oy, face }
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
    for (let t = this.tick + 1; t <= this.tick + shift; t++) this.wants[t % HISTORY] = this.want;
    this.tick += shift;
    // Wait for the effect to come back before correcting again.
    this.nextSync = this.tick + TICK_RATE;
  }

  #entities() {
    return [
      ...this.players.map((p) => [`p${p.id}`, p]),
      ...this.bugs.map((b) => [`b${b.id}`, b]),
    ];
  }

  #rebuild() {
    const drawn = new Map();
    for (const [key, e] of this.#entities()) drawn.set(key, this.#at(key, e));

    const s = this.snap;
    this.players = s.p.map(unpackPlayer);
    this.bugs = s.b.map(unpackBug);
    const target = this.tick;
    this.#remember();
    for (this.tick = s.k; this.tick < target;) this.#advance();
    this.glitch = s.g + s.gv * (target - s.k);

    const live = new Set();
    for (const [key, e] of this.#entities()) {
      live.add(key);
      const t = this.trail.get(key);
      const before = drawn.get(key);
      if (!before) continue;
      t.ox = 0;
      t.oy = 0;
      const now = this.#at(key, e);
      const ox = wrapDelta(now.x, before.x);
      const oy = before.y - now.y;
      if (Math.abs(ox) + Math.abs(oy) < SNAP_DISTANCE) {
        t.ox = ox;
        t.oy = oy;
      }
    }
    for (const key of this.trail.keys()) if (!live.has(key)) this.trail.delete(key);
  }

  #remember() {
    for (const [key, e] of this.#entities()) {
      const t = this.trail.get(key);
      if (t) {
        t.px = e.x;
        t.py = e.y;
      } else {
        this.trail.set(key, { px: e.x, py: e.y, ox: 0, oy: 0, face: 1 });
      }
    }
  }

  /** One simulation step using the recorded input for that tick. */
  #advance() {
    this.tick++;
    const me = this.self;
    if (me) me.w = this.wants[this.tick % HISTORY];
    this.#remember();
    stepActors(this);
    for (const [key, e] of this.#entities()) {
      if (e.d !== NONE) this.trail.get(key).face = e.d;
    }
  }

  /** Run local time forward. Call once per animation frame. */
  update(ms) {
    if (!this.snap || this.frozen) return;
    this.owed = Math.min(this.owed + ms, 500);
    for (; this.owed >= TICK_MS; this.owed -= TICK_MS) {
      // Stop guessing if the server has gone quiet.
      if (this.tick - this.snap.k >= MAX_AHEAD + 6) continue;
      this.wants[(this.tick + 1) % HISTORY] = this.want;
      this.#advance();
      this.glitch += this.snap.gv;
      this.#sendInput();
      this.#guessDot();
    }
    const keep = Math.exp(-ms / SMOOTH_MS);
    for (const t of this.trail.values()) {
      t.ox *= keep;
      t.oy *= keep;
    }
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
    if (!me || me.st !== ALIVE || this.tick <= this.start) return;
    const x = tileX(me);
    const y = tileY(me);
    const index = y * W + x;
    if (this.eaten.has(index) || this.guesses.has(index) || !this.maze.hasDot(x, y)) return;
    this.guesses.set(index, this.tick + EAT_CONFIRM_TICKS);
    this.onEat();
  }

  isEaten(index) {
    return this.eaten.has(index) || this.guesses.has(index);
  }

  #at(key, e) {
    const t = this.trail.get(key);
    if (!t) return { x: e.x, y: e.y, face: 1 };
    const back = 1 - Math.min(1, this.owed / TICK_MS);
    const x = e.x + wrapDelta(e.x, t.px) * back + t.ox;
    return {
      x: ((x % WU) + WU) % WU,
      y: e.y + (t.py - e.y) * back + t.oy,
      face: t.face,
    };
  }

  /** Where to draw things right now, in units. */
  playerAt(p) {
    return this.#at(`p${p.id}`, p);
  }

  bugAt(b) {
    return this.#at(`b${b.id}`, b);
  }
}
