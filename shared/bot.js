// Bot brain: flood-fill the nearby maze, discard tiles a threat reaches first,
// and head for the most rewarding tile that is left.
import {
  UNIT, W, DX, DY, NONE, UP, ALIVE, PULSE_COST, LURKER, WORM, CRAWLER, PULSE_RADIUS,
} from './constants.js';
import { distance, tileAt, tileX, tileY, wormBody } from './actors.js';
import { wantsPower } from './powers.js';
import { hash } from './rng.js';

const BELOW = 8;
const ABOVE = 14;
const ROWS = BELOW + ABOVE + 1;
const FAR = 99;

// This is most of what a busy server does, so every search works in the same memory.
const queue = [];
const danger = new Int16Array(W * ROWS); // steps the nearest threat needs to get here
const reach = new Int16Array(W * ROWS); // steps the bot itself needs
const first = new Int8Array(W * ROWS); // the way it sets off to get here
const loot = new Float32Array(W * ROWS); // what it picks up along the way

const wrap = (x) => (x + W) % W;

/** Fill `dist` with the steps from the nearest source, up to `limit`. */
function flood(dist, maze, y0, sources, limit, visit) {
  dist.fill(FAR);
  let end = 0;
  for (const [x, y, d] of sources) {
    const i = (y - y0) * W + x;
    if (y < y0 || y >= y0 + ROWS || dist[i] <= d) continue;
    dist[i] = d;
    queue[end++] = i;
  }
  for (let head = 0; head < end; head++) {
    const i = queue[head];
    const d = dist[i];
    if (d >= limit) continue;
    const x = i % W;
    const y = y0 + (i - x) / W;
    const exits = maze.exits(x, y);
    for (let dir = 0; dir < 4; dir++) {
      if (!(exits & (1 << dir))) continue;
      const nx = wrap(x + DX[dir]);
      const ny = y + DY[dir];
      if (ny < y0 || ny >= y0 + ROWS) continue;
      const j = (ny - y0) * W + nx;
      if (dist[j] <= d + 1) continue;
      if (visit && !visit(nx, ny, j, d + 1, dir, i)) continue;
      dist[j] = d + 1;
      queue[end++] = j;
    }
  }
}

function threats(world, me, y0) {
  const sources = [];
  for (const b of world.bugs) {
    const x = tileX(b);
    const y = tileY(b);
    if (y < y0 || y >= y0 + ROWS) continue;
    sources.push([x, y, 0]);
    if (b.k === WORM) for (const part of wormBody(b)) sources.push([tileX(part), tileY(part), 0]);
    if (b.k === CRAWLER) {
      const next = tileAt(b.w);
      if (b.z !== 0) sources.push([tileX(next), tileY(next), 0]);
    }
    if (b.k !== LURKER) continue;
    // Treat every tile a lurker can see as nearly on top of it.
    for (let d = 0; d < 4; d++) {
      let lx = x;
      let ly = y;
      for (let i = 0; i < 6 && world.maze.canGo(lx, ly, d); i++) {
        lx = wrap(lx + DX[d]);
        ly += DY[d];
        sources.push([lx, ly, 1 + (i >> 1)]);
      }
    }
  }
  for (const p of world.players) {
    if (p !== me && p.st === ALIVE && p.pow > 0) sources.push([tileX(p), tileY(p), 0]);
  }
  return sources;
}

function chooseDir(world, me) {
  const { maze } = world;
  const x = tileX(me);
  const y = tileY(me);
  const y0 = y - BELOW;
  const powered = me.pow > 25;
  if (powered || me.inv > 25) danger.fill(FAR);
  else flood(danger, maze, y0, threats(world, me, y0), 12);

  const prey = powered ? new Map() : null;
  if (powered) {
    for (const b of world.bugs) prey.set((tileY(b) - y0) * W + tileX(b), 14);
    for (const p of world.players) {
      if (p !== me && p.st === ALIVE && p.pow === 0 && p.inv === 0) {
        prey.set((tileY(p) - y0) * W + tileX(p), 18);
      }
    }
  }

  // Climb hard when the glitch is close; stroll and graze when it is far.
  const margin = me.y / UNIT - world.glitch / UNIT;
  const climb = margin < 12 ? 4 : margin < 20 ? 1.6 : margin < 32 ? 0.7 : 0.1;

  const start = (y - y0) * W + x;
  first.fill(NONE);
  loot.fill(0);
  let best = NONE;
  let bestValue = -Infinity;
  flood(reach, maze, y0, [[x, y, 0]], 18, (nx, ny, j, d, dir, from) => {
    if (danger[j] <= d * 0.8 + 1.5) return false;
    if (ny * UNIT < world.glitch + 2 * UNIT) return false;
    first[j] = from === start ? dir : first[from];
    let gain = loot[from] + (prey?.get(j) || 0);
    if (maze.hasDot(nx, ny)) gain += world.eaten.has(ny * W + nx) ? 0 : 1;
    else if (maze.hasPower(nx, ny)) gain += world.eaten.has(ny * W + nx) ? 0 : 12;
    else if (maze.hasKey(nx, ny)) gain += world.eaten.has(ny * W + nx) ? 0 : me.item ? 1 : 9;
    else if (maze.hasPad(nx, ny)) gain += margin < 16 ? 10 : 3;
    loot[j] = gain;
    let value = loot[j] + (ny - y) * climb - d * 0.45;
    if (first[j] === me.d) value += 1.5; // avoid dithering
    if (value > bestValue) {
      bestValue = value;
      best = first[j];
    }
    return true;
  });
  if (best !== NONE) return best;

  // Cornered: take whichever step keeps the threat furthest away.
  let furthest = -1;
  for (let d = 0; d < 4; d++) {
    if (!maze.canGo(x, y, d)) continue;
    const j = (y + DY[d] - y0) * W + wrap(x + DX[d]);
    const room = danger[j] + (d === UP ? 0.5 : 0);
    if (room > furthest) {
      furthest = room;
      best = d;
    }
  }
  return best;
}

function wantsPulse(world, me) {
  if (me.charge < PULSE_COST) return false;
  if (me.pow === 0 && me.inv === 0 && world.bugs.some((b) => distance(me, b) < 2.2 * UNIT)) return true;
  const near = world.players.filter(
    (p) => p !== me && p.st === ALIVE && p.pow === 0 && p.inv === 0
      && distance(me, p) < (PULSE_RADIUS - 1) * UNIT && p.y - world.glitch < 6 * UNIT,
  );
  return near.length > 0;
}

export function thinkBot(world, me) {
  if (me.st !== ALIVE) return;
  // Each bot has its own reaction time, so they are beatable and don't move in step.
  const reaction = 4 + (hash(me.id, world.maze.seed) % 5);
  if ((world.tick + me.id) % reaction !== 0) return;
  me.w = chooseDir(world, me);
  // Pop-ups in the face make for some poor decisions.
  const roll = hash(world.tick, me.id);
  if (me.daze > 0 && roll % 5 < 2) me.w = (roll >>> 4) % 4;
  if (wantsPulse(world, me)) me.pulse = true;
  if (wantsPower(world, me)) me.use = true;
}
