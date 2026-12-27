import {
  UNIT, W, PITCH, CELL_COLS, NONE, UP, TICK_RATE, ALIVE, DEAD, OUT, BUBBLED, START_LIVES, TEAM_LIVES,
  MOST_LIVES, MOVE_COST, POWER_TICKS, FREEZE_TICKS, RESPAWN_TICKS, INVULNERABLE_TICKS, COUNTDOWN_TICKS,
  BUBBLE_TICKS, TETHER, STREAK_GAP, STREAK_STEP, STREAK_MAX, STREAK_KEY, GOLD_RUSH, HAUNT_TICKS, HAUNT_GAP,
  HUNTER, DROPPER, LURKER, DRIFTER, WORM, CRAWLER, MIMIC, FUSE, seconds, ORBIT_REACH,
} from './constants.js';
import { Maze } from './maze.js';
import { mulberry32 } from './rng.js';
import {
  stepActors, startLeap, bodyOf, bugNear, dancing, distance, eventOn, holeAround, slowed, tileIndex, tileX, tileY,
  SLOWED, TIMERS,
} from './actors.js';
import { rollItem } from './items.js';
import { usePower } from './powers.js';
import { makeMove, SLAM_REACH } from './moves.js';
import { layTrail, leave, stepThings, stepTrails } from './things.js';
import { stepHappenings, FIRST_EVENT } from './happenings.js';
import { thinkBot } from './bot.js';

const HIT = 650; // units
const GIANT_HIT = 1300;
const POP = 1300; // near enough to pop a teammate's bubble
const STOMP = 1.2; // tiles around a landing that get flattened
const SPAWN_AHEAD = 30; // rows of maze populated ahead of the leader
const SAFE_CELL_ROWS = 5; // no bugs in the opening stretch
const GLITCH_START = -11; // tiles
const GLITCH_SPEED = 0.7; // tiles per second
const GLITCH_ACCEL = 0.011; // tiles per second, every second, until it is at full speed
const GLITCH_FULL = 3.4;
const GLITCH_CREEP = 0.002; // and from the start on top of that, so that no round lasts for ever
const GLITCH_LEASH = 40; // rows; a runaway leader drags the glitch along
const DUEL_BOOST = 0.5; // tiles per second faster once only two are left
const TEAM_PACE = 0.88; // of that speed in co-op, to leave time for rescues
const MAX_INPUT_LEAD = 90; // ticks
const SAVED_TICKS = seconds(1.5); // grace after a shield is spent
const JOIN_TICKS = seconds(1); // grace after being brought to a teammate

/** How often each kind of bug turns up, and from which row of cells on. */
const BUGS = [
  { kind: DRIFTER, from: 0, odds: 2 },
  { kind: DROPPER, from: 0, odds: 2 },
  { kind: HUNTER, from: 8, odds: 3 },
  { kind: WORM, from: 11, odds: 2 },
  { kind: LURKER, from: 14, odds: 2 },
  { kind: CRAWLER, from: 18, odds: 1 },
];
const FIRST_SEEN = { [MIMIC]: 0, ...Object.fromEntries(BUGS.map(({ kind, from }) => [kind, from])) };
const LOCAL_BUGS = 0.45; // of all bugs are the ones the level is known for
const MOST_PER_ROW = 1.3; // bugs to a row of cells, on average

/** How many times the normal points a dot is worth on this streak. */
export const multiplier = (streak) => Math.min(STREAK_MAX, 1 + Math.floor(streak / STREAK_STEP));

/**
 * The authoritative state of one round: a last-one-standing scramble, or with
 * `coop` one team climbing as far as it can.
 */
export class World {
  constructor({ seed, players, coop = false }) {
    this.coop = coop;
    this.lives = TEAM_LIVES; // shared, in co-op
    this.maze = new Maze(seed);
    this.random = mulberry32(seed ^ 0x5bd1e995);
    this.tick = 0;
    this.start = COUNTDOWN_TICKS;
    this.glitch = GLITCH_START * UNIT;
    this.glitchStep = 0; // units moved last tick, so clients can extrapolate
    this.bugs = [];
    this.nextBugId = 1;
    this.nextBugRow = SAFE_CELL_ROWS;
    this.things = []; // traps, decoys, black holes, fuses
    this.nextThingId = 1;
    this.embers = new Map(); // tiles with a light trail on them
    this.slow = 0; // bullet time lasts until this tick
    this.event = null; // the current system event: { kind, from, to }
    this.lastEvent = 0;
    this.nextEvent = this.start + FIRST_EVENT;
    this.duel = !coop && players.length <= 2;
    this.eaten = new Set();
    this.dots = []; // [tileIndex, playerId, ...] since last drain
    this.events = [];
    this.over = false;
    this.players = players.map((p) => ({
      id: p.id, name: p.name, color: p.color, hat: p.hat ?? 0, ch: p.ch ?? 0, bot: !!p.bot,
      x: 0, y: 0, d: NONE, w: NONE, f: UP, // position, heading, wanted heading, last heading
      st: ALIVE, lives: START_LIVES, score: 0, charge: 0, row: 0,
      item: 0, str: 0, // held key, dots eaten in a row
      ...Object.fromEntries(TIMERS.map((timer) => [timer, 0])), // ticks left of each
      resp: 0, bub: 0, // until coming back, and until the bubble can be popped
      air: 0, tx: 0, ty: 0, slam: false, // ticks left in the air, and where and how to land
      chain: 0, lastDot: 0, held: 0, daze: 0, haunt: 0, outTick: Infinity,
      go: false, use: false, queue: [], presses: [], lead: 0,
      next: null, // the look to come back with
      stats: {
        dots: 0, bugs: 0, rivals: 0, keys: 0, moves: 0, leaps: 0, streak: 0, haunts: 0, revives: 0,
      },
    }));
    this.#placeAtStart();
  }

