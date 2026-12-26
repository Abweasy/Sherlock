// Shared by server and browser. Positions are integers (UNIT per tile) so both
// sides compute bit-identical movement and snapshots stay compact.
export const TICK_RATE = 30;
export const SNAPSHOT_EVERY = 2;
export const seconds = (s) => Math.round(s * TICK_RATE); // to ticks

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
export const COUNTDOWN_TICKS = seconds(3);
export const POWER_TICKS = seconds(6);
export const FREEZE_TICKS = seconds(1.5);
export const RESPAWN_TICKS = seconds(1.5);
export const INVULNERABLE_TICKS = seconds(3);
export const TURBO_TICKS = seconds(4);
export const SHIELD_TICKS = seconds(15);

// Launch pads and the Esc key throw you over the walls.
export const LEAP_TICKS = seconds(0.8);
export const LEAP_ROWS = 7; // at least; you land on the next corridor line up

// Eating without a pause builds a streak.
export const STREAK_GAP = seconds(0.6); // the longest pause that keeps it going
export const STREAK_STEP = 15; // dots for each step up in points
export const STREAK_MAX = 5; // times the normal points
export const STREAK_KEY = 50; // every so many dots in a row earn a special key

// Units per tick.
export const PLAYER_SPEED = 233;
export const POWER_SPEED = 267;
export const TURBO_SPEED = 360;
export const OVERCLOCK_BOOST = 1.2;
// A turn pressed this many units after passing a junction still counts.
export const LATE_TURN = 300;

export const ALIVE = 0;
export const DEAD = 1; // waiting to respawn
export const OUT = 2; // no lives left

// Bugs.
export const HUNTER = 0;
export const DROPPER = 1;
export const LURKER = 2;
export const DRIFTER = 3;
export const WORM = 4;
export const CRAWLER = 5;
export const HOP_WAIT = seconds(1.3); // a crawler marks its landing spot for this long
export const HOP_TICKS = seconds(0.55);

// System events: every so often the computer acts up for everybody.
export const OVERCLOCK = 1; // all players run faster
export const BLACKOUT = 2; // the lights go out
export const GOLD_RUSH = 3; // dots are worth five times as much
export const SWARM = 4; // droppers rain from above
export const KEY_DROP = 5; // everybody gets a special key
export const EVENT_KINDS = [OVERCLOCK, BLACKOUT, GOLD_RUSH, SWARM, KEY_DROP];

// Players who are out can drop a bug on the rest this often.
export const HAUNT_TICKS = seconds(5);
export const HAUNT_GAP = 5; // tiles it must be from anyone still running

export const HATS = 11; // including none
export const EMOTES = 4;
