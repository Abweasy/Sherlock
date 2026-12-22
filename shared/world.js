import {
  UNIT, W, PITCH, CELL_COLS, NONE, TICK_RATE, ALIVE, DEAD, OUT, START_LIVES, PULSE_COST,
  PULSE_RADIUS, POWER_TICKS, FREEZE_TICKS, RESPAWN_TICKS, INVULNERABLE_TICKS,
  COUNTDOWN_TICKS, HUNTER, DROPPER, LURKER, DRIFTER,
} from './constants.js';
import { Maze } from './maze.js';
import { mulberry32 } from './rng.js';
import { stepActors, distance, tileX, tileY } from './actors.js';
import { thinkBot } from './bot.js';

const HIT = 650; // units
const SPAWN_AHEAD = 30; // rows of maze populated ahead of the leader
const SAFE_CELL_ROWS = 5; // no bugs in the opening stretch
const GLITCH_START = -9; // tiles
const GLITCH_SPEED = 1.1; // tiles per second
const GLITCH_ACCEL = 0.017; // tiles per second, every second
const GLITCH_MAX = 5.5;
const GLITCH_LEASH = 40; // rows; a runaway leader drags the glitch along
const MAX_INPUT_LEAD = 90; // ticks

export const tileIndex = (x, y) => y * W + x;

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
    this.eaten = new Set();
    this.dots = []; // [tileIndex, playerId, ...] since last drain
    this.events = [];
    this.over = false;
    this.players = players.map((p) => ({
      id: p.id, name: p.name, color: p.color, bot: !!p.bot,
      x: 0, y: 0, d: NONE, w: NONE,
      st: ALIVE, lives: START_LIVES, score: 0, charge: 0, row: 0,
      pow: 0, frz: 0, inv: 0, resp: 0,
      chain: 0, outTick: Infinity, pulse: false,
      queue: [], lead: 0,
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

  /** Queue a direction for a given tick. Untrusted input. */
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

  /** A bot a newcomer could take over: the one in the best shape, if any. */
  spareBot() {
    return this.players
      .filter((p) => p.bot && p.st !== OUT && p.lives > 1)
      .sort((a, b) => b.lives - a.lives || b.y - a.y)[0];
  }

  /** Hand a bot's seat to a person, with a moment of protection to settle in. */
  takeSeat(p, name, color) {
    Object.assign(p, { bot: false, name, color, queue: [], inv: INVULNERABLE_TICKS });
    this.events.push(['joined', p.id, name, color]);
  }

  removePlayer(id) {
    const p = this.player(id);
    if (!p || p.st === OUT) return;
    p.lives = 0;
    p.st = OUT;
    p.outTick = this.tick;
    this.events.push(['left', p.id]);
    this.#checkOver();
  }

  step() {
    if (this.over) return;
    this.tick++;
    for (const p of this.players) {
      while (p.queue.length && p.queue[0][0] <= this.tick) p.w = p.queue.shift()[1];
      if (p.bot && this.tick > this.start) thinkBot(this, p);
    }
    stepActors(this);
    if (this.tick <= this.start) {
      for (const p of this.players) p.pulse = false;
      return;
    }
    this.#moveGlitch();
    for (const p of this.players) {
      if (p.st === DEAD && --p.resp <= 0) this.#respawn(p);
      if (p.st !== ALIVE) p.pulse = false;
      else this.#playerTurn(p);
    }
    this.#collide();
    this.bugs = this.bugs.filter((b) => !b.dead && b.y > this.glitch);
    this.#populate();
    this.#checkOver();
  }

  #leaderRow() {
    let y = 0;
    for (const p of this.players) if (p.st !== OUT && p.y > y) y = p.y;
    return y / UNIT;
  }

  #moveGlitch() {
    const seconds = (this.tick - this.start) / TICK_RATE;
    let speed = Math.min(GLITCH_MAX, GLITCH_SPEED + GLITCH_ACCEL * seconds);
    const gap = this.#leaderRow() - this.glitch / UNIT;
    if (gap > GLITCH_LEASH) speed += (gap - GLITCH_LEASH) * 0.3;
    this.glitchStep = Math.round((speed * UNIT) / TICK_RATE);
    this.glitch += this.glitchStep;
  }

  #playerTurn(p) {
    const x = tileX(p);
    const y = tileY(p);
    if (y > p.row) {
      p.score += (y - p.row) * 10;
      p.row = y;
    }
    const index = tileIndex(x, y);
    if (!this.eaten.has(index)) {
      const dot = this.maze.hasDot(x, y);
      if (dot || this.maze.hasPower(x, y)) {
        this.eaten.add(index);
        this.dots.push(index, p.id);
        p.score += dot ? 10 : 50;
        if (dot) {
          p.charge = Math.min(PULSE_COST, p.charge + 1);
        } else {
          p.pow = POWER_TICKS;
          p.chain = 0;
          this.events.push(['power', p.id]);
        }
      }
    }
    if (p.pulse) {
      p.pulse = false;
      if (p.charge >= PULSE_COST && p.frz === 0) this.#firePulse(p);
    }
    if (p.y < this.glitch) this.#hurt(p, 'glitch', 0);
  }

  #firePulse(p) {
    p.charge = 0;
    const reach = PULSE_RADIUS * UNIT;
    this.events.push(['pulse', p.id, p.x, p.y]);
    for (const b of this.bugs) {
      if (!b.dead && distance(p, b) <= reach) {
        b.dead = true;
        p.score += 100;
        this.events.push(['squash', p.id, b.x, b.y, 100]);
      }
    }
    for (const q of this.players) {
      if (q === p || q.st !== ALIVE || q.inv > 0 || q.pow > 0) continue;
      if (distance(p, q) <= reach) {
        q.frz = FREEZE_TICKS;
        this.events.push(['freeze', q.id, p.id]);
      }
    }
  }

  #collide() {
    for (const p of this.players) {
      for (const b of this.bugs) {
        if (p.st !== ALIVE) break;
        if (b.dead || distance(p, b) >= HIT) continue;
        if (p.pow > 0) {
          const points = 200 * 2 ** Math.min(p.chain++, 3);
          b.dead = true;
          p.score += points;
          this.events.push(['squash', p.id, b.x, b.y, points]);
        } else if (p.inv === 0) {
          this.#hurt(p, 'bug', b.k);
        }
      }
    }
    for (const a of this.players) {
      if (a.st !== ALIVE || a.pow === 0) continue;
      for (const b of this.players) {
        if (b === a || b.st !== ALIVE || b.pow > 0 || b.inv > 0) continue;
        if (distance(a, b) < HIT) {
          a.score += 500;
          this.#hurt(b, 'player', a.id);
        }
      }
    }
  }

  #hurt(p, cause, by) {
    p.lives--;
    p.pow = 0;
    p.frz = 0;
    p.d = NONE;
    p.st = p.lives > 0 ? DEAD : OUT;
    p.resp = RESPAWN_TICKS;
    this.events.push(['hurt', p.id, cause, by, p.x, p.y, p.lives]);
    if (p.st === OUT) p.outTick = this.tick;
  }

  /** Come back a little above the glitch, as far from bugs as possible. */
  #respawn(p) {
    const base = Math.max(PITCH, Math.floor(this.glitch / UNIT) + 13);
    let best = null;
    let bestScore = -1;
    for (let y = base; y < base + 6; y++) {
      for (let x = 0; x < W; x++) {
        if (!this.maze.isOpen(x, y)) continue;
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

  #populate() {
    const horizon = this.#leaderRow() + SPAWN_AHEAD;
    for (; this.nextBugRow * PITCH <= horizon; this.nextBugRow++) {
      const r = this.nextBugRow;
      if (this.random() > Math.min(0.8, 0.35 + r * 0.006)) continue;
      const y = r * PITCH;
      const open = [];
      for (let c = 0; c <= CELL_COLS; c++) if (this.maze.isOpen(c * PITCH, y)) open.push(c * PITCH);
      if (!open.length) continue;
      const kinds = [DRIFTER, DRIFTER, DROPPER, DROPPER];
      if (r >= 8) kinds.push(HUNTER, HUNTER);
      if (r >= 14) kinds.push(LURKER, LURKER, HUNTER);
      this.bugs.push({
        id: this.nextBugId++,
        k: kinds[Math.floor(this.random() * kinds.length)],
        x: open[Math.floor(this.random() * open.length)] * UNIT,
        y: y * UNIT,
        d: NONE, w: NONE, z: 0,
      });
    }
  }

  #checkOver() {
    const left = this.players.filter((p) => p.st !== OUT).length;
    if (left === 0 || (left === 1 && this.players.length > 1)) this.over = true;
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
