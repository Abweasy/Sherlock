// Everything drawn over the maze during a round.
import {
  UNIT, TICK_RATE, ALIVE, OUT, PULSE_COST, START_LIVES, HAUNT_TICKS, STREAK_STEP, STREAK_MAX,
  OVERCLOCK, BLACKOUT, GOLD_RUSH, SWARM, KEY_DROP,
} from '../../shared/constants.js';
import { ITEMS } from '../../shared/items.js';
import { multiplier } from '../../shared/world.js';
import { $, app, make, setText } from './app.js';
import { mood, play } from './audio.js';
import { colorsOf } from './palette.js';
import { ZONES, zoneOf } from './scene/board.js';
import { PICTURES } from './studio.js';

const EVENTS = {
  [OVERCLOCK]: ['Overclock', 'Everyone runs faster', '#ffa03a'],
  [BLACKOUT]: ['Blackout', 'The lights are going out', '#8f9bff'],
  [GOLD_RUSH]: ['Gold rush', 'Dots are worth five times as much', '#ffd93b'],
  [SWARM]: ['Swarm', 'Droppers are on their way down', '#ff7a5c'],
  [KEY_DROP]: ['Key drop', 'A special key for everyone', '#5dff9a'],
};
const FEED_LINES = 4;
const FEED_MS = 5000;
const TRACK_ROWS = 34; // the least the height gauge covers
const WORRY = 14; // rows from the glitch at which to start worrying

export const nameOf = (id, start = true) =>
  (id === app.me ? (start ? 'You' : 'you') : app.scene.info.get(id)?.name || 'Someone');
export const colorOf = (id) => colorsOf(app.scene.info.get(id)?.color ?? 0);

export class Hud {
  constructor(studio) {
    this.studio = studio;
    this.keys = matchMedia('(hover: hover) and (pointer: fine)');
    $('lives').replaceChildren(...Array.from({ length: START_LIVES }, () => make('i')));
    $('streak-bar').replaceChildren(...Array.from({ length: 5 }, () => make('i')));
    this.chips = new Map(); // player id -> its marker on the height gauge
    this.reset();
  }

  reset() {
    this.banner = { text: '', until: 0 };
    this.tipUntil = 0;
    this.zone = 0;
    this.beeped = 0;
    this.charged = false;
    this.item = -1;
    this.level = 1;
    this.eventKey = '';
    this.eventOn = false;
    this.ranksKey = '';
    this.hauntAt = 0; // when we may next drop a bug
    this.chips.clear();
    $('track').replaceChildren($('rise'));
    $('feed').replaceChildren();
    $('tip').hidden = true;
    $('danger').style.opacity = 0;
  }

  /** Big words in the middle. */
  say(text, { ms = 1400, note = false, tone = '#fff' } = {}) {
    if (this.banner.text !== text) {
      $('banner').animate?.([{ transform: 'scale(0.6)' }, { transform: 'scale(1.12)' }, { transform: 'scale(1)' }], 200);
    }
    this.banner = { text, note, tone, until: performance.now() + ms };
  }

  /** A line of news. Numbers in `parts` are players. */
  feed(...parts) {
    const li = make('li');
    parts.forEach((part, i) => {
      if (typeof part === 'string') {
        li.append(part);
        return;
      }
      const name = make('b', '', nameOf(part, i === 0));
      name.style.color = colorOf(part).top;
      li.append(name);
    });
    $('feed').append(li);
    while ($('feed').children.length > FEED_LINES) $('feed').firstChild.remove();
    setTimeout(() => li.remove(), FEED_MS);
  }

  tip(title, text, ms = 3600) {
    $('tip').replaceChildren(make('b', '', title), ` ${text}`);
    $('tip').hidden = false;
    this.tipUntil = performance.now() + ms;
  }

  flash(color) {
    $('flash').style.background = color;
    $('flash').animate?.([{ opacity: 0.55 }, { opacity: 0 }], { duration: 320, easing: 'ease-out' });
  }

