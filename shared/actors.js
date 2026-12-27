// Movement for players and bugs. The server runs this as the truth; the client
// runs the very same code to predict ahead of the latest snapshot.
import {
  UNIT, W, WU, PITCH, NONE, UP, DOWN, DX, DY, opposite, ALIVE, BUBBLED, OUT, OVERCLOCK, OVERCLOCK_BOOST,
  PLAYER_SPEED, POWER_SPEED, TURBO_SPEED, LATE_TURN, LEAP_TICKS, BOOST_TICKS, BUBBLE_SPEED, BUBBLE_DRIFT,
  HUNTER, DROPPER, LURKER, DRIFTER, WORM, CRAWLER, MIMIC, HOP_WAIT, HOP_TICKS, DECOY, HOLE, HOLE_REACH, seconds,
} from './constants.js';
import { DROP_EVERY, DROP_TICKS } from './levels.js';
import { hash } from './rng.js';

const mod = (n, m) => ((n % m) + m) % m;

export const tileX = (e) => mod(Math.round(e.x / UNIT), W);
export const tileY = (e) => Math.round(e.y / UNIT);
export const tileIndex = (x, y) => y * W + x;
/** The tile with this index, as a position. */
export const tileAt = (index) => ({ x: (index % W) * UNIT, y: Math.floor(index / W) * UNIT });

/** Shortest signed horizontal offset from a to b, allowing for wrap-around. */
export function wrapDelta(a, b, width = WU) {
  let d = mod(b - a, width);
  if (d > width / 2) d -= width;
  return d;
}

export function distance(a, b) {
  return Math.abs(wrapDelta(a.x, b.x)) + Math.abs(a.y - b.y);
}

/** Is this system event in force right now? */
export function eventOn(world, kind) {
  const e = world.event;
  return !!e && e.kind === kind && world.tick >= e.from && world.tick < e.to;
}

/** Is the music on this row's level dropping? Then the bugs there dance. */
export const dropAt = (world, y) =>
  world.tick % DROP_EVERY < DROP_TICKS && !!world.maze.rulesAt(Math.round(y / UNIT)).dance;

/** Dancing bugs stand still, and can be eaten. */
export const dancing = (world, b) => b.jig > 0 || dropAt(world, b.y);

const atCentre = (e) => e.x % UNIT === 0 && e.y % UNIT === 0;

/** Units left to the next tile centre in the direction of travel. */
function toNextCentre(e) {
  const along = DX[e.d] !== 0 ? e.x : e.y;
  const r = mod(along, UNIT);
  if (r === 0) return UNIT;
  return DX[e.d] + DY[e.d] > 0 ? UNIT - r : r;
}

function shift(e, dir, units) {
  e.x = mod(e.x + DX[dir] * units, WU);
  e.y += DY[dir] * units;
}

/** Move along corridors, asking `pick` for a direction at each tile centre. */
function travel(e, units, pick) {
  while (units > 0) {
    if (atCentre(e)) e.d = pick(e.x / UNIT, e.y / UNIT);
    if (e.d === NONE || e.air > 0) return;
    const step = Math.min(units, toNextCentre(e));
    shift(e, e.d, step);
    units -= step;
  }
}

/** One tick of flight, landing exactly on the target when time runs out. */
function glide(e, tx, ty, ticksLeft) {
  e.x = mod(e.x + Math.round(wrapDelta(e.x, tx) / ticksLeft), WU);
  e.y += Math.round((ty - e.y) / ticksLeft);
}

/* ---- players ---- */

/** Throw a player over the walls to the next corridor line up. */
export function startLeap(maze, p) {
  const [x, y] = maze.leapTarget(tileX(p), tileY(p));
  p.tx = x * UNIT;
  p.ty = y * UNIT;
  p.air = LEAP_TICKS;
}

export function playerSpeed(world, p) {
  if (p.frz > 0) return 0;
  const speed = p.tur > 0 ? TURBO_SPEED : p.pow > 0 ? POWER_SPEED : PLAYER_SPEED;
  return eventOn(world, OVERCLOCK) ? Math.round(speed * OVERCLOCK_BOOST) : speed;
}

/** Ticks left of what a player has going on. */
export const TIMERS = ['pow', 'frz', 'inv', 'tur', 'shd', 'big', 'trl', 'orb', 'clk'];

