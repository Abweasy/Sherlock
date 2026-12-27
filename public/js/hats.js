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
  { name: 'Antenna', stat: 'row', goal: 150, how: 'Reach height 150' },
  { name: 'Rubber duck', stat: 'bugs', goal: 50, how: 'Squash 50 bugs' },
  { name: 'Halo', stat: 'revives', goal: 10, how: 'Pop 10 teammates’ bubbles' },
];

/** `row` is the highest climb of all, and `team` the highest in co-op. */
const EMPTY = {
  rounds: 0, wins: 0, bugs: 0, keys: 0, leaps: 0, revives: 0, streak: 0, row: 0, team: 0,
};
const TOTALS = ['bugs', 'keys', 'leaps', 'revives']; // added up over rounds; the others keep the best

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

/**
 * Add a finished round, as played by everyone on this device. `height` is how
 * far the whole team came, in co-op. Returns the hats it earned and whether it
 * was the highest climb so far.
 */
export function finishRound(players, { won, height = 0 }) {
  const before = HATS.map((_, n) => unlocked(n));
  const row = Math.max(...players.map((p) => p.row));
  const record = height ? career.team > 0 && height > career.team : career.row > 0 && row > career.row;
  career.rounds++;
  if (won) career.wins++;
  for (const { stats } of players) {
    for (const key of TOTALS) career[key] += stats[key];
    career.streak = Math.max(career.streak, stats.streak);
  }
  career.row = Math.max(career.row, row);
  career.team = Math.max(career.team, height);
  store.set('career', JSON.stringify(career));
  return { record, hats: HATS.map((_, n) => n).filter((n) => unlocked(n) && !before[n]) };
}
