// End-of-round awards, so there is more to brag about than winning.
export const AWARDS = [
  { stat: 'revives', least: 1, name: 'Lifesaver', text: (n) => `popped ${n} ${n === 1 ? 'bubble' : 'bubbles'}` },
  { stat: 'rivals', least: 1, name: 'Menace', text: (n) => `hit rivals ${n} ${n === 1 ? 'time' : 'times'}` },
  { stat: 'haunts', least: 1, name: 'Poltergeist', text: (n) => `dropped ${n} ${n === 1 ? 'bug' : 'bugs'} from beyond` },
  { stat: 'bugs', least: 2, name: 'Exterminator', text: (n) => `squashed ${n} bugs` },
  { stat: 'streak', least: 20, name: 'Combo king', text: (n) => `ate ${n} dots in a row` },
  { stat: 'keys', least: 2, name: 'Button masher', text: (n) => `used ${n} special keys` },
  { stat: 'moves', least: 2, name: 'Show-off', text: (n) => `made their move ${n} times` },
  { stat: 'leaps', least: 2, name: 'Frequent flyer', text: (n) => `leapt ${n} times` },
  { stat: 'dots', least: 30, name: 'Hungriest', text: (n) => `ate ${n} dots` },
];

/** The best at each thing, but no more than two awards a head. */
export function giveAwards(players) {
  const given = new Map();
  const out = [];
  AWARDS.forEach(({ stat, least }, award) => {
    const best = players.reduce((a, b) => (b.stats[stat] > a.stats[stat] ? b : a));
    const value = best.stats[stat];
    const count = given.get(best.id) ?? 0;
    if (value < least || count === 2) return;
    given.set(best.id, count + 1);
    out.push({ id: best.id, award, value });
  });
  return out;
}
