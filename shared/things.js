// Things left lying in the maze: traps, holograms, black holes and lit crates,
// and the glowing trails some people leave behind them.
import {
  UNIT, TRAP, DECOY, HOLE, FUSE, DECOY_TICKS, HOLE_TICKS, HOLE_REACH, FUSE_TICKS, EMBER_TICKS, seconds,
} from './constants.js';
import {
  aloft, bodyOf, bugNear, distance, tileIndex, tileX, tileY,
} from './actors.js';

const MOST = 40;
const TRAP_REACH = 0.6; // tiles
const TRAP_TICKS = seconds(2);
export const BANG_REACH = 3.2;
const SWALLOW = 0.4;
const LASTS = { [DECOY]: DECOY_TICKS, [HOLE]: HOLE_TICKS, [FUSE]: FUSE_TICKS };

/** Put something down. `t` counts the ticks it has left; traps wait for ever. */
export function leave(world, k, owner, at = owner) {
  world.things.push({ id: world.nextThingId++, k, x: at.x, y: at.y, by: owner.id, t: LASTS[k] ?? 0 });
  if (world.things.length > MOST) world.things.shift();
}

/** Returns whether anything ran into it. */
function spring(world, trap, owner) {
  const bug = world.bugs.find((b) => !b.dead && bugNear(b, trap, TRAP_REACH * UNIT));
  if (bug) {
    world.squash(owner, bug, 150);
    return true;
  }
  const victim = world.rivals(owner).find((q) => world.exposed(q) && distance(q, trap) < TRAP_REACH * UNIT);
  if (victim) world.stun(victim, owner, 'trap', TRAP_TICKS);
  return !!victim;
}

function bang(world, thing, owner) {
  const caught = (e) => distance(thing, e) < BANG_REACH * UNIT;
  world.events.push(['bang', thing.x, thing.y, BANG_REACH * UNIT, thing.k]);
  world.strike(owner, caught, 150, 'bang');
  if (thing.k !== FUSE) return;
  // A crate doesn't care who lit it.
  for (const p of world.players) if (world.exposed(p) && caught(p)) world.stun(p, null, 'bang');
}

function swallow(world, hole, owner, reach) {
  for (const b of world.bugs) {
    if (!b.dead && distance(hole, b) < reach * UNIT) world.squash(owner, b, 120);
  }
}

export function stepThings(world) {
  world.things = world.things.filter((thing) => {
    const owner = world.player(thing.by);
    let done = thing.y < world.glitch;
    if (thing.k === TRAP) return !done && !spring(world, thing, owner);
    if (--thing.t <= 0) done = true;
    if (thing.k === HOLE) swallow(world, thing, owner, done ? HOLE_REACH : SWALLOW);
    else if (done) bang(world, thing, owner);
    return !done;
  });
}

const under = (e) => tileIndex(tileX(e), tileY(e));

/** Leave a bit of light trail on the tile a player is on. */
export function layTrail(world, p) {
  const index = under(p);
  const old = world.embers.get(index);
  const until = world.tick + EMBER_TICKS;
  if (old?.by === p.id && old.until > until - seconds(0.5)) return;
  world.embers.delete(index); // so that the oldest always come first
  world.embers.set(index, { by: p.id, until });
  world.events.push(['ember', p.id, index]);
}

export function stepTrails(world) {
  const { embers } = world;
  for (const [index, { until }] of embers) {
    if (until > world.tick) break;
    embers.delete(index);
  }
  if (!embers.size) return;
  for (const b of world.bugs) {
    if (b.dead || aloft(b)) continue;
    const hit = bodyOf(b).map((part) => embers.get(under(part))).find(Boolean);
    if (hit) world.squash(world.player(hit.by), b, 150);
  }
  for (const p of world.players) {
    const hit = embers.get(under(p));
    if (!hit || !world.exposed(p) || !world.rivals(p).some((q) => q.id === hit.by)) continue;
    embers.delete(under(p));
    world.stun(p, world.player(hit.by), 'trail');
  }
}