  player(id) {
    return this.players.find((p) => p.id === id);
  }

  /** Everyone this player is up against. */
  rivals(p) {
    return this.coop ? [] : this.players.filter((q) => q !== p);
  }

  /** Everyone on this player's side. */
  mates(p) {
    return this.coop ? this.players.filter((q) => q !== p) : [];
  }

  #placeAtStart() {
    const open = [];
    for (let y = PITCH; y <= PITCH * 2; y++) {
      for (let x = 0; x < W; x++) if (this.maze.isOpen(x, y)) open.push([x, y]);
    }
    open.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const n = this.players.length;
    const spread = Math.min(1, (n + 1) / 6); // a few people start close together
    this.players.forEach((p, i) => {
      const [x, y] = open[Math.floor((0.5 + ((i + 0.5) / n - 0.5) * spread) * open.length)];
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

  /** Press a button at a given tick: 'use' for the special key, 'go' for the character's move. */
  press(id, tick, button) {
    const p = this.player(id);
    if (!p || !Number.isInteger(tick) || tick > this.tick + MAX_INPUT_LEAD) return;
    if (p.presses.length < 4) p.presses.push([tick, button]);
  }

  /** Change character or hat. It takes effect on the next return to the maze. */
  dress(id, look) {
    const p = this.player(id);
    if (p) p.next = look;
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
      .filter((p) => p.bot && p.st !== OUT && p.st !== BUBBLED && (this.coop ? this.lives : p.lives) > 1)
      .sort((a, b) => b.lives - a.lives || b.y - a.y)[0];
  }

  /** Hand a bot's seat to a person, with a moment of protection to settle in. */
  takeSeat(p, { name, color, hat, ch }) {
    Object.assign(p, { bot: false, name, color, hat, ch, queue: [], inv: INVULNERABLE_TICKS });
    this.events.push(['joined', p.id, name, color, hat, ch]);
  }

  removePlayer(id) {
    const p = this.player(id);
    if (!p || p.st === OUT) return;
    p.lives = 0;
    this.#fall(p, OUT);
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
      while (p.presses.length && p.presses[0][0] <= this.tick) p[p.presses.shift()[1]] = true;
      if (p.daze > 0) p.daze--;
      if (p.bot && running) thinkBot(this, p);
      if (!running) p.go = p.use = false;
    }
    if (!running) return;
    const flying = this.players.map((p) => p.air);
    for (const p of this.players) {
      if (p.use) usePower(this, p);
      if (p.go) makeMove(this, p);
    }
    stepActors(this);
    this.players.forEach((p, i) => this.#watchLeap(p, flying[i]));
    this.#moveGlitch();
    stepHappenings(this);
    for (const p of this.players) {
      if (p.st === DEAD && --p.resp <= 0) this.#respawn(p);
      if (p.st === ALIVE) this.#playerTurn(p);
    }
    if (this.coop) this.#keepTogether();
    this.#collide();
    stepThings(this);
    stepTrails(this);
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
    let speed = Math.min(GLITCH_FULL, GLITCH_SPEED + GLITCH_ACCEL * time) + GLITCH_CREEP * time;
    if (this.duel) speed += DUEL_BOOST * Math.min(1, time / 30);
    if (this.coop) speed *= TEAM_PACE;
    const gap = this.leaderRow() - this.glitch / UNIT;
    if (gap > GLITCH_LEASH) speed += (gap - GLITCH_LEASH) * 0.3;
    if (slowed(this)) speed *= SLOWED;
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
    const reach = p.slam ? SLAM_REACH : STOMP;
    p.slam = false;
    this.events.push(['land', p.id, p.x, p.y, reach]);
    this.strike(p, (e) => distance(p, e) < reach * UNIT, 200, 'flat');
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
        // One chip is enough for a whole team.
        for (const q of [p, ...this.mates(p)]) if (q.st === ALIVE) Object.assign(q, { pow: POWER_TICKS, chain: 0 });
        this.events.push(['power', p.id]);
      } else if (this.maze.hasKey(x, y)) {
        this.#take(p, index);
        this.give(p);
      } else if (this.maze.hasCrate(x, y)) {
        this.#take(p, index);
        leave(this, FUSE, p, { x: x * UNIT, y: y * UNIT });
      } else if (this.maze.hasHeart(x, y)) {
        this.#take(p, index);
        this.#mend(p);
      }
    }
    if (p.trl > 0) layTrail(this, p);
    if (p.y < this.glitch) this.hurt(p, 'glitch', 0);
  }