  /** `target` is whoever the camera follows; `label` puts words over them. */
  paint(target, now, label) {
    const { scene } = app;
    const { self } = scene;
    const out = !self || self.st === OUT;
    const gap = (target.y - scene.glitch) / UNIT;
    const danger = Math.max(0, Math.min(1, 1 - (gap - 3) / (WORRY - 3)));

    $('stats').hidden = !self;
    $('actions').hidden = out;
    if (self) this.#own(self, now, label);
    this.#ghost(out, target, now, self);
    this.#gauge();
    this.#ranks();
    this.#event();
    this.#countdown();

    setText($('margin'), gap < WORRY && !out && self.st === ALIVE ? `Glitch ${Math.max(0, Math.floor(gap))} below` : '');
    $('margin').classList.toggle('close', gap < 7);
    $('danger').style.opacity = out ? 0 : danger;
    const on = scene.event && scene.tick >= scene.event.from ? scene.event.kind : 0;
    mood({ playing: true, danger, fast: on === OVERCLOCK, dark: on === BLACKOUT });

    if (now > this.tipUntil) $('tip').hidden = true;
  }

  paintBanner(now) {
    const showing = now < this.banner.until ? this.banner.text : '';
    setText($('banner'), showing);
    $('banner').classList.toggle('note', !!this.banner.note);
    $('banner').style.color = this.banner.tone ?? '#fff';
  }

  #own(self, now, label) {
    const { top } = colorOf(app.me);
    [...$('lives').children].forEach((pip, i) => {
      pip.style.background = i < self.lives ? top : '';
      pip.classList.toggle('gone', i >= self.lives);
    });
    $('lives').setAttribute('aria-label', `${self.lives} lives left`);
    setText($('score'), self.score);
    setText($('height'), self.row);

    const level = multiplier(self.str);
    setText($('streak-by'), `×${level}`);
    const part = level === STREAK_MAX ? 5 : ((self.str % STREAK_STEP) / STREAK_STEP) * 5;
    [...$('streak-bar').children].forEach((bit, i) => bit.classList.toggle('lit', i < part));
    $('streak').classList.toggle('hot', level >= 3);
    if (level > this.level) {
      play('step', 1, level);
      label(self, `×${level}`, '#ffd93b');
    }
    this.level = level;

    const fill = self.charge / PULSE_COST;
    const pulse = $('pulse');
    pulse.style.setProperty('--fill', fill.toFixed(3));
    pulse.classList.toggle('ready', fill >= 1);
    if (fill >= 1 && !this.charged) play('charged');
    this.charged = fill >= 1;

    if (self.item !== this.item) {
      const fresh = self.item > 0 && this.item >= 0;
      this.item = self.item;
      const button = $('item');
      button.classList.toggle('ready', self.item > 0);
      button.setAttribute('aria-label', self.item ? `Use ${ITEMS[self.item].name}` : 'No special key');
      setText($('item-name'), self.item ? ITEMS[self.item].name : '');
      this.studio.icon($('item-icon'), ...PICTURES.item(self.item));
      if (fresh) {
        button.animate?.([{ transform: 'scale(1.5) rotate(-12deg)' }, { transform: 'scale(1)' }], { duration: 320, easing: 'ease-out' });
        const { name, text } = ITEMS[self.item];
        this.tip(`${name}.`, `${text}${this.keys.matches ? ' Press E.' : ''}`);
      }
    }

