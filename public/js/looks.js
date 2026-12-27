// Who the people on this device play as. Remembered between visits.
import { CHARACTERS } from '../../shared/characters.js';
import { store } from './app.js';
import { HATS, unlocked } from './hats.js';

const SUFFIX = ['', '2']; // on what is stored for the first and the second player

function choice(key, count, fallback) {
  const saved = store.get(key);
  const n = saved === '' ? fallback : Number(saved);
  return Number.isInteger(n) && n >= 0 && n < count ? n : fallback;
}

/** A player's name, character and hat. The hat is always one that has been earned. */
export function lookOf(who = 0) {
  const hat = choice(`hat${SUFFIX[who]}`, HATS.length, 0);
  return {
    name: store.get(`name${SUFFIX[who]}`),
    ch: choice(`ch${SUFFIX[who]}`, CHARACTERS.length, who),
    hat: unlocked(hat) ? hat : 0,
  };
}

/** Keep part of a look: `{ name }`, `{ ch }` or `{ hat }`. */
export function keepLook(who, part) {
  for (const [key, value] of Object.entries(part)) store.set(key + SUFFIX[who], value);
}
