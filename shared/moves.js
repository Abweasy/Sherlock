// What the characters' own moves do. Eating dots charges them.
import {
  UNIT, ALIVE, BUBBLED, CLOAK_TICKS, HOLE, HOLE_REACH, MOVE_COST, seconds,
} from './constants.js';
import {
  QWERTY, CAPTAIN, NINJA, ASTRONAUT, ROBOT, KAIJU, CAPYBARA, POPSTAR,
} from './characters.js';
import { bodyOf, distance, startLeap } from './actors.js';
import { able, ahead, aimRay, scared } from './powers.js';
import { leave } from './things.js';

const PULSE_REACH = 5; // tiles
export const SLAM_REACH = 3.4; // around the landing
const BREATH_LENGTH = 8;
const BREATH_WIDTH = 1.7; // to either side
const PARTY_REACH = 7;
const NAP_TICKS = seconds(6);
const JIG_TICKS = seconds(5);

const within = (p, tiles) => (e) => distance(p, e) < tiles * UNIT;

/** Put every bug nearby to sleep or to dancing, and rivals out of step. */
function enchant(world, p, hits, state, ticks, cause) {
  for (const b of world.bugs) if (bodyOf(b).some(hits)) b[state] = ticks;
  for (const q of world.rivals(p)) if (world.exposed(q) && hits(q)) world.stun(q, p, cause);
}

const lasers = (world, p) => [0, 1, 2, 3].map((dir) => aimRay(world, p, dir));

/** `aim` tests what a move would hit; `go` does it. An `escape` is worth it even with nothing to hit. */
const MOVES = {
  [QWERTY]: {
    aim: (world, p) => within(p, PULSE_REACH),
    go: (world, p, hits) => world.strike(p, hits, 100, 'pulse'),
  },
  [CAPTAIN]: {
    aim: (world, p) => within(p, SLAM_REACH),
    go: (world, p) => (p.slam = true), // felt when they land
    escape: true,
  },
  [NINJA]: { aim: (world, p) => within(p, 2), go() {}, escape: true },
  [ASTRONAUT]: {
    aim: (world, p) => within(p, HOLE_REACH),
    go: (world, p) => leave(world, HOLE, p),
  },
  [ROBOT]: {
    aim(world, p) {
      const rays = lasers(world, p);
      return (e) => rays.some(({ length, hits }) => length > 0 && hits(e));
    },
    go: (world, p, hits) => world.strike(p, hits, 120, 'laser'),
    detail: (world, p) => lasers(world, p).map(({ length }) => length),
  },
  [KAIJU]: {
    aim: (world, p) => ahead(p, p.f, BREATH_LENGTH, BREATH_WIDTH),
    go: (world, p, hits) => world.strike(p, hits, 120, 'fire'),
    detail: () => BREATH_LENGTH,
  },
  [CAPYBARA]: {
    aim: (world, p) => within(p, PARTY_REACH),
    go(world, p, hits) {
      enchant(world, p, hits, 'nap', NAP_TICKS, 'vibes');
      for (const q of world.mates(p)) if (q.st === BUBBLED && hits(q)) world.bring(q, p);
    },
  },
  [POPSTAR]: {
    aim: (world, p) => within(p, PARTY_REACH),
    go: (world, p, hits) => enchant(world, p, hits, 'jig', JIG_TICKS, 'dance'),
  },
};

const ready = (p) => p.charge >= MOVE_COST && able(p);

/** The part of a move that changes its owner, which the browser runs as well. */
export function selfMove(maze, p) {
  if (!ready(p)) return false;
  if (p.ch === CAPTAIN) startLeap(maze, p);
  if (p.ch === NINJA) p.clk = CLOAK_TICKS;
  p.charge = 0;
  return true;
}

export function makeMove(world, p) {
  p.go = false;
  if (!ready(p)) return;
  const { aim, go, detail } = MOVES[p.ch];
  world.events.push(['move', p.id, p.ch, p.x, p.y, p.f, detail ? detail(world, p) : 0]);
  go(world, p, aim(world, p));
  selfMove(world.maze, p);
  p.stats.moves++;
}

/** Should a bot make its move now? */
export function wantsMove(world, p) {
  if (!ready(p)) return false;
  const { aim, escape } = MOVES[p.ch];
  const hits = aim(world, p);
  const caught = world.bugs.filter((b) => bodyOf(b).some(hits)).length;
  if (caught >= 3) return true;
  if (scared(world, p) && (caught > 0 || escape)) return true;
  if (p.ch === CAPYBARA && world.mates(p).some((q) => q.st === BUBBLED && hits(q))) return true;
  // The best moment to stop a rival is with the glitch right behind them.
  return world.rivals(p).some(
    (q) => q.st === ALIVE && world.exposed(q) && hits(q) && q.y - world.glitch < 6 * UNIT,
  );
}
