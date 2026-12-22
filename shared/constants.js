// Shared by server and browser. Positions are integers (UNIT per tile) so both
// sides compute bit-identical movement and snapshots stay compact.
export const TICK_RATE = 30;
export const SNAPSHOT_EVERY = 2;

export const UNIT = 1000;
export const PITCH = 3; // tiles between corridor lines
export const CELL_COLS = 6;
export const W = CELL_COLS * PITCH + 1; // maze width in tiles
export const WU = W * UNIT;

// World y grows upwards: climbing means increasing y.
export const NONE = -1;
export const UP = 0;
export const RIGHT = 1;
export const DOWN = 2;
export const LEFT = 3;
export const DX = [0, 1, 0, -1];
export const DY = [1, 0, -1, 0];
export const opposite = (d) => (d + 2) % 4;

export const MAX_PLAYERS = 8;
export const START_LIVES = 3;
export const PULSE_COST = 80; // dots needed to charge a pulse
export const PULSE_RADIUS = 5; // tiles
export const POWER_TICKS = 6 * TICK_RATE;
export const FREEZE_TICKS = Math.round(1.5 * TICK_RATE);
export const RESPAWN_TICKS = Math.round(1.5 * TICK_RATE);
export const INVULNERABLE_TICKS = 3 * TICK_RATE;
export const COUNTDOWN_TICKS = 3 * TICK_RATE;

// Units per tick.
export const PLAYER_SPEED = 233;
export const POWER_SPEED = 267;
// A turn pressed this many units after passing a junction still counts.
export const LATE_TURN = 300;

export const ALIVE = 0;
export const DEAD = 1; // waiting to respawn
export const OUT = 2; // no lives left

export const HUNTER = 0;
export const DROPPER = 1;
export const LURKER = 2;
export const DRIFTER = 3;