const FLOAT_ABOVE = 5 * UNIT; // the glitch
const FLOAT_AHEAD = 9 * UNIT; // of the nearest teammate, at most
const FLOAT_RISE = 260; // units per tick, to get clear of the glitch
const FLOAT_SINK = 140;

/** Bubbles float over the walls: where they are steered, or else to a teammate. */
function float(world, p) {
  if (p.bub > 0) p.bub--;
  let mate = null;
  for (const q of world.players) {
    if (q.st === ALIVE && (!mate || distance(p, q) < distance(p, mate))) mate = q;
  }
  const towards = (from, to) => Math.sign(to - from) * Math.min(BUBBLE_DRIFT, Math.abs(to - from));
  if (p.w !== NONE) {
    p.x += DX[p.w] * BUBBLE_SPEED;
    p.y += DY[p.w] * BUBBLE_SPEED;
  } else if (mate) {
    p.x += towards(p.x, mate.x);
    p.y += towards(p.y, mate.y);
  }
  p.x = Math.max(0, Math.min(WU - UNIT, p.x));
  if (mate) p.y = Math.min(p.y, Math.max(p.y - FLOAT_SINK, mate.y + FLOAT_AHEAD));
  p.y = Math.max(p.y, Math.min(p.y + FLOAT_RISE, world.glitch + FLOAT_ABOVE));
}

export function stepPlayer(world, p) {
  if (p.st === BUBBLED) float(world, p);
  if (p.st !== ALIVE) return;
  const { maze } = world;
  const speed = playerSpeed(world, p);
  for (const timer of TIMERS) if (p[timer] > 0) p[timer]--;
  if (p.air > 0) {
    glide(p, p.tx, p.ty, p.air);
    if (--p.air === 0) p.tx = p.ty = 0;
    return;
  }
  if (speed === 0) return;

  if (p.d !== NONE && p.w !== NONE && p.w !== p.d && !atCentre(p)) {
    if (p.w === opposite(p.d)) {
      p.d = p.w;
    } else {
      const past = UNIT - toNextCentre(p);
      if (past <= Math.max(LATE_TURN, speed)) {
        const cx = mod(p.x - DX[p.d] * past, WU);
        const cy = p.y - DY[p.d] * past;
        if (maze.canGo(cx / UNIT, cy / UNIT, p.w)) {
          p.x = cx;
          p.y = cy;
          p.d = p.w;
          shift(p, p.d, past);
        }
      }
    }
  }
  travel(p, speed, (x, y) => {
    if (maze.hasBoost(x, y)) p.tur = Math.max(p.tur, BOOST_TICKS);
    if (maze.hasPad(x, y)) {
      startLeap(maze, p);
      return p.d;
    }
    if (maze.canGo(x, y, p.w)) return p.w;
    return maze.canGo(x, y, p.d) ? p.d : NONE;
  });
}

/* ---- bugs ---- */

const BUG_SPEED = {
  [HUNTER]: 120, [DROPPER]: 110, [LURKER]: 200, [DRIFTER]: 98, [WORM]: 82, [MIMIC]: 134,
};
const FLEE_SPEED = 88;
export const SLOWED = 0.3; // times the usual speed, in bullet time
const ACTIVE_ROWS = 26;
const SIGHT = 14; // tiles
const LURK_SIGHT = 6;
const LURK_WINDUP = 21;
const LURK_REST = 60;
export const MIMIC_WAKES = 3.4; // tiles; nearer than this and the teeth come out
const MIMIC_WINDUP = 16;
const MIMIC_CHASE = seconds(5);
const PULL = 230; // units per tick into a black hole
export const WORM_PARTS = 5; // behind the head
const WORM_GAP = 720; // units between them

/** Everyone a bug could be after. */
const visible = (p) => p.st === ALIVE && p.inv === 0 && p.clk === 0;

/** Bugs run from these. */
const mighty = (p) => p.pow > 0 || p.big > 0;

export const slowed = (world) => world.tick < world.slow;

const isDecoy = (t) => t.k === DECOY;

function nearestTarget(world, b) {
  let best = null;
  let bestDist = SIGHT * UNIT;
  const consider = (e, d) => {
    if (d >= bestDist) return;
    best = e;
    bestDist = d;
  };
  for (const p of world.players) if (visible(p)) consider(p, distance(p, b));
  // A hologram is twice as interesting as the real thing.
  for (const t of world.things) if (isDecoy(t)) consider(t, distance(t, b) / 2);
  return best;
}

