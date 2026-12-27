// What the special keys do.
import {
  UNIT, W, DX, DY, ALIVE, BUBBLED, DECOY, TRAP, TURBO_TICKS, SHIELD_TICKS, GIANT_TICKS, TRAIL_TICKS,
  ORBIT_TICKS, SLOW_TICKS, seconds,
} from './constants.js';
import {
  DEL, ESC, SHIFT, TAB, UNDO, INS, BREAK, ALL, PAUSE, CAPS, CTRL, ALT, END, HOME, LINK, MOUSE,
} from './items.js';
import {
  bodyOf, distance, startLeap, tileIndex, tileX, tileY,
} from './actors.js';
import { leave } from './things.js';

const RAY_TILES = 16;
const GRAB_TILES = 7;
const SIGHT = 16; // rows either way that Snap covers
const FIRST_SPARK = 8; // tiles the lightning can jump, first from you
const NEXT_SPARK = 6; // and then from bug to bug
const SPARKS = 6;
const SWAP_GRACE = seconds(1);
export const DAZE_TICKS = seconds(4);

/** On the ground, awake and in one piece: able to press things. */
export const able = (p) => p.st === ALIVE && p.frz === 0 && p.air === 0;

/**
 * Keys that only change their owner. The browser runs this too, so your own
 * leaps and sprints begin the moment you press the button.
 */
export function selfPower(maze, p) {
  if (!p.item || !able(p)) return false;
  switch (p.item) {
    case ESC: startLeap(maze, p); break;
    case SHIFT: p.tur = TURBO_TICKS; break;
    case UNDO: p.shd = SHIELD_TICKS; break;
    case CAPS: p.big = GIANT_TICKS; break;
    case CTRL: p.trl = TRAIL_TICKS; break;
    case MOUSE: p.orb = ORBIT_TICKS; break;
    default: return false;
  }
  p.item = 0;
  return true;
}

/** How far a ray fired this way would reach, and a test for what it would hit. */
export function aimRay(world, p, dir = p.f) {
  let x = tileX(p);
  let y = tileY(p);
  let length = 0;
  while (length < RAY_TILES && world.maze.canGo(x, y, dir)) {
    if (x + DX[dir] < 0 || x + DX[dir] >= W) break; // stops at a tunnel mouth
    x += DX[dir];
    y += DY[dir];
    length++;
  }
  return { length, hits: ahead(p, dir, length, 0.7) };
}

/** Is something in the box that stretches out in front of a player? */
export function ahead(p, dir, length, halfWidth) {
  return (e) => {
    const dx = e.x - p.x;
    const dy = e.y - p.y;
    const along = dx * DX[dir] + dy * DY[dir];
    const across = Math.abs(dx * DY[dir]) + Math.abs(dy * DX[dir]);
    return along > -UNIT / 2 && along < (length + 0.6) * UNIT && across < halfWidth * UNIT;
  };
}

const struck = (world, hits) => world.bugs.filter((b) => !b.dead && bodyOf(b).some(hits));

function fireRay(world, p) {
  const { length, hits } = aimRay(world, p);
  world.events.push(['ray', p.id, p.x, p.y, p.f, length]);
  for (const b of struck(world, hits)) world.squash(p, b, 150);
  for (const q of world.rivals(p)) {
    if (!world.exposed(q) || !hits(q)) continue;
    p.score += 500;
    world.hurt(q, 'ray', p.id);
  }
  return true;
}

