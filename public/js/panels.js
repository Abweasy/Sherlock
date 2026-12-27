// The lobby, the results and the guide.
import { AWARDS } from '../../shared/awards.js';
import { CHARACTERS } from '../../shared/characters.js';
import { MAX_PLAYERS } from '../../shared/constants.js';
import { ITEMS } from '../../shared/items.js';
import { LEVELS } from '../../shared/levels.js';
import {
  $, app, isMine, isShared, make, setText,
} from './app.js';
import { play } from './audio.js';
import { HATS } from './hats.js';
import { keepLook, lookOf } from './looks.js';
import { colorsOf, MOVE_COLORS } from './palette.js';
import { LOOKS } from './scene/levels.js';
import { PICTURES } from './studio.js';

const BUGS = [
  ['Hunter', 'Chases whoever is closest.'],
  ['Dropper', 'Always on its way down to you.'],
  ['Lurker', 'Sleeps until you cross its line of sight, then charges.'],
  ['Drifter', 'Wanders about, but still bites.'],
  ['Centipede', 'Every part of it bites.'],
  ['Cricket', 'Jumps over walls. Stay off the red target.'],
  ['Mimic', 'Looks just like a mystery key, until you come close.'],
];
const THINGS = [
  ['dot', 'Dots', 'Sixty charge your move. Eat without a gap for up to five times the points, and a special key every 40.'],
  ['power', 'Power chip', 'Eight seconds to bite back. In co-op it works for the whole team.'],
  ['mystery', 'Mystery key', 'Holds a random special key. The further behind you are, the better it gets.'],
  ['pad', 'Launch pad', 'Throws you over the walls. Land on things to flatten them.'],
  ['crate', 'Crate', 'Run past to light it, then get out of the way.'],
  ['heart', 'Heart', 'One more life.'],
];

