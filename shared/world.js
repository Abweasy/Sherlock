import {
  UNIT, W, PITCH, CELL_COLS, NONE, UP, TICK_RATE, ALIVE, DEAD, OUT, START_LIVES, PULSE_COST,
  PULSE_RADIUS, POWER_TICKS, FREEZE_TICKS, RESPAWN_TICKS, INVULNERABLE_TICKS, COUNTDOWN_TICKS,
  STREAK_GAP, STREAK_STEP, STREAK_MAX, STREAK_KEY, GOLD_RUSH, HAUNT_TICKS, HAUNT_GAP,
  HUNTER, DROPPER, LURKER, DRIFTER, WORM, CRAWLER, seconds,
} from './constants.js';
import { Maze } from './maze.js';
import { mulberry32 } from './rng.js';
import {
  stepActors, startLeap, distance, bugNear, eventOn, tileIndex, tileX, tileY,
} from './actors.js';
import { rollItem } from './items.js';
import { usePower } from './powers.js';
import { stepHappenings, FIRST_EVENT } from './happenings.js';
import { thinkBot } from './bot.js';

const HIT = 650; // units
const STOMP = 1200; // units around a landing that get flattened
const SPAWN_AHEAD = 30; // rows of maze populated ahead of the leader
const SAFE_CELL_ROWS = 5; // no bugs in the opening stretch
const GLITCH_START = -9; // tiles
const GLITCH_SPEED = 1.1; // tiles per second
const GLITCH_ACCEL = 0.02; // tiles per second, every second
const GLITCH_MAX = 5.5;
const GLITCH_LEASH = 40; // rows; a runaway leader drags the glitch along
const DUEL_BOOST = 0.8; // tiles per second faster once only two are left
const MAX_INPUT_LEAD = 90; // ticks
const TRAP_REACH = 600;
const TRAP_TICKS = seconds(2);
const SAVED_TICKS = seconds(1.5); // grace after a shield is spent

/** How many times the normal points a dot is worth on this streak. */
export const multiplier = (streak) => Math.min(STREAK_MAX, 1 + Math.floor(streak / STREAK_STEP));

/** The authoritative state of one round. */
export class World {
  constructor({ seed, players }) {
    this.maze = new Maze(seed);
    this.random = mulberry32(seed ^ 0x5bd1e995);
    this.tick = 0;
    this.start = COUNTDOWN_TICKS;
    this.glitch = GLITCH_START * UNIT;
    this.glitchStep = 0; // units moved last tick, so clients can extrapolate
    this.bugs = [];
    this.nextBugId = 1;
    this.nextBugRow = SAFE_CELL_ROWS;
    this.traps = [];
    this.nextTrapId = 1;
    this.event = null; // the current system event: { kind, from, to }
    this.lastEvent = 0;
    this.nextEvent = this.start + FIRST_EVENT;
    this.duel = players.length <= 2;
    this.eaten = new Set();
    this.dots = []; // [tileIndex, playerId, ...] since last drain
    this.events = [];
    this.over = false;
    this.players = players.map((p) => ({
      id: p.id, name: p.name, color: p.color, hat: p.hat ?? 0, bot: !!p.bot,
      x: 0, y: 0, d: NONE, w: NONE, f: UP, // position, heading, wanted heading, last heading
      st: ALIVE, lives: START_LIVES, score: 0, charge: 0, row: 0,
      item: 0, str: 0, // held key, dots eaten in a row
      pow: 0, frz: 0, inv: 0, resp: 0, tur: 0, shd: 0, // ticks left of each
      air: 0, tx: 0, ty: 0, // ticks left in the air, and where to land
      chain: 0, lastDot: 0, held: 0, daze: 0, haunt: 0, outTick: Infinity,
      pulse: false, use: false, queue: [], presses: [], lead: 0,
      stats: { dots: 0, bugs: 0, rivals: 0, keys: 0, leaps: 0, streak: 0, haunts: 0 },
    }));
    this.#placeAtStart();
  }

  player(id) {
    return this.players.find((p) => p.id === id);
  }