function bugOptions(maze, b, x, y) {
  const options = [];
  for (let d = 0; d < 4; d++) {
    if (b.d !== NONE && d === opposite(b.d)) continue;
    if (maze.canGo(x, y, d)) options.push(d);
  }
  if (!options.length && b.d !== NONE) options.push(opposite(b.d));
  return options;
}

function pickBugDir(world, b, target, x, y) {
  const options = bugOptions(world.maze, b, x, y);
  if (options.length <= 1) return options.length ? options[0] : NONE;
  const roll = hash(world.maze.seed, b.id, x, y, world.tick >> 4);
  const random = options[roll % options.length];

  const steer = (sign) => {
    let best = options[0];
    let bestScore = Infinity;
    for (const d of options) {
      const next = { x: mod(x + DX[d], W) * UNIT, y: (y + DY[d]) * UNIT };
      const score = sign * distance(next, target);
      if (score < bestScore) {
        best = d;
        bestScore = score;
      }
    }
    return best;
  };

  if (target && mighty(target)) return steer(-1);
  switch (b.k) {
    case MIMIC:
      return target ? steer(1) : random;
    case HUNTER: {
      // Hunters lose the scent now and then, which gives the prey a breather.
      const distracted = (world.tick + b.id * 97) % 540 < 130;
      return target && !distracted ? steer(1) : random;
    }
    case DROPPER: {
      if (options.includes(DOWN)) return DOWN;
      const sideways = options.filter((d) => d !== UP);
      return sideways.length ? sideways[roll % sideways.length] : random;
    }
    default:
      return random;
  }
}

/** Direction of a target in clear line of sight along a corridor, or NONE. */
function lineOfSight(world, b) {
  const x0 = b.x / UNIT;
  const y0 = b.y / UNIT;
  const targets = [
    ...world.players.filter((p) => visible(p) && p.air === 0),
    ...world.things.filter(isDecoy),
  ];
  for (let d = 0; d < 4; d++) {
    let x = x0;
    let y = y0;
    for (let i = 0; i < LURK_SIGHT && world.maze.canGo(x, y, d); i++) {
      x = mod(x + DX[d], W);
      y += DY[d];
      if (targets.some((t) => tileX(t) === x && tileY(t) === y)) return d;
    }
  }
  return NONE;
}

function stepLurker(world, b, speed) {
  if (b.d !== NONE) {
    travel(b, speed, (x, y) => {
      if (world.maze.canGo(x, y, b.d)) return b.d;
      b.z = -LURK_REST;
      return NONE;
    });
  } else if (b.z < 0) {
    b.z++;
  } else if (b.z > 0) {
    if (--b.z === 0) b.d = b.w;
  } else {
    const dir = lineOfSight(world, b);
    if (dir !== NONE) {
      b.w = dir;
      b.z = LURK_WINDUP;
    }
  }
}

/** The junction a crawler jumps to next: usually the one nearest its target. */
function pickHop(world, b, target) {
  const x = b.x / UNIT;
  const y = b.y / UNIT;
  const spots = [];
  for (const dx of [-PITCH, 0, PITCH]) {
    for (const dy of [-PITCH, 0, PITCH]) {
      if ((dx || dy) && world.maze.isOpen(x + dx, y + dy)) spots.push(tileIndex(x + dx, y + dy));
    }
  }
  if (!spots.length) return tileIndex(x, y);
  const roll = hash(world.maze.seed, b.id, x, y, world.tick);
  if (!target || roll % 4 === 0) return spots[(roll >>> 3) % spots.length];
  const sign = mighty(target) ? -1 : 1;
  const score = (i) => sign * distance(tileAt(i), target);
  return spots.reduce((best, i) => (score(i) < score(best) ? i : best));
}

/** Crawlers ignore walls: mark a spot (z > 0), then jump to it (z < 0). */
function stepCrawler(world, b) {
  if (b.z > 0) {
    if (--b.z === 0) b.z = -HOP_TICKS;
  } else if (b.z < 0) {
    const to = tileAt(b.w);
    glide(b, to.x, to.y, -b.z);
    b.z++;
  } else {
    b.w = pickHop(world, b, nearestTarget(world, b));
    b.z = HOP_WAIT;
  }
}

