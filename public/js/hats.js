// Hats to wear, what it takes to earn them, and what you have done so far.
import { store } from './app.js';

/** In the order of the models in scene/cast.js. `stat` is a field of the career. */
export const HATS = [
  { name: 'No hat' },
  { name: 'Sprout' },
  { name: 'Party hat' },
  { name: 'Headphones' },
  { name: 'Propeller cap', stat: 'leaps', goal: 10, how: 'Leap 10 times' },
  { name: 'Traffic cone', stat: 'keys', goal: 15, how: 'Use 15 special keys' },
  { name: 'Top hat', stat: 'wins', goal: 1, how: 'Win a round' },
  { name: 'Wizard hat', stat: 'streak', goal: 50, how: 'Eat 50 dots in a row' },
  { name: 'Antenna', stat: 'row', goal: 200, how: 'Reach height 200' },
  { name: 'Rubber duck', stat: 'bugs', goal: 50, how: 'Squash 50 bugs' },
  { name: 'Halo', stat: 'wins', goal: 5, how: 'Win 5 rounds' },
];

const EMPTY = { rounds: 0, wins: 0, bugs: 0, keys: 0, leaps: 0, streak: 0, row: 0 };
const TOTALS = ['bugs', 'keys', 'leaps']; // added up over rounds; the others keep the best

function load() {
  try {
    const saved = JSON.parse(store.get('career') || '{}');
    return Object.fromEntries(Object.entries(EMPTY).map(([k, v]) => [k, Number(saved[k]) || v]));
  } catch {
    return { ...EMPTY };
  }
}
export const career = load();

export const progress = (n) => Math.min(career[HATS[n].stat] ?? 0, HATS[n].goal ?? 0);
export const unlocked = (n) => !HATS[n].stat || career[HATS[n].stat] >= HATS[n].goal;

/** Add a finished round. Returns the hats it earned and whether it set a new height. */
export function finishRound({ row, stats }, won) {
  const before = HATS.map((_, n) => unlocked(n));
  const record = career.rounds > 0 && row > career.row;
  career.rounds++;
  if (won) career.wins++;
  for (const key of TOTALS) career[key] += stats[key];
  career.streak = Math.max(career.streak, stats.streak);
  career.row = Math.max(career.row, row);
  store.set('career', JSON.stringify(career));
  return { record, hats: HATS.map((_, n) => n).filter((n) => unlocked(n) && !before[n]) };
}

/** The hat being worn, which is always one that has been earned. */
export function wornHat() {
  const n = Number(store.get('hat')) || 0;
  return HATS[n] && unlocked(n) ? n : 0;
}
export const wearHat = (n) => store.set('hat', n);