  #placeAtStart() {
    const open = [];
    for (let y = PITCH; y <= PITCH * 2; y++) {
      for (let x = 0; x < W; x++) if (this.maze.isOpen(x, y)) open.push([x, y]);
    }
    open.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    this.players.forEach((p, i) => {
      const [x, y] = open[Math.floor(((i + 0.5) / this.players.length) * open.length)];
      p.x = x * UNIT;
      p.y = y * UNIT;
      p.row = y;
    });
  }

  /* ---- what players ask for; all of it untrusted ---- */

  /** Queue a direction for a given tick. */
  input(id, tick, dir) {
    const p = this.player(id);
    if (!p || !Number.isInteger(tick) || !Number.isInteger(dir) || dir < NONE || dir > 3) return;
    p.lead = tick - this.tick;
    if (p.lead > MAX_INPUT_LEAD || p.queue.length >= MAX_INPUT_LEAD) return;
    p.queue.push([tick, dir]);
  }

  requestPulse(id) {
    const p = this.player(id);
    if (p) p.pulse = true;
  }

  /** Press the special key at a given tick. */
  requestUse(id, tick) {
    const p = this.player(id);
    if (!p || !Number.isInteger(tick) || tick > this.tick + MAX_INPUT_LEAD) return;
    if (p.presses.length < 4) p.presses.push(tick);
  }

  /** Players who are out can still drop bugs in the way of the rest. */
  haunt(id, x, y) {
    const p = this.player(id);
    if (!p || p.st !== OUT || this.over || this.tick < p.haunt) return;
    if (!Number.isInteger(x) || !Number.isInteger(y)) return;
    // Check the height first: asking the maze about a far-off row would build it.
    if (y < this.glitch / UNIT + 3 || y > this.leaderRow() + 16 || !this.maze.isOpen(x, y)) return;
    const spot = { x: x * UNIT, y: y * UNIT };
    if (this.players.some((q) => q.st === ALIVE && distance(q, spot) < HAUNT_GAP * UNIT)) return;
    p.haunt = this.tick + HAUNT_TICKS;
    p.stats.haunts++;
    this.addBug([DRIFTER, DROPPER, HUNTER][Math.floor(this.random() * 3)], x, y);
    this.events.push(['haunt', p.id, spot.x, spot.y]);
  }

  /* ---- seats ---- */

  /** A bot a newcomer could take over: the one in the best shape, if any. */
  spareBot() {
    return this.players
      .filter((p) => p.bot && p.st !== OUT && p.lives > 1)
      .sort((a, b) => b.lives - a.lives || b.y - a.y)[0];
  }

  /** Hand a bot's seat to a person, with a moment of protection to settle in. */
  takeSeat(p, { name, color, hat }) {
    Object.assign(p, { bot: false, name, color, hat, queue: [], inv: INVULNERABLE_TICKS });
    this.events.push(['joined', p.id, name, color, hat]);
  }

  removePlayer(id) {
    const p = this.player(id);
    if (!p || p.st === OUT) return;
    p.lives = 0;
    this.#fall(p);
    this.events.push(['left', p.id]);
    this.#checkOver();
  }

  /* ---- one tick ---- */

  step() {
    if (this.over) return;
    this.tick++;
    const running = this.tick > this.start;
    for (const p of this.players) {
      while (p.queue.length && p.queue[0][0] <= this.tick) p.w = p.queue.shift()[1];
      while (p.presses.length && p.presses[0] <= this.tick) p.use = !!p.presses.shift();
      if (p.daze > 0) p.daze--;
      if (p.bot && running) thinkBot(this, p);
      if (!running) p.pulse = p.use = false;
    }
    if (!running) return;
    const flying = this.players.map((p) => p.air);
    for (const p of this.players) if (p.use) usePower(this, p);
    stepActors(this);
    this.players.forEach((p, i) => this.#watchLeap(p, flying[i]));
    this.#moveGlitch();
    stepHappenings(this);
    for (const p of this.players) {
      if (p.st === DEAD && --p.resp <= 0) this.#respawn(p);
      if (p.st === ALIVE) this.#playerTurn(p);
      else p.pulse = false;
    }
    this.#collide();
    this.#springTraps();
    this.bugs = this.bugs.filter((b) => !b.dead && b.y > this.glitch);
    this.#populate();
    this.#checkOver();
  }

  leaderRow() {
    let y = 0;
    for (const p of this.players) if (p.st !== OUT && p.y > y) y = p.y;
    return y / UNIT;
  }

  #moveGlitch() {
    const time = (this.tick - this.start) / TICK_RATE;
    let speed = Math.min(GLITCH_MAX, GLITCH_SPEED + GLITCH_ACCEL * time);
    if (this.duel) speed += DUEL_BOOST * Math.min(1, time / 30);
    const gap = this.leaderRow() - this.glitch / UNIT;
    if (gap > GLITCH_LEASH) speed += (gap - GLITCH_LEASH) * 0.3;
    this.glitchStep = Math.round((speed * UNIT) / TICK_RATE);
    this.glitch += this.glitchStep;
  }

  /** Announce take-offs, and flatten whatever is under a landing. */
  #watchLeap(p, before) {
    if (before === 0 && p.air > 0) {
      p.stats.leaps++;
      this.events.push(['leap', p.id, p.x, p.y]);
    }
    if (before === 0 || p.air > 0 || p.st !== ALIVE) return;
    this.events.push(['land', p.id, p.x, p.y]);
    for (const b of this.bugs) if (!b.dead && bugNear(b, p, STOMP)) this.squash(p, b, 200);
    for (const q of this.players) {
      if (q === p || !this.exposed(q) || distance(p, q) >= STOMP) continue;
      q.frz = FREEZE_TICKS;
      p.stats.rivals++;
      this.events.push(['flat', q.id, p.id]);
    }
  }

  #playerTurn(p) {
    if (p.air > 0) {
      // Out of reach up there, and the streak waits for the landing.
      p.lastDot = this.tick;
      return;
    }
    if (p.d !== NONE) p.f = p.d;
    if (this.tick - p.lastDot > STREAK_GAP) p.str = 0;
    const x = tileX(p);
    const y = tileY(p);
    if (y > p.row) {
      p.score += (y - p.row) * 10;
      p.row = y;
    }
    const index = tileIndex(x, y);
    if (!this.eaten.has(index)) {
      if (this.maze.hasDot(x, y)) {
        this.eat(p, index);
      } else if (this.maze.hasPower(x, y)) {
        this.#take(p, index);
        p.score += 50;
        p.pow = POWER_TICKS;
        p.chain = 0;
        this.events.push(['power', p.id]);
      } else if (this.maze.hasKey(x, y)) {
        this.#take(p, index);
        this.give(p);
      }
    }
    if (p.pulse) {
      p.pulse = false;
      if (p.charge >= PULSE_COST && p.frz === 0) this.#firePulse(p);
    }
    if (p.y < this.glitch) this.hurt(p, 'glitch', 0);
  }

  #take(p, index) {
    this.eaten.add(index);
    this.dots.push(index, p.id);
  }

  /** One dot: points, pulse charge, and perhaps a key for a long streak. */
  eat(p, index) {
    this.#take(p, index);
    const rush = eventOn(this, GOLD_RUSH);
    p.str++;
    p.lastDot = this.tick;
    p.score += 10 * multiplier(p.str) * (rush ? 5 : 1);
    p.charge = Math.min(PULSE_COST, p.charge + (rush ? 3 : 1));
    p.stats.dots++;
    p.stats.streak = Math.max(p.stats.streak, p.str);
    if (p.str % STREAK_KEY === 0) this.give(p);
  }

  /** Hand over a random special key. A full hand gets points instead. */
  give(p) {
    if (p.item) {
      p.score += 100;
      this.events.push(['spare', p.id, p.x, p.y]);
      return;
    }
    const rivals = this.players.filter((q) => q !== p && q.st !== OUT);
    const ahead = rivals.filter((q) => q.y > p.y).length;
    p.item = rollItem(this.random, rivals.length ? ahead / rivals.length : 0.5);
    p.held = this.tick;
    this.events.push(['got', p.id, p.item]);
  }

  /* ---- hurting and being hurt ---- */

  /** Can rivals touch this player at the moment? */
  exposed(p) {
    return p.st === ALIVE && p.inv === 0 && p.pow === 0 && p.air === 0;
  }

  squash(p, b, points) {
    b.dead = true;
    p.score += points;
    p.stats.bugs++;
    this.events.push(['squash', p.id, b.x, b.y, points, b.k]);
  }

  /** Cost a player a life, unless a shield takes the hit. Returns whether it did. */
  hurt(p, cause, by) {
    if (p.shd > 0) {
      p.shd = 0;
      p.inv = Math.max(p.inv, SAVED_TICKS);
      if (cause === 'glitch') startLeap(this.maze, p);
      this.events.push(['saved', p.id, cause, by]);
      return false;
    }
    p.lives--;
    this.#fall(p);
    this.events.push(['hurt', p.id, cause, by, p.x, p.y, p.lives]);
    const rival = cause === 'bug' || cause === 'glitch' ? undefined : this.player(by);
    if (rival) {
      rival.stats.rivals++;
      this.#banter(rival, 0);
    }
    this.#banter(p, p.st === OUT ? 3 : 1);
    return true;
  }

  #fall(p) {
    Object.assign(p, {
      st: p.lives > 0 ? DEAD : OUT, d: NONE, resp: RESPAWN_TICKS,
      pow: 0, frz: 0, tur: 0, shd: 0, air: 0, tx: 0, ty: 0, str: 0,
    });
    if (p.st === OUT) p.outTick = this.tick;
  }

  /** Bots have feelings too. */
  #banter(p, emote) {
    if (p.bot && this.random() < 0.4) this.events.push(['say', p.id, emote]);
  }

  #firePulse(p) {
    p.charge = 0;
    const reach = PULSE_RADIUS * UNIT;
    this.events.push(['pulse', p.id, p.x, p.y]);
    for (const b of this.bugs) if (!b.dead && bugNear(b, p, reach)) this.squash(p, b, 100);
    for (const q of this.players) {
      if (q === p || !this.exposed(q) || distance(p, q) > reach) continue;
      q.frz = FREEZE_TICKS;
      p.stats.rivals++;
      this.events.push(['freeze', q.id, p.id]);
    }
  }

  #collide() {
    for (const p of this.players) {
      for (const b of this.bugs) {
        if (p.st !== ALIVE || p.air > 0) break;
        if (b.dead || !bugNear(b, p, HIT)) continue;
        if (p.pow > 0) this.squash(p, b, 200 * 2 ** Math.min(p.chain++, 3));
        // A shield that takes the hit takes the bug with it.
        else if (p.inv === 0 && !this.hurt(p, 'bug', b.k)) this.squash(p, b, 100);
      }
    }
    for (const a of this.players) {
      if (a.st !== ALIVE || a.pow === 0 || a.air > 0) continue;
      for (const b of this.players) {
        if (b === a || !this.exposed(b) || distance(a, b) >= HIT) continue;
        if (this.hurt(b, 'player', a.id)) a.score += 500;
      }
    }
  }

  #springTraps() {
    this.traps = this.traps.filter((t) => {
      if (t.y < this.glitch) return false;
      const owner = this.player(t.by);
      const bug = this.bugs.find((b) => !b.dead && bugNear(b, t, TRAP_REACH));
      if (bug) {
        this.squash(owner, bug, 150);
        return false;
      }
      const victim = this.players.find((q) => q !== owner && this.exposed(q) && distance(q, t) < TRAP_REACH);
      if (!victim) return true;
      victim.frz = TRAP_TICKS;
      owner.stats.rivals++;
      this.events.push(['trap', victim.id, t.by]);
      return false;
    });
  }

  /** Come back a little above the glitch, as far from bugs as possible. */
  #respawn(p) {
    const base = Math.max(PITCH, Math.floor(this.glitch / UNIT) + 13);
    let best = null;
    let bestScore = -1;
    for (let y = base; y < base + 6; y++) {
      for (let x = 0; x < W; x++) {
        if (!this.maze.isOpen(x, y) || this.maze.hasPad(x, y)) continue;
        const spot = { x: x * UNIT, y: y * UNIT };
        let room = 9 * UNIT;
        for (const b of this.bugs) room = Math.min(room, distance(spot, b));
        const score = room + this.random() * UNIT;
        if (score > bestScore) {
          best = spot;
          bestScore = score;
        }
      }
    }
    Object.assign(p, best, { st: ALIVE, d: NONE, w: NONE, inv: INVULNERABLE_TICKS, resp: 0 });
    this.events.push(['respawn', p.id]);
  }

  /* ---- the maze's own inhabitants ---- */

  addBug(k, x, y) {
    this.bugs.push({
      id: this.nextBugId++, k, x: x * UNIT, y: y * UNIT,
      d: NONE, w: NONE, z: 0, // heading, plan, timer
      t: k === WORM ? [] : 0, // the tiles a worm has just been through
    });
  }

  #populate() {
    const horizon = this.leaderRow() + SPAWN_AHEAD;
    for (; this.nextBugRow * PITCH <= horizon; this.nextBugRow++) {
      const r = this.nextBugRow;
      if (this.random() > Math.min(0.8, 0.35 + r * 0.006)) continue;
      const y = r * PITCH;
      const open = [];
      for (let c = 0; c <= CELL_COLS; c++) if (this.maze.isOpen(c * PITCH, y)) open.push(c * PITCH);
      if (!open.length) continue;
      const kinds = [DRIFTER, DRIFTER, DROPPER, DROPPER];
      if (r >= 8) kinds.push(HUNTER, HUNTER);
      if (r >= 11) kinds.push(WORM);
      if (r >= 14) kinds.push(LURKER, LURKER, HUNTER);
      if (r >= 18) kinds.push(CRAWLER, WORM);
      const kind = kinds[Math.floor(this.random() * kinds.length)];
      this.addBug(kind, open[Math.floor(this.random() * open.length)], y);
    }
  }

  #checkOver() {
    const left = this.players.filter((p) => p.st !== OUT).length;
    if (left === 0 || (left === 1 && this.players.length > 1)) this.over = true;
    else if (left === 2 && !this.duel) {
      this.duel = true;
      this.events.push(['duel', 0]);
    }
  }

  /** Last standing first; ties on the same tick go to the higher score. */
  standings() {
    return [...this.players].sort((a, b) => {
      if (a.outTick !== b.outTick) return a.outTick > b.outTick ? -1 : 1;
      return b.score - a.score;
    });
  }

  drain() {
    const out = { dots: this.dots, events: this.events };
    this.dots = [];
    this.events = [];
    return out;
  }
}
