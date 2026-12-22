// Movement for players and bugs. The server runs this as the truth; the client
// runs the very same code to predict ahead of the latest snapshot.
import {
  UNIT, W, WU, NONE, UP, DOWN, DX, DY, opposite, ALIVE, OUT,
  PLAYER_SPEED, POWER_SPEED, LATE_TURN, HUNTER, DROPPER, LURKER, DRIFTER,
} from './constants.js';
import { hash } from './rng.js';

const mod = (n, m) => ((n % m) + m) % m;

export const tileX = (e) => mod(Math.round(e.x / UNIT), W);
export const tileY = (e) => Math.round(e.y / UNIT);

/** Shortest signed horizontal offset from a to b, allowing for wrap-around. */
export function wrapDelta(a, b, width = WU) {
  let d = mod(b - a, width);
  if (d > width / 2) d -= width;
  return d;
}

export function distance(a, b) {
  return Math.abs(wrapDelta(a.x, b.x)) + Math.abs(a.y - b.y);
}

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
    if (e.d === NONE) return;
    const step = Math.min(units, toNextCentre(e));
    shift(e, e.d, step);
    units -= step;
  }
}

export function playerSpeed(p) {
  if (p.frz > 0) return 0;
  return p.pow > 0 ? POWER_SPEED : PLAYER_SPEED;
}

export function stepPlayer(maze, p) {
  if (p.st !== ALIVE) return;
  const speed = playerSpeed(p);
  if (p.pow > 0) p.pow--;
  if (p.frz > 0) p.frz--;
  if (p.inv > 0) p.inv--;
  if (speed === 0) return;

  if (p.d !== NONE && p.w !== NONE && p.w !== p.d && !atCentre(p)) {
    if (p.w === opposite(p.d)) {
      p.d = p.w;
    } else {
      const past = UNIT - toNextCentre(p);
      if (past <= LATE_TURN) {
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
    if (maze.canGo(x, y, p.w)) return p.w;
    return maze.canGo(x, y, p.d) ? p.d : NONE;
  });
}

const BUG_SPEED = { [HUNTER]: 180, [DROPPER]: 165, [LURKER]: 290, [DRIFTER]: 150 };
const FLEE_SPEED = 130;
const ACTIVE_ROWS = 26;
const SIGHT = 14; // tiles
const LURK_SIGHT = 6;
const LURK_WINDUP = 14;
const LURK_REST = 45;

function nearestTarget(players, b) {
  let best = null;
  let bestDist = SIGHT * UNIT;
  for (const p of players) {
    if (p.st !== ALIVE || p.inv > 0) continue;
    const d = distance(p, b);
    if (d < bestDist) {
      best = p;
      bestDist = d;
    }
  }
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

  if (target && target.pow > 0) return steer(-1);
  switch (b.k) {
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

/** Direction of a player in clear line of sight along a corridor, or NONE. */
function lineOfSight(world, b) {
  const x0 = b.x / UNIT;
  const y0 = b.y / UNIT;
  for (let d = 0; d < 4; d++) {
    let x = x0;
    let y = y0;
    for (let i = 0; i < LURK_SIGHT && world.maze.canGo(x, y, d); i++) {
      x = mod(x + DX[d], W);
      y += DY[d];
      for (const p of world.players) {
        if (p.st === ALIVE && p.inv === 0 && tileX(p) === x && tileY(p) === y) return d;
      }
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

export function stepBug(world, b) {
  const near = world.players.some(
    (p) => p.st !== OUT && Math.abs(p.y - b.y) < ACTIVE_ROWS * UNIT,
  );
  if (!near) return;
  const faster = 1 + Math.min(0.22, b.y / UNIT / 1200);
  const speed = Math.round(BUG_SPEED[b.k] * faster);
  if (b.k === LURKER) {
    stepLurker(world, b, speed);
    return;
  }
  const target = nearestTarget(world.players, b);
  const fleeing = target && target.pow > 0;
  travel(b, fleeing ? FLEE_SPEED : speed, (x, y) => pickBugDir(world, b, target, x, y));
}

/** Advance everyone by one tick. `world` needs maze, players, bugs, tick, start. */
export function stepActors(world) {
  if (world.tick <= world.start) return;
  for (const p of world.players) stepPlayer(world.maze, p);
  for (const b of world.bugs) stepBug(world, b);
}