/** Mimics sit still until someone comes close, then give chase for a while. */
function stepMimic(world, b, speed) {
  if (b.z > 0) {
    if (--b.z === 0) b.z = -MIMIC_CHASE;
  } else if (b.z < 0 || b.d !== NONE) {
    const target = nearestTarget(world, b);
    if (b.z < 0) b.z++;
    travel(b, speed, (x, y) => (b.z === 0 ? NONE : pickBugDir(world, b, target, x, y)));
  } else {
    const target = nearestTarget(world, b);
    if (target && !mighty(target) && distance(target, b) < MIMIC_WAKES * UNIT) b.z = MIMIC_WINDUP;
  }
}

/** Dragged over the walls into a black hole. There is no way back out. */
function fallInto(hole, b) {
  const left = Math.hypot(wrapDelta(b.x, hole.x), hole.y - b.y);
  glide(b, hole.x, hole.y, Math.max(1, Math.ceil(left / PULL)));
  if (b.k === WORM) b.t = [];
}

/** The black hole that has hold of a bug, if any. */
export const holeAround = (world, b) =>
  world.things.find((t) => t.k === HOLE && distance(t, b) < HOLE_REACH * UNIT);

/** Where a worm's body is: evenly spaced along the path its head has taken. */
export function wormBody(b) {
  const parts = [];
  let { x, y } = b;
  let need = WORM_GAP;
  for (const index of b.t) {
    const to = tileAt(index);
    let left = distance({ x, y }, to);
    for (; left >= need; left -= need, need = WORM_GAP) {
      x = mod(x + Math.sign(wrapDelta(x, to.x)) * need, WU);
      y += Math.sign(to.y - y) * need;
      parts.push({ x, y });
      if (parts.length === WORM_PARTS) return parts;
    }
    need -= left;
    ({ x, y } = to);
  }
  return parts;
}

/** Every bit of someone that can be hit: worms are longer than most. */
export const bodyOf = (e) => (e.k === WORM ? [e, ...wormBody(e)] : [e]);

/** Crawlers pass over anything while they jump. */
export const aloft = (b) => b.k === CRAWLER && b.z < -3;

/** Is any part of this bug within `reach` of a spot? A bug in the air is not. */
export function bugNear(b, spot, reach) {
  if (aloft(b)) return false;
  return bodyOf(b).some((part) => distance(part, spot) < reach);
}

export function stepBug(world, b) {
  const near = world.players.some(
    (p) => p.st !== OUT && Math.abs(p.y - b.y) < ACTIVE_ROWS * UNIT,
  );
  if (!near) return;
  const hole = holeAround(world, b);
  if (hole) {
    fallInto(hole, b);
    return;
  }
  if (b.nap > 0) b.nap--;
  else if (b.jig > 0) b.jig--;
  else if (!dropAt(world, b.y)) moveBug(world, b);
}

function moveBug(world, b) {
  const slow = slowed(world);
  // In bullet time, whatever a bug is waiting for takes three times as long.
  const waits = slow && world.tick % 3 !== 0;
  if (b.k === CRAWLER) {
    if (!waits || b.z < 0) stepCrawler(world, b);
    return;
  }
  const faster = 1 + Math.min(0.22, b.y / UNIT / 1200);
  const speed = Math.round(BUG_SPEED[b.k] * faster * (slow ? SLOWED : 1));
  if (b.k === LURKER) {
    if (!waits || b.d !== NONE) stepLurker(world, b, speed);
    return;
  }
  if (b.k === MIMIC) {
    stepMimic(world, b, speed);
    return;
  }
  const target = nearestTarget(world, b);
  const fleeing = target && mighty(target);
  travel(b, fleeing ? Math.min(speed, FLEE_SPEED) : speed, (x, y) => {
    if (b.k === WORM) b.t = [tileIndex(x, y), ...b.t].slice(0, WORM_PARTS);
    return pickBugDir(world, b, target, x, y);
  });
}

/**
 * Advance everyone by one tick. `world` needs maze, players, bugs, things, tick,
 * start, event, slow and glitch.
 */
export function stepActors(world) {
  if (world.tick <= world.start) return;
  for (const p of world.players) stepPlayer(world, p);
  for (const b of world.bugs) stepBug(world, b);
}
