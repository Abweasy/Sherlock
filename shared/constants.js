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
export const MOVE_COST = 60; // dots needed to charge your character's move
export const COUNTDOWN_TICKS = seconds(3);
export const POWER_TICKS = seconds(8);
export const FREEZE_TICKS = seconds(1.5);
export const RESPAWN_TICKS = seconds(1.5);
export const INVULNERABLE_TICKS = seconds(3);
export const TURBO_TICKS = seconds(5);
export const BOOST_TICKS = seconds(1); // from a boost strip on the floor
export const SHIELD_TICKS = seconds(20);
export const GIANT_TICKS = seconds(7);
export const TRAIL_TICKS = seconds(6); // laying a light trail
export const EMBER_TICKS = seconds(5); // how long each bit of it stays hot
export const ORBIT_TICKS = seconds(8); // cursors circling you
export const ORBIT_REACH = 1700; // units from you to them
export const CLOAK_TICKS = seconds(6);
export const SLOW_TICKS = seconds(5); // bullet time

// Launch pads and the Leap key throw you over the walls.
export const LEAP_TICKS = seconds(1);
export const LEAP_ROWS = 7; // at least; you land on the next corridor line up

// Eating without a pause builds a streak.
export const STREAK_GAP = seconds(0.9); // the longest pause that keeps it going
export const STREAK_STEP = 12; // dots for each step up in points
export const STREAK_MAX = 5; // times the normal points
export const STREAK_KEY = 40; // every so many dots in a row earn a special key

// Units per tick. A tile takes a player about a fifth of a second.
export const PLAYER_SPEED = 158;
export const POWER_SPEED = 178;
export const TURBO_SPEED = 240;
export const OVERCLOCK_BOOST = 1.18;
// A turn pressed this many units after passing a junction still counts.
export const LATE_TURN = 360;

export const ALIVE = 0;
export const DEAD = 1; // waiting to respawn
export const OUT = 2; // no lives left
export const BUBBLED = 3; // co-op: afloat until a teammate pops the bubble

// Co-op: one hit and you are in a bubble. The lives are shared, and one goes
// only when nobody is left to pop the others.
export const TEAM_LIVES = 3;
export const MOST_LIVES = 5; // hearts add no more than this
export const BUBBLE_TICKS = seconds(2); // before a new bubble can be popped
export const BUBBLE_SPEED = 80; // when steered; it floats over walls
export const BUBBLE_DRIFT = 45; // towards the nearest teammate when it is not
export const TETHER = 21; // rows; fall further behind and you float after the leader

// Bugs.
export const HUNTER = 0;
export const DROPPER = 1;
export const LURKER = 2;
export const DRIFTER = 3;
export const WORM = 4;
export const CRAWLER = 5;
export const MIMIC = 6; // looks like a mystery key until you come close
export const HOP_WAIT = seconds(1.8); // a crawler marks its landing spot for this long
export const HOP_TICKS = seconds(0.7);

// System events: every so often the computer acts up for everybody.
export const OVERCLOCK = 1; // all players run faster
export const BLACKOUT = 2; // the lights go out
export const GOLD_RUSH = 3; // dots are worth five times as much
export const SWARM = 4; // droppers rain from above
export const KEY_DROP = 5; // everybody gets a special key
export const EVENT_KINDS = [OVERCLOCK, BLACKOUT, GOLD_RUSH, SWARM, KEY_DROP];

// Things left lying in the maze.
export const TRAP = 1; // freezes the next to run over it
export const DECOY = 2; // a hologram that bugs go for, until it goes bang
export const HOLE = 3; // a black hole
export const FUSE = 4; // a crate about to go bang
export const DECOY_TICKS = seconds(6);
export const HOLE_TICKS = seconds(4);
export const HOLE_REACH = 5; // tiles
export const FUSE_TICKS = seconds(2);

// Players who are out can drop a bug on the rest this often.
export const HAUNT_TICKS = seconds(6);
export const HAUNT_GAP = 5; // tiles it must be from anyone still running

export const HATS = 11; // including none
export const EMOTES = 4;
