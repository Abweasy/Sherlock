// What the special keys do.
import {
  UNIT, W, DX, DY, ALIVE, TURBO_TICKS, SHIELD_TICKS, seconds,
} from './constants.js';
import { DEL, ESC, SHIFT, TAB, UNDO, INS, BREAK, ALL } from './items.js';
import { distance, startLeap, tileIndex, tileX, tileY, wormBody } from './actors.js';

const RAY_TILES = 16;
const GRAB_TILES = 7;
const MAX_TRAPS = 24;
const SWAP_GRACE = seconds(1);
export const DAZE_TICKS = seconds(4);

const canUse = (p) => p.item > 0 && p.st === ALIVE && p.frz === 0 && p.air === 0;

/**
 * Keys that only change their owner. The browser runs this too, so your own
 * leaps and sprints begin the moment you press the button.
 */
export function selfPower(maze, p) {
  if (!canUse(p)) return false;
  switch (p.item) {
    case ESC: startLeap(maze, p); break;
    case SHIFT: p.tur = TURBO_TICKS; break;
    case UNDO: p.shd = SHIELD_TICKS; break;
    default: return false;
  }
  p.item = 0;
  return true;
}

/** How far a ray fired now would reach, and what it would hit. */
export function aimRay(world, p) {
  let x = tileX(p);
  let y = tileY(p);
  let length = 0;
  while (length < RAY_TILES && world.maze.canGo(x, y, p.f)) {
    if (x + DX[p.f] < 0 || x + DX[p.f] >= W) break; // stops at a tunnel mouth
    x += DX[p.f];
    y += DY[p.f];
    length++;
  }
  const inLine = (e) => {
    const dx = e.x - p.x;
    const dy = e.y - p.y;
    const along = dx * DX[p.f] + dy * DY[p.f];
    const across = Math.abs(dx * DY[p.f]) + Math.abs(dy * DX[p.f]);
    return along > -UNIT / 2 && along < (length + 0.6) * UNIT && across < 0.7 * UNIT;
  };
  return {
    length,
    bugs: world.bugs.filter((b) => !b.dead && (inLine(b) || (b.t && wormBody(b).some(inLine)))),
    rivals: world.players.filter((q) => q !== p && world.exposed(q) && inLine(q)),
  };
}

function fireRay(world, p) {
  const { length, bugs, rivals } = aimRay(world, p);
  world.events.push(['ray', p.id, p.x, p.y, p.f, length]);
  for (const b of bugs) world.squash(p, b, 150);
  for (const q of rivals) {
    p.score += 500;
    world.hurt(q, 'ray', p.id);
  }
  return true;
}

/** Trade places with the leader. */
function swap(world, p) {
  const [leader] = world.players
    .filter((q) => q !== p && q.st === ALIVE && q.air === 0 && q.y > p.y)
    .sort((a, b) => b.y - a.y);
  if (!leader) return false;
  for (const key of ['x', 'y', 'd']) [p[key], leader[key]] = [leader[key], p[key]];
  for (const q of [p, leader]) q.inv = Math.max(q.inv, SWAP_GRACE);
  p.stats.rivals++;
  world.events.push(['swap', p.id, leader.id]);
  return true;
}

/** People get the windows drawn over their screen; bots just get confused. */
function popUps(world, p) {
  for (const q of world.players) if (q !== p && q.st === ALIVE) q.daze = DAZE_TICKS;
  world.events.push(['popups', p.id]);
  return true;
}

function setTrap(world, p) {
  world.traps.push({ id: world.nextTrapId++, x: p.x, y: p.y, by: p.id });
  if (world.traps.length > MAX_TRAPS) world.traps.shift();
  return true;
}

function dotsNear(world, p) {
  const found = [];
  const x0 = tileX(p);
  const y0 = tileY(p);
  for (let dy = -GRAB_TILES; dy <= GRAB_TILES; dy++) {
    const reach = GRAB_TILES - Math.abs(dy);
    for (let x = Math.max(0, x0 - reach); x <= Math.min(W - 1, x0 + reach); x++) {
      const index = tileIndex(x, y0 + dy);
      if (world.maze.hasDot(x, y0 + dy) && !world.eaten.has(index)) found.push(index);
    }
  }
  return found;
}

function grabAll(world, p) {
  const found = dotsNear(world, p);
  if (!found.length) return false;
  world.events.push(['grab', p.id, found.length]);
  for (const index of found) world.eat(p, index);
  return true;
}

const EFFECTS = {
  [DEL]: fireRay, [TAB]: swap, [INS]: popUps, [BREAK]: setTrap, [ALL]: grabAll,
};

/** Press the held key. One with nothing to act on stays in hand. */
export function usePower(world, p) {
  p.use = false;
  if (!canUse(p)) return;
  const { item } = p;
  if (!selfPower(world.maze, p)) {
    // Empty the hand first: grabbing dots may earn a new key at once.
    p.item = 0;
    if (!EFFECTS[item](world, p)) {
      p.item = item;
      world.events.push(['nope', p.id]);
      return;
    }
  }
  p.stats.keys++;
  world.events.push(['use', p.id, item]);
}

/** Should a bot press its key now? */
export function wantsPower(world, p) {
  const held = world.tick - p.held;
  if (held < seconds(1.2) || !canUse(p)) return false;
  const margin = (p.y - world.glitch) / UNIT;
  const rivals = world.players.filter((q) => q !== p && q.st === ALIVE);
  const scared = p.pow === 0 && p.inv === 0 && world.bugs.some((b) => distance(p, b) < 3 * UNIT);
  switch (p.item) {
    case DEL: {
      const { bugs, rivals: hit } = aimRay(world, p);
      return bugs.length + hit.length > 0;
    }
    case ESC: return scared || margin < 9;
    case SHIFT: return margin < 14 || p.pow > seconds(2) || held > seconds(8);
    case TAB: return rivals.some((q) => q.y - p.y > 9 * UNIT);
    case UNDO: return scared || margin < 8 || held > seconds(6);
    case INS: return held > seconds(3);
    case BREAK: return rivals.some((q) => q.y <= p.y && distance(p, q) < 6 * UNIT) || held > seconds(7);
    case ALL: return dotsNear(world, p).length > 15 || held > seconds(6);
  }
  return false;
}