    const zone = zoneOf(self.row);
    if (zone > this.zone) {
      this.zone = zone;
      this.say(ZONES[zone % ZONES.length].name, { note: true, ms: 1800 });
    }
  }

  /** For whoever is out: whom they are watching, and how to be a nuisance. */
  #ghost(out, target, now, self) {
    $('ghost').hidden = !out;
    if (!out) return;
    setText($('watching'), `Watching ${app.scene.info.get(target.id)?.name ?? ''}`);
    const wait = Math.ceil((this.hauntAt - now) / 1000);
    $('skip').hidden = !self || app.scene.players.some((p) => p.st !== OUT && !app.scene.info.get(p.id)?.bot);
    setText($('haunt'), !self ? '' : wait > 0 ? `Next bug in ${wait}` : `${this.keys.matches ? 'Click' : 'Tap'} the maze to drop a bug on them`);
  }

  haunted(now) {
    this.hauntAt = now + (HAUNT_TICKS / TICK_RATE) * 1000;
  }

  #gauge() {
    const { scene } = app;
    const running = scene.players.filter((p) => p.st !== OUT);
    const low = scene.glitch / UNIT - 3;
    const top = Math.max(low + TRACK_ROWS, ...running.map((p) => p.y / UNIT + 4));
    const at = (row) => `${(Math.max(0, Math.min(1, (row - low) / (top - low))) * 100).toFixed(1)}%`;
    $('rise').style.height = at(scene.glitch / UNIT);
    for (const p of scene.players) {
      let chip = this.chips.get(p.id);
      if (!chip) {
        chip = make('i');
        this.chips.set(p.id, chip);
        $('track').append(chip);
      }
      chip.style.background = colorOf(p.id).top;
      chip.classList.toggle('me', p.id === app.me);
      chip.hidden = p.st === OUT;
      chip.style.bottom = at(p.y / UNIT);
    }
  }

  #ranks() {
    const { scene } = app;
    const sorted = [...scene.players].sort((a, b) => (a.st === OUT) - (b.st === OUT) || b.row - a.row);
    const key = sorted.map((p) => `${p.id}:${p.lives}:${nameOf(p.id)}`).join();
    if (key === this.ranksKey) return;
    this.ranksKey = key;
    $('ranks').replaceChildren(...sorted.map((p) => {
      const li = make('li', `${p.id === app.me ? 'me' : ''} ${p.st === OUT ? 'out' : ''}`);
      const chip = make('span', 'chip');
      chip.style.background = colorOf(p.id).top;
      const pips = make('span', 'pips');
      pips.append(...Array.from({ length: Math.max(0, p.lives) }, () => make('i')));
      li.append(chip, make('span', 'name', scene.info.get(p.id)?.name), pips);
      return li;
    }));
  }

  #event() {
    const { event, tick } = app.scene;
    const box = $('event');
    box.hidden = !event || tick >= event.to;
    if (box.hidden) return;
    const [name, text, color] = EVENTS[event.kind];
    const on = tick >= event.from;
    const key = `${event.kind}:${event.from}`;
    if (key !== this.eventKey) {
      this.eventKey = key;
      this.eventOn = on;
      setText($('event-name'), name);
      setText($('event-text'), text);
      box.style.setProperty('--tone', color);
      box.animate?.([{ transform: 'translate(-50%, -140%)' }, { transform: 'translate(-50%, 0)' }], { duration: 260, easing: 'ease-out' });
      play('alarm');
    }
    if (on && !this.eventOn) {
      this.eventOn = true;
      if (event.kind === BLACKOUT) play('lightsOut');
      if (event.kind === OVERCLOCK) play('turbo');
      if (event.kind === GOLD_RUSH) play('coin');
    }
    box.classList.toggle('on', on);
    const left = on ? (event.to - tick) / (event.to - event.from) : 1 - (event.from - tick) / (2.5 * TICK_RATE);
    $('event-bar').style.width = `${(Math.max(0, Math.min(1, left)) * 100).toFixed(1)}%`;
  }

  #countdown() {
    const { start, tick } = app.scene;
    if (start > tick) {
      const n = Math.ceil((start - tick) / TICK_RATE);
      if (n !== this.beeped) {
        this.beeped = n;
        play('beep');
      }
      this.say(String(n), { ms: 120 });
    } else if (this.beeped > 0) {
      this.beeped = 0;
      play('go');
      this.say('Climb!', { ms: 900 });
    }
  }
}
