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

/**
 * `first` and `last` weigh how often a key turns up for whoever is in front and
 * at the back; everyone in between gets a blend. So the back of the pack finds
 * ways to catch up, and the front finds ways to stay there.
 */
export const ITEMS = [
  null,
  { cap: 'Del', name: 'Delete ray', text: 'Zaps everything straight ahead, rivals included.', first: 1, last: 3 },
  { cap: 'Esc', name: 'Escape', text: 'Leap over the walls. Land on things to flatten them.', first: 0.5, last: 4 },
  { cap: 'Shift', name: 'Turbo', text: 'Four seconds of serious speed.', first: 1, last: 3 },
  { cap: 'Tab', name: 'Swap', text: 'Trade places with whoever is in front.', first: 0, last: 2 },
  { cap: 'Undo', name: 'Shield', text: 'Takes back the next thing that would cost you a life.', first: 4, last: 1.5 },
  { cap: 'Ins', name: 'Pop-ups', text: 'Fills every rival’s screen with junk windows.', first: 2, last: 2 },
  { cap: 'Break', name: 'Trap', text: 'Leaves a breakpoint that freezes whoever runs over it.', first: 4, last: 1 },
  { cap: 'All', name: 'Select all', text: 'Grabs every dot around you at once.', first: 2, last: 2 },
];

/** `rank` runs from 0 (in front) to 1 (at the back). */
export function rollItem(random, rank) {
  const weights = ITEMS.map((item) => (item ? item.first + (item.last - item.first) * rank : 0));
  let roll = random() * weights.reduce((sum, w) => sum + w);
  for (let i = 1; i < weights.length; i++) {
    roll -= weights[i];
    if (roll < 0) return i;
  }
  return ALL;
}
