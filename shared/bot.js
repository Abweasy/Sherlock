// Bot brain: flood-fill the nearby maze, discard tiles a threat reaches first,
// and head for the most rewarding tile that is left.
import {
  UNIT, W, DX, DY, NONE, UP, ALIVE, BUBBLED, LURKER, CRAWLER, FUSE,
} from './constants.js';
import {
  bodyOf, dancing, tileAt, tileX, tileY,
} from './actors.js';
import {
  DOT, POWER, KEY, PAD, BOOST, CRATE, HEART,
} from './maze.js';
import { wantsMove } from './moves.js';
import { wantsPower } from './powers.js';
import { hash } from './rng.js';

const BELOW = 8;
const ABOVE = 14;
const ROWS = BELOW + ABOVE + 1;
const FAR = 99;
const BLAST = 3; // steps to keep from a lit crate
const APART = 6; // rows from a teammate before a bot starts to worry
const EATEN = DOT | POWER | KEY | CRATE | HEART; // gone once someone has been there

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
  for (const t of world.things) if (t.k === FUSE) sources.push([tileX(t), tileY(t), -BLAST]);
  for (const b of world.bugs) {
    const x = tileX(b);
    const y = tileY(b);
    if (y < y0 || y >= y0 + ROWS || b.nap > 0 || dancing(world, b)) continue;
    for (const part of bodyOf(b)) sources.push([tileX(part), tileY(part), 0]);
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
  for (const p of world.rivals(me)) {
    if (p.st === ALIVE && p.pow > 0) sources.push([tileX(p), tileY(p), 0]);
  }
  return sources;
}

/** What it is worth to run over a tile. */
function worth(flags, me, margin) {
  if (flags & DOT) return 1;
  if (flags & POWER) return 12;
  if (flags & KEY) return me.item ? 1 : 9;
  if (flags & HEART) return 14;
  if (flags & PAD) return margin < 12 ? 10 : 2;
  if (flags & BOOST) return margin < 12 ? 4 : 0;
  if (flags & CRATE) return 2;
  return 0;
}

/** Whoever this bot should stay close to: a person rather than another bot. */
function leaderOf(world, me) {
  const mates = world.mates(me).filter((q) => q.st === ALIVE);
  return mates.find((q) => !q.bot) ?? mates.find((q) => q.id < me.id);
}

function chooseDir(world, me) {
  const { maze } = world;
  const x = tileX(me);
  const y = tileY(me);
  const y0 = y - BELOW;
  const bold = me.pow > 25 || me.big > 25 || me.orb > 25;
  if (bold || me.inv > 25 || me.clk > 25) danger.fill(FAR);
  else flood(danger, maze, y0, threats(world, me, y0), 12);

  const prey = new Map();
  const tempt = (e, value) => prey.set((tileY(e) - y0) * W + tileX(e), value);
  for (const b of world.bugs) if (bold || dancing(world, b)) tempt(b, 14);
  if (me.pow > 25) for (const q of world.rivals(me)) if (world.exposed(q)) tempt(q, 18);
  // Bubbles float over the walls, so anywhere close by will do.
  for (const q of world.mates(me)) {
    if (q.st !== BUBBLED) continue;
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) tempt({ x: q.x + dx * UNIT, y: q.y + dy * UNIT }, 16);
    }
  }
  const leader = leaderOf(world, me);
  const beside = leader ? tileY(leader) : 0;

  // Climb hard when the glitch is close; stroll and graze when it is far.
  const margin = me.y / UNIT - world.glitch / UNIT;
  const climb = margin < 7 ? 4 : margin < 13 ? 1.6 : margin < 24 ? 0.7 : 0.1;

  const start = (y - y0) * W + x;
  first.fill(NONE);
  loot.fill(0);
  let best = NONE;
  let bestValue = -Infinity;
  flood(reach, maze, y0, [[x, y, 0]], 18, (nx, ny, j, d, dir, from) => {
    if (danger[j] <= d * 0.8 + 1.5) return false;
    if (ny * UNIT < world.glitch + 2 * UNIT) return false;
    first[j] = from === start ? dir : first[from];
    const flags = maze.at(nx, ny);
    const gone = flags & EATEN && world.eaten.has(ny * W + nx);
    loot[j] = loot[from] + (prey.get(j) || 0) + (gone ? 0 : worth(flags, me, margin));
    let value = loot[j] + (ny - y) * climb - d * 0.45;
    if (leader) value -= Math.max(0, Math.abs(ny - beside) - APART) * 1.2;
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

/**
 * Bots are meant to be about as good as people: each thinks at its own pace,
 * which also keeps them from moving in step, and takes a wrong turn now and then.
 */
export function thinkBot(world, me) {
  if (me.st !== ALIVE) return;
  const clumsy = hash(me.id, world.maze.seed) % 8; // 0 is the sharpest
  if ((world.tick + me.id) % (7 + clumsy) !== 0) return;
  me.w = chooseDir(world, me);
  const roll = hash(world.tick, me.id);
  // Pop-ups in the face make for even poorer decisions.
  if (roll % 100 < (me.daze > 0 ? 40 : 3 + clumsy)) me.w = (roll >>> 8) % 4;
  if (wantsMove(world, me)) me.go = true;
  if (wantsPower(world, me)) me.use = true;
}