  #take(p, index) {
    this.eaten.add(index);
    this.dots.push(index, p.id);
  }

  /** One dot: points, charge, and perhaps a key for a long streak. */
  eat(p, index) {
    this.#take(p, index);
    const rush = eventOn(this, GOLD_RUSH);
    p.str++;
    p.lastDot = this.tick;
    p.score += 10 * multiplier(p.str) * (rush ? 5 : 1);
    p.charge = Math.min(MOVE_COST, p.charge + (rush ? 3 : 1));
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
    const rivals = this.rivals(p).filter((q) => q.st !== OUT);
    const ahead = rivals.filter((q) => q.y > p.y).length;
    p.item = rollItem(this.random, rivals.length ? ahead / rivals.length : 0.5, this.coop ? 'coop' : 'versus');
    p.held = this.tick;
    this.events.push(['got', p.id, p.item]);
  }

  /** A heart: one more life, for the whole team in co-op. */
  #mend(p) {
    const owner = this.coop ? this : p;
    if (owner.lives < MOST_LIVES) owner.lives++;
    else p.score += 500;
    this.events.push(['heart', p.id]);
  }

  /* ---- hurting and being hurt ---- */

  /** Can anything touch this player at the moment? */
  exposed(p) {
    return p.st === ALIVE && !(p.inv || p.pow || p.big || p.clk || p.air);
  }

  squash(p, b, points) {
    b.dead = true;
    p.score += points;
    p.stats.bugs++;
    this.events.push(['squash', p.id, b.x, b.y, points, b.k]);
  }

  /** Stop a player for a moment. Nobody may be to blame. */
  stun(p, by, cause, ticks = FREEZE_TICKS) {
    if (p.frz > 0) return;
    p.frz = ticks;
    if (by) by.stats.rivals++;
    this.events.push(['stun', p.id, by?.id ?? 0, cause]);
  }

  /** Squash every bug and stun every rival that `hits` says is in the way. */
  strike(p, hits, points, cause) {
    for (const b of this.bugs) if (!b.dead && bodyOf(b).some(hits)) this.squash(p, b, points);
    for (const q of this.rivals(p)) if (this.exposed(q) && hits(q)) this.stun(q, p, cause);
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
    if (this.coop) {
      this.#fall(p, BUBBLED);
    } else {
      p.lives--;
      this.#fall(p, p.lives > 0 ? DEAD : OUT);
    }
    this.events.push(['hurt', p.id, cause, by, p.x, p.y, this.coop ? this.lives : p.lives]);
    const rival = cause === 'bug' || cause === 'glitch' ? undefined : this.player(by);
    if (rival) {
      rival.stats.rivals++;
      this.#banter(rival, 0);
    }
    this.#banter(p, p.st === OUT ? 3 : 1);
    return true;
  }

  #fall(p, state) {
    for (const timer of TIMERS) p[timer] = 0;
    Object.assign(p, {
      st: state, d: NONE, w: NONE, resp: RESPAWN_TICKS, bub: BUBBLE_TICKS, air: 0, tx: 0, ty: 0, slam: false, str: 0,
    });
    if (p.st === OUT) p.outTick = this.tick;
  }

  /* ---- playing together ---- */

  /** Bring a teammate to your side, out of a bubble if need be. */
  bring(p, by) {
    const freed = p.st === BUBBLED;
    this.#enter(p, { x: tileX(by) * UNIT, y: tileY(by) * UNIT }, freed ? INVULNERABLE_TICKS : JOIN_TICKS);
    if (!freed) return;
    by.stats.revives++;
    by.score += 250;
    this.events.push(['revive', p.id, by.id]);
  }

  /** Pop the bubbles in reach, and put whoever falls far behind into one. */
  #keepTogether() {
    const up = this.players.filter((p) => p.st === ALIVE);
    for (const p of this.players) {
      if (p.st !== BUBBLED || p.bub > 0) continue;
      const friend = up.find((q) => q.air === 0 && distance(p, q) < POP);
      if (friend) this.bring(p, friend);
    }
    const lead = Math.max(...up.map((p) => p.y));
    for (const p of up) {
      if (p.air > 0 || lead - p.y < TETHER * UNIT) continue;
      this.#fall(p, BUBBLED);
      this.events.push(['behind', p.id]);
    }
  }

  /** Nobody left to pop a bubble: that costs the team a life, and everyone starts again. */
  #regroup() {
    this.lives--;
    this.events.push(['wipe', 0, this.lives]);
    if (this.lives > 0) for (const p of this.players) if (p.st === BUBBLED) p.st = DEAD;
  }

  /** Bots have feelings too. */
  #banter(p, emote) {
    if (p.bot && this.random() < 0.4) this.events.push(['say', p.id, emote]);
  }

  #collide() {
    for (const p of this.players) {
      const reach = p.orb > 0 ? ORBIT_REACH : p.big > 0 ? GIANT_HIT : HIT;
      for (const b of this.bugs) {
        if (p.st !== ALIVE || p.air > 0 || p.clk > 0) break;
        if (b.dead || !bugNear(b, p, reach)) continue;
        if (p.pow > 0) this.squash(p, b, 200 * 2 ** Math.min(p.chain++, 3));
        else if (p.big > 0 || p.orb > 0 || dancing(this, b)) this.squash(p, b, 200);
        else if (b.nap > 0 || holeAround(this, b)) continue;
        // A shield that takes the hit takes the bug with it.
        else if (p.inv === 0 && !this.hurt(p, 'bug', b.k)) this.squash(p, b, 100);
      }
      if (p.st !== ALIVE || p.air > 0) continue;
      for (const q of this.rivals(p)) {
        if (!this.exposed(q)) continue;
        if (p.pow > 0 && distance(p, q) < HIT && this.hurt(q, 'player', p.id)) p.score += 500;
        else if ((p.big > 0 || p.orb > 0) && distance(p, q) < reach) this.stun(q, p, 'flat');
      }
    }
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
    this.#enter(p, best, INVULNERABLE_TICKS);
    this.events.push(['respawn', p.id]);
  }

  /** Put a player on a tile, in whatever outfit they have since picked. */
  #enter(p, { x, y }, grace) {
    Object.assign(p, { x, y, st: ALIVE, d: NONE, air: 0, tx: 0, ty: 0, resp: 0, bub: 0, inv: Math.max(p.inv, grace) });
    if (!p.next) return;
    Object.assign(p, p.next, { next: null });
    this.events.push(['look', p.id, p.ch, p.hat]);
  }

  /* ---- the maze's own inhabitants ---- */

  addBug(k, x, y) {
    this.bugs.push({
      id: this.nextBugId++, k, x: x * UNIT, y: y * UNIT,
      d: NONE, w: NONE, z: 0, // heading, plan, timer
      t: k === WORM ? [] : 0, // the tiles a worm has just been through
      nap: 0, jig: 0, // ticks left asleep or dancing
    });
  }

  #populate() {
    const horizon = this.leaderRow() + SPAWN_AHEAD;
    for (; this.nextBugRow * PITCH <= horizon; this.nextBugRow++) {
      const r = this.nextBugRow;
      // More and more of them, until there are rows with two.
      const crowd = Math.min(MOST_PER_ROW, 0.4 + r * 0.008);
      const y = r * PITCH;
      const open = [];
      for (let c = 0; c <= CELL_COLS; c++) if (this.maze.isOpen(c * PITCH, y)) open.push(c * PITCH);
      if (!open.length) continue;
      const usual = BUGS.filter(({ from }) => r >= from).flatMap(({ kind, odds }) => Array(odds).fill(kind));
      const local = this.maze.rulesAt(y).bugs.filter((kind) => r >= FIRST_SEEN[kind]);
      for (let left = crowd; left > 0; left--) {
        if (this.random() > left) break;
        const kinds = local.length && this.random() < LOCAL_BUGS ? local : usual;
        const kind = kinds[Math.floor(this.random() * kinds.length)];
        this.addBug(kind, open[Math.floor(this.random() * open.length)], y);
      }
    }
  }

  #checkOver() {
    if (this.coop) {
      const waiting = this.players.some((p) => p.st === BUBBLED);
      const up = this.players.some((p) => p.st === ALIVE || p.st === DEAD);
      if (waiting && !up) this.#regroup();
      this.over = this.lives <= 0 || !(waiting || up);
      return;
    }
    const left = this.players.filter((p) => p.st !== OUT).length;
    if (left === 0 || (left === 1 && this.players.length > 1)) this.over = true;
    else if (left === 2 && !this.duel) {
      this.duel = true;
      this.events.push(['duel', 0]);
    }
  }

  /** Last standing first; ties, and teams, go by the higher score. */
  standings() {
    return [...this.players].sort((a, b) => {
      if (!this.coop && a.outTick !== b.outTick) return a.outTick > b.outTick ? -1 : 1;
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