const chip = (color) => {
  const el = make('span', 'chip');
  el.style.background = colorsOf(color).top;
  return el;
};
const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export class Panels {
  constructor(studio) {
    this.studio = studio;
    this.until = 0; // when the current countdown ends
    this.prizes = [];
    this.record = false;
    this.rows = ''; // what the list of members shows
    this.onLook = () => {}; // told when somebody puts on a new hat
    $('wear').addEventListener('click', () => {
      keepLook(0, { hat: this.prizes[0] });
      this.onLook(0);
      $('prize').hidden = true;
      play('got');
    });
    $('guide').addEventListener('click', (e) => {
      if (e.target === $('guide') || e.target.closest('.close')) $('guide').close();
    });
  }

  /* ---- lobby and results ---- */

  paintRoom() {
    const { room, results } = app;
    if (!room) return;
    const host = isMine(room.host);
    if (results) {
      setText($('room-title'), this.#outcome());
    } else {
      setText($('room-title'), room.pub ? (room.coop ? 'Finding a partner' : 'Finding players') : `Room ${room.code}`);
      this.#list(room.members, (m) => {
        const wins = m.wins ? count(m.wins, 'win') : '';
        const role = !room.pub && m.id === room.host ? 'host' : '';
        return [role, wins].filter(Boolean).join(', ') || CHARACTERS[m.ch].name;
      });
    }
    $('room-title').classList.toggle('coded', !results && !room.pub);
    $('podium').hidden = !results || (results.standings.length === 1 && !results.coop);
    $('awards').hidden = !results;
    $('prize').hidden = !results || !this.prizes.length || this.prizes.includes(lookOf(0).hat);
    $('room-mode').hidden = $('bots').hidden = room.pub || !host;
    for (const button of $('room-mode').children) button.setAttribute('aria-pressed', String((button.dataset.coop === '1') === room.coop));
    setText($('bot-count'), room.bots);
    $('fewer').disabled = room.bots <= 0;
    $('more').disabled = room.bots >= MAX_PLAYERS - room.members.length;
    $('start').hidden = room.pub || !host;
    setText($('start'), results ? 'Play again' : 'Start round');
    $('share').hidden = app.offline || room.pub;
    this.paintNote();
  }

  #outcome() {
    const { coop, standings } = app.results;
    const [first] = standings;
    if (coop) return `You climbed ${count(Math.max(...standings.map((s) => s.row)), 'row')}`;
    if (standings.length === 1) return 'Game over';
    return isMine(first.id) && !isShared() ? 'You win!' : `${first.name} wins`;
  }

  /** Everyone in `people`, with `detail(someone)` at the end of the line. */
  #list(people, detail, placed = false) {
    const rows = people.map((p) => [p.id, p.name, p.color, p.ch, detail(p), isMine(p.id)]);
    const key = JSON.stringify([rows, placed]);
    if (key === this.rows) return;
    this.rows = key;
    $('members').replaceChildren(...people.map((p, i) => {
      const li = make('li', isMine(p.id) ? 'me' : '');
      const face = make('canvas');
      face.setAttribute('aria-hidden', 'true');
      face.style.setProperty('--own', colorsOf(p.color).top);
      this.studio.icon(face, ...PICTURES.player(p.ch, p.color));
      li.append(make('span', 'place', placed ? `${i + 1}` : ''), face, make('span', 'name', p.name), make('span', 'detail', detail(p)));
      return li;
    }));
  }

  /** `earned` comes from finishRound(), or is null for whoever did not play. */
  showResults(earned) {
    const { standings, awards, coop } = app.results;
    this.record = !!earned?.record;
    this.prizes = earned?.hats ?? [];
    if (this.prizes.length) setText($('prize-name'), `New hat: ${HATS[this.prizes[0]].name}`);
    this.studio.seat(standings, coop);
    if (coop) {
      this.#list(standings, ({ score, stats }) => [stats.revives && count(stats.revives, 'rescue'), `${score} points`].filter(Boolean).join(', '));
    } else {
      this.#list(standings, ({ row, score }) => `height ${row}, ${score} points`, true);
    }
    $('awards').replaceChildren(...awards.slice(0, 4).map(({ id, award, value }) => {
      const who = standings.find((s) => s.id === id);
      const li = make('li');
      li.append(make('b', '', AWARDS[award].name), chip(who.color), ` ${isMine(id) && !isShared() ? 'You' : who.name} ${AWARDS[award].text(value)}`);
      return li;
    }));
    this.paintRoom();
  }

  paintNote() {
    const { room, results } = app;
    if (!room || document.body.dataset.screen === 'play') return;
    const left = Math.max(0, Math.ceil((this.until - performance.now()) / 1000));
    const host = isMine(room.host);
    const lines = [];
    if (results?.coop) {
      const total = results.standings.reduce((sum, s) => sum + s.score, 0);
      lines.push(`${total} points between you.`);
    }
    if (results && this.record) lines.push(results.coop ? 'Your team’s highest climb yet!' : 'Your highest climb yet!');
    if (room.pub) {
      if (results) lines.push(`Next round in ${left}.`);
      else lines.push(`Starting in ${left}. ${room.coop ? 'A bot fills in if nobody comes.' : 'Bots fill the empty seats.'}`);
    } else if (!host) {
      const { name = 'the host' } = room.members.find((m) => m.id === room.host) ?? {};
      lines.push(results ? `Waiting for ${name} to start the next round.` : 'Waiting for the host to start.');
    } else if (!results) {
      lines.push('Share the code or the link, then start when everyone’s in.');
    }
    setText($('room-note'), lines.join(' '));
  }

  /* ---- how to play ---- */

  openGuide() {
    if (!$('guide-keys').children.length) this.#writeGuide();
    $('guide').showModal();
    $('guide').scrollTop = 0;
  }

  #entry(picture, name, text, tone = '') {
    const li = make('li');
    const words = make('p');
    const title = make('b', '', name);
    if (picture) {
      const canvas = make('canvas');
      canvas.setAttribute('aria-hidden', 'true');
      this.studio.icon(canvas, ...picture);
      li.append(canvas);
    } else {
      const swatch = make('span', 'chip');
      swatch.style.background = tone;
      li.append(swatch);
    }
    words.append(title, ` ${text}`);
    li.append(words);
    return li;
  }

  #writeGuide() {
    $('guide-people').append(...CHARACTERS.map(({ name, move, text }, ch) => {
      const li = this.#entry(PICTURES.player(ch, ch), name, text);
      const badge = make('span', 'move', move);
      badge.style.background = MOVE_COLORS[ch];
      li.lastChild.firstChild.after(' ', badge);
      return li;
    }));
    $('guide-things').append(...THINGS.map(([picture, name, text]) => this.#entry(PICTURES[picture](), name, text)));
    $('guide-keys').append(...ITEMS.slice(1).map(({ name, text, only }, i) => {
      const where = only ? ` ${only === 'coop' ? 'Co-op' : 'Versus'} only.` : '';
      return this.#entry(PICTURES.item(i + 1), name, text + where);
    }));
    $('guide-bugs').append(...BUGS.map(([name, text], i) => this.#entry(PICTURES.bug(i), name, text)));
    $('guide-levels').append(...LEVELS.map(({ name, hint }, i) => this.#entry(null, name, `${hint}.`.replace('!.', '!'), LOOKS[i].signal)));
  }
}