/** Trade places with the leader. */
function swap(world, p) {
  const [leader] = world.rivals(p)
    .filter((q) => q.st === ALIVE && q.air === 0 && q.y > p.y)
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
  for (const q of world.rivals(p)) if (q.st === ALIVE) q.daze = DAZE_TICKS;
  world.events.push(['popups', p.id]);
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

function bulletTime(world) {
  world.slow = world.tick + SLOW_TICKS;
  return true;
}

const inSight = (world, p) =>
  world.bugs.filter((b) => !b.dead && Math.abs(b.y - p.y) < SIGHT * UNIT);

function snap(world, p) {
  const bugs = inSight(world, p);
  if (!bugs.length) return false;
  world.events.push(['snap', p.id]);
  const fate = new Map(bugs.map((b) => [b, world.random()]));
  bugs.sort((a, b) => fate.get(a) - fate.get(b));
  for (const b of bugs.slice(0, Math.ceil(bugs.length / 2))) world.squash(p, b, 80);
  return true;
}

function assemble(world, p) {
  const team = world.mates(p).filter((q) => q.st === ALIVE || q.st === BUBBLED);
  for (const q of team) world.bring(q, p);
  return team.length > 0;
}

/** The way lightning would take: always on to whatever is nearest. */
function sparkPath(world, p) {
  const left = new Set([
    ...world.bugs.filter((b) => !b.dead),
    ...world.rivals(p).filter((q) => world.exposed(q)),
  ]);
  const path = [];
  let from = p;
  while (path.length < SPARKS) {
    let next = null;
    let nearest = (path.length ? NEXT_SPARK : FIRST_SPARK) * UNIT;
    for (const e of left) {
      if (distance(from, e) >= nearest) continue;
      next = e;
      nearest = distance(from, e);
    }
    if (!next) break;
    left.delete(next);
    path.push(next);
    from = next;
  }
  return path;
}

function lightning(world, p) {
  const path = sparkPath(world, p);
  if (!path.length) return false;
  world.events.push(['chain', p.id, ...[p, ...path].flatMap(({ x, y }) => [x, y])]);
  for (const e of path) {
    if (e.k === undefined) world.stun(e, p, 'chain');
    else world.squash(p, e, 150);
  }
  return true;
}

const put = (kind) => (world, p) => {
  leave(world, kind, p);
  return true;
};

const EFFECTS = {
  [DEL]: fireRay, [TAB]: swap, [INS]: popUps, [BREAK]: put(TRAP), [ALL]: grabAll, [PAUSE]: bulletTime,
  [ALT]: put(DECOY), [END]: snap, [HOME]: assemble, [LINK]: lightning,
};

/** Press the held key. One with nothing to act on stays in hand. */
export function usePower(world, p) {
  p.use = false;
  if (!p.item || !able(p)) return;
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

/** Is a bug about to get this player? */
export const scared = (world, p) =>
  p.pow === 0 && p.big === 0 && p.inv === 0 && p.clk === 0
  && world.bugs.some((b) => b.nap === 0 && b.jig === 0 && distance(p, b) < 3 * UNIT);

/** Should a bot press its key now? */
export function wantsPower(world, p) {
  const held = world.tick - p.held;
  if (held < seconds(1.2) || !p.item || !able(p)) return false;
  const margin = (p.y - world.glitch) / UNIT;
  const rivals = world.rivals(p).filter((q) => q.st === ALIVE);
  const crowd = inSight(world, p).filter((b) => distance(p, b) < 7 * UNIT).length;
  switch (p.item) {
    case DEL: {
      const { hits } = aimRay(world, p);
      return struck(world, hits).length > 0 || rivals.some((q) => world.exposed(q) && hits(q));
    }
    case ESC: return scared(world, p) || margin < 7;
    case SHIFT: return margin < 10 || p.pow > seconds(2) || held > seconds(8);
    case TAB: return rivals.some((q) => q.y - p.y > 9 * UNIT);
    case UNDO: return scared(world, p) || margin < 7 || held > seconds(6);
    case INS: return held > seconds(3);
    case BREAK: return rivals.some((q) => q.y <= p.y && distance(p, q) < 6 * UNIT) || held > seconds(7);
    case ALL: return dotsNear(world, p).length > 15 || held > seconds(6);
    case PAUSE: return margin < 7 || crowd >= 3 || held > seconds(8);
    case CAPS: case MOUSE: return scared(world, p) || crowd >= 3;
    case CTRL: return crowd >= 2 || held > seconds(6);
    case ALT: return scared(world, p) || crowd >= 2;
    case END: return inSight(world, p).length >= 6 || held > seconds(6);
    case HOME: return world.mates(p).some((q) => q.st === BUBBLED) || held > seconds(12);
    case LINK: return scared(world, p) || sparkPath(world, p).length >= 3;
  }
  return false;
}
