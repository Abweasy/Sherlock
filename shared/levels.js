// What each stretch of the maze is like to play. How it looks is up to the
// browser; see public/js/scene/levels.js, which lists them in the same order.
import { CRAWLER, DRIFTER, DROPPER, HUNTER, LURKER, MIMIC, WORM, seconds } from './constants.js';
import { mulberry32 } from './rng.js';

export const LEVEL_CELLS = 16; // rows of cells to a level
export const MOTHERBOARD = 0;
export const NEON = 1;
export const BLOCKS = 2;
export const PLASTIC = 3;
export const AIRLOCK = 4;
export const FLIP_SIDE = 5;
export const STAGE = 6;

// On the Main Stage all bugs stop to dance at every drop.
export const DROP_EVERY = seconds(6);
export const DROP_TICKS = seconds(1.6);

/**
 * `sizes` are how many cells a block of wall may cover, so small ones make for
 * more ways round. `reach` favours tall blocks (above 1) or wide ones (below).
 * `mirror` makes the right half a reflection of the left. `bugs` turn up here
 * more often than elsewhere.
 */
export const LEVELS = [
  { name: 'Motherboard', hint: 'Where it all begins', sizes: [2, 3, 3, 4, 4, 5], bugs: [DRIFTER, HUNTER] },
  { name: 'Neon Drive', hint: 'Ride the boost strips', sizes: [2, 3, 3, 4], reach: 2.6, strips: true, bugs: [HUNTER, DROPPER] },
  { name: 'Block Party', hint: 'Light a crate and run', sizes: [1, 1, 2, 2, 3], crates: true, bugs: [CRAWLER, DRIFTER] },
  { name: 'Plastic Paradise', hint: 'Hearts give a life back', sizes: [2, 3, 4], reach: 0.6, mirror: true, hearts: true, bugs: [DRIFTER, DROPPER] },
  { name: 'Airlock', hint: 'One of these keys has teeth', sizes: [3, 4, 4, 5], keys: true, bugs: [MIMIC, MIMIC, MIMIC] },
  { name: 'The Flip Side', hint: 'Stay close to the light', sizes: [2, 3, 4, 5], dark: true, bugs: [LURKER, LURKER, WORM] },
  { name: 'Main Stage', hint: 'Bugs dance on every drop. Eat them!', sizes: [2, 3, 3], mirror: true, dance: true, bugs: [WORM, HUNTER, DROPPER] },
];

/** A new running order for every maze: each level once, then all of them again. */
export class Programme {
  constructor(seed) {
    this.random = mulberry32(seed ^ 0x1e7e15);
    this.order = [];
  }

  /** Which level comes `n`th. */
  at(n) {
    while (this.order.length <= n) {
      const round = LEVELS.map((_, id) => id);
      for (let i = round.length - 1; i > 0; i--) {
        const j = Math.floor(this.random() * (i + 1));
        [round[i], round[j]] = [round[j], round[i]];
      }
      // Nobody should start in the dark, or play the same level twice in a row.
      const unfit = this.order.length ? round[0] === this.order.at(-1) : LEVELS[round[0]].dark;
      if (unfit) round.push(round.shift());
      this.order.push(...round);
    }
    return this.order[n];
  }
}
