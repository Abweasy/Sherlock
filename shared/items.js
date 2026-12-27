// The special keys: one-shot powers, picked up in the maze or earned with a
// streak, and held until pressed.
export const DEL = 1;
export const ESC = 2;
export const SHIFT = 3;
export const TAB = 4;
export const UNDO = 5;
export const INS = 6;
export const BREAK = 7;
export const ALL = 8;
export const PAUSE = 9;
export const CAPS = 10;
export const CTRL = 11;
export const ALT = 12;
export const END = 13;
export const HOME = 14;
export const LINK = 15;
export const MOUSE = 16;

/**
 * `first` and `last` weigh how often a key turns up for whoever is in front and
 * at the back; everyone in between gets a blend. So the back of the pack finds
 * ways to catch up, and the front finds ways to stay there. `only` is for keys
 * that make no sense in the other kind of game.
 */
export const ITEMS = [
  null,
  { name: 'Delete ray', text: 'Zaps everything straight ahead, rivals included.', first: 1, last: 2.5 },
  { name: 'Leap', text: 'Jump over the walls. Land on things to flatten them.', first: 0.5, last: 3 },
  { name: 'Turbo', text: 'Five seconds of serious speed.', first: 1, last: 2.5 },
  { name: 'Swap', text: 'Trade places with whoever is in front.', first: 0, last: 2, only: 'versus' },
  { name: 'Shield', text: 'Takes back the next thing that would cost you a life.', first: 3, last: 1.5 },
  { name: 'Pop-ups', text: 'Fills every rival’s screen with junk windows.', first: 2, last: 2, only: 'versus' },
  { name: 'Trap', text: 'Leaves a breakpoint that deletes bugs and freezes rivals.', first: 2.5, last: 1 },
  { name: 'Select all', text: 'Grabs every dot around you at once.', first: 1.5, last: 1.5 },
  { name: 'Bullet time', text: 'Bugs and the glitch slow to a crawl. You don’t.', first: 1.5, last: 3 },
  { name: 'Giant', text: 'Seven seconds big enough to flatten anything.', first: 1.5, last: 2.5 },
  { name: 'Light trail', text: 'Leaves a glowing line that fries whatever touches it.', first: 3, last: 1 },
  { name: 'Decoy', text: 'A hologram of you. Bugs crowd round it, then it goes bang.', first: 2, last: 1.5 },
  { name: 'Snap', text: 'Half of all the bugs in sight turn to dust.', first: 1.5, last: 1.5 },
  { name: 'Assemble', text: 'Brings your whole team to you, bubbles and all.', first: 2.5, last: 2.5, only: 'coop' },
  { name: 'Chain lightning', text: 'Leaps from bug to bug to bug.', first: 1.5, last: 2 },
  { name: 'Cursors', text: 'Three pointers circle you and click away what they touch.', first: 2, last: 2 },
];

/** `rank` runs from 0 (in front) to 1 (at the back). */
export function rollItem(random, rank, mode) {
  const weights = ITEMS.map((item) => {
    if (!item || (item.only && item.only !== mode)) return 0;
    return item.first + (item.last - item.first) * rank;
  });
  let roll = random() * weights.reduce((sum, w) => sum + w);
  for (let i = 1; i < weights.length; i++) {
    roll -= weights[i];
    if (roll < 0) return i;
  }
  return MOUSE;
}
