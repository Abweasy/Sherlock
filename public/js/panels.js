// The lobby, the results, the hat mirror and the guide.
import { MAX_PLAYERS } from '../../shared/constants.js';
import { AWARDS } from '../../shared/awards.js';
import { ITEMS } from '../../shared/items.js';
import { $, app, make, setText } from './app.js';
import { play } from './audio.js';
import {
  HATS, progress, unlocked, wearHat, wornHat,
} from './hats.js';
import { colorsOf } from './palette.js';
import { PICTURES } from './studio.js';

const BUGS = [
  ['Hunter', 'Chases whoever is closest.'],
  ['Dropper', 'Always on its way down to you.'],
  ['Lurker', 'Sleeps until you cross its line of sight, then charges.'],
  ['Drifter', 'Wanders about, but still bites.'],
  ['Centipede', 'Every part of it bites.'],
  ['Cricket', 'Jumps over walls. Stay off the red target.'],
];
const THINGS = [
  ['dot', 'Dots', 'Eighty charge your pulse. Eat without a gap for up to five times the points, and a special key every 50.'],
  ['power', 'Power chip', 'Six seconds to bite bugs and rivals back.'],
  ['mystery', 'Mystery key', 'Holds a random special key. The further behind you are, the better it gets.'],
  ['pad', 'Launch pad', 'Throws you over the walls. Land on things to flatten them.'],
];

const chip = (color) => {
  const el = make('span', 'chip');
  el.style.background = colorsOf(color).top;
  return el;
};

export class Panels {
  constructor(studio) {
    this.studio = studio;
    this.hat = wornHat(); // the one in the mirror, which may still be locked
    this.until = 0; // when the current countdown ends
    this.prizes = [];
    $('hat-back').addEventListener('click', () => this.#browse(-1));
    $('hat-next').addEventListener('click', () => this.#browse(1));
    $('wear').addEventListener('click', () => {
      this.hat = this.prizes[0];
      this.#wear();
      $('prize').hidden = true;
      play('got');
    });
    $('guide-open').addEventListener('click', () => this.openGuide());
    $('guide').addEventListener('click', (e) => {
      if (e.target === $('guide') || e.target.closest('.close')) $('guide').close();
    });
    this.#paintHat();
  }

  /* ---- hats ---- */

  #browse(step) {
    this.hat = (this.hat + step + HATS.length) % HATS.length;
    play('tick');
    this.studio.spin();
    if (unlocked(this.hat)) this.#wear();
    else this.#paintHat();
  }

  #wear() {
    wearHat(this.hat);
    app.connection?.send({ t: 'hat', n: this.hat });
    this.#paintHat();
  }

  #paintHat() {
    const { name, how, goal } = HATS[this.hat];
    const open = unlocked(this.hat);
    setText($('hat-name'), name);
    setText($('hat-how'), open ? '' : `${how} (${progress(this.hat)} of ${goal})`);
    $('wardrobe').classList.toggle('locked', !open);
  }

  /** What the mirror should show. */
  look() {
    const mine = app.room?.members.find((m) => m.id === app.me);
    const name = $('name').value.trim() || 'Guest';
    return { color: mine?.color ?? 0, name: mine?.name ?? name, hat: this.hat };
  }

  /* ---- lobby and results ---- */

  paintRoom() {
    const { room, results, me } = app;
    if (!room) return;
    const host = room.host === me;
    if (results) {
      const [first] = results.standings;
      const solo = results.standings.length === 1;
      setText($('room-title'), solo ? 'Game over' : first.id === me ? 'You win!' : `${first.name} wins`);
    } else {
      setText($('room-title'), room.pub ? 'Finding players' : `Room ${room.code}`);
      $('members').replaceChildren(...room.members.map((m) => {
        const wins = m.wins ? `${m.wins} ${m.wins === 1 ? 'win' : 'wins'}` : '';
        const role = !room.pub && m.id === room.host ? 'host' : '';
        return this.#row(m, '', [role, wins].filter(Boolean).join(', '));
      }));
    }
    $('room-title').classList.toggle('coded', !results && !room.pub);
    $('podium').hidden = !results || results.standings.length === 1;
    $('awards').hidden = !results;
    $('fitting').hidden = !!results;
    $('prize').hidden = !results || !this.prizes.length || this.prizes.includes(wornHat());
    $('bots').hidden = room.pub || !host;
    setText($('bot-count'), room.bots);
    $('fewer').disabled = room.bots <= 0;
    $('more').disabled = room.bots >= MAX_PLAYERS - 1;
    $('start').hidden = room.pub || !host;
    setText($('start'), results ? 'Play again' : 'Start round');
    $('share').hidden = app.offline || room.pub;
    this.paintNote();
  }

  #row({ id, color, name }, place, detail) {
    const li = make('li', id === app.me ? 'me' : '');
    li.append(make('span', 'place', place), chip(color), make('span', 'name', name), make('span', 'detail', detail));
    return li;
  }

  /** `earned` comes from finishRound(), or is null for whoever did not play. */
  showResults(earned) {
    const { standings, awards } = app.results;
    this.record = !!earned?.record;
    this.prizes = earned?.hats ?? [];
    if (this.prizes.length) setText($('prize-name'), `New hat: ${HATS[this.prizes[0]].name}`);
    this.studio.seat(standings);
    $('members').replaceChildren(...standings.map((s, i) => this.#row(s, `${i + 1}`, `height ${s.row}, ${s.score} points`)));
    $('awards').replaceChildren(...awards.slice(0, 4).map(({ id, award, value }) => {
      const who = standings.find((s) => s.id === id);
      const li = make('li');
      li.append(make('b', '', AWARDS[award].name), chip(who.color), ` ${id === app.me ? 'You' : who.name} ${AWARDS[award].text(value)}`);
      return li;
    }));
    this.paintRoom();
  }

  paintNote() {
    const { room, results, me } = app;
    if (!room || document.body.dataset.screen === 'play') return;
    const left = Math.max(0, Math.ceil((this.until - performance.now()) / 1000));
    let note = '';
    if (room.pub) {
      note = results ? `Next round in ${left}` : `Starting in ${left}. Bots fill the empty seats.`;
    } else if (results) {
      if (room.host !== me) note = `Waiting for ${room.members.find((m) => m.id === room.host)?.name} to start the next round.`;
    } else {
      note = room.host === me
        ? 'Share the code or the link, then start when everyone’s in.'
        : 'Waiting for the host to start.';
    }
    if (results && this.record) note = `Your highest climb yet! ${note}`;
    setText($('room-note'), note);
  }

  /* ---- how to play ---- */

  openGuide() {
    if (!$('guide-keys').children.length) this.#writeGuide();
    $('guide').showModal();
  }

  #writeGuide() {
    const entry = (picture, name, text) => {
      const li = make('li');
      const canvas = make('canvas');
      canvas.setAttribute('aria-hidden', 'true');
      this.studio.icon(canvas, ...picture);
      const words = make('p');
      words.append(make('b', '', name), ` ${text}`);
      li.append(canvas, words);
      return li;
    };
    $('guide-things').append(...THINGS.map(([picture, name, text]) => entry(PICTURES[picture](), name, text)));
    $('guide-keys').append(...ITEMS.slice(1).map((item, i) => entry(PICTURES.item(i + 1), item.name, item.text)));
    $('guide-bugs').append(...BUGS.map(([name, text], i) => entry(PICTURES.bug(i), name, text)));
  }
}
