// System events: now and then the computer acts up, and everyone has to cope.
import {
  PITCH, CELL_COLS, ALIVE, DROPPER, EVENT_KINDS, seconds,
  OVERCLOCK, BLACKOUT, GOLD_RUSH, SWARM, KEY_DROP,
} from './constants.js';

export const WARNING = seconds(3); // between the announcement and the thing itself
const LASTS = {
  [OVERCLOCK]: seconds(8),
  [BLACKOUT]: seconds(9),
  [GOLD_RUSH]: seconds(9),
  [SWARM]: seconds(5),
  [KEY_DROP]: seconds(1.5),
};
export const FIRST_EVENT = seconds(28); // after the start
const SWARM_AHEAD = 5 * PITCH; // rows above the leader

function rain(world) {
  const y = Math.ceil(world.leaderRow() / PITCH) * PITCH + SWARM_AHEAD;
  for (let c = 0; c <= CELL_COLS; c++) {
    const row = y + (c % 2) * PITCH;
    if (world.maze.isOpen(c * PITCH, row)) world.addBug(DROPPER, c * PITCH, row);
  }
}

export function stepHappenings(world) {
  const { tick } = world;
  if (world.event && tick >= world.event.to) {
    world.event = null;
    world.nextEvent = tick + seconds(20 + world.random() * 12);
  }
  if (!world.event && tick >= world.nextEvent) {
    const kinds = EVENT_KINDS.filter((k) => k !== world.lastEvent);
    const kind = kinds[Math.floor(world.random() * kinds.length)];
    world.lastEvent = kind;
    world.event = { kind, from: tick + WARNING, to: tick + WARNING + LASTS[kind] };
  }
  if (world.event?.from !== tick) return;
  if (world.event.kind === SWARM) rain(world);
  if (world.event.kind === KEY_DROP) {
    for (const p of world.players) if (p.st === ALIVE) world.give(p);
  }
}
