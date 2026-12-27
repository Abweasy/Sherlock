// Everything drawn over the maze during a round.
import {
  UNIT, TICK_RATE, ALIVE, OUT, BUBBLED, MOVE_COST, HAUNT_TICKS, START_LIVES, TEAM_LIVES, STREAK_STEP, STREAK_MAX,
  OVERCLOCK, BLACKOUT, GOLD_RUSH, SWARM, KEY_DROP,
} from '../../shared/constants.js';
import { slowed } from '../../shared/actors.js';
import { CHARACTERS } from '../../shared/characters.js';
import { WARNING } from '../../shared/happenings.js';
import { ITEMS } from '../../shared/items.js';
import { LEVELS } from '../../shared/levels.js';
import { multiplier } from '../../shared/world.js';
import {
  $, app, isMine, isShared, make, setText,
} from './app.js';
import { mood, play } from './audio.js';
import { career } from './hats.js';
import { colorsOf, MOVE_COLORS } from './palette.js';
import { LOOKS } from './scene/levels.js';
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
const WORRY = 12; // rows from the glitch at which to start worrying
const BARS = 5;
const NOVICE = 3; // rounds for which the buttons are explained
/** What to press for a move and for a special key, alone and as a pair. */
const KEYS = [{ go: 'Space', use: 'E' }, { go: 'Enter', use: 'Shift' }];

const mouse = matchMedia('(hover: hover) and (pointer: fine)');
export const withKeys = () => mouse.matches;

/** What to call someone. "You" only works while one person looks at the screen. */
export function nameOf(id, start = true) {
  if (isMine(id) && !isShared()) return start ? 'You' : 'you';
  return app.scene.info.get(id)?.name || 'Someone';
}
export const colorOf = (id) => colorsOf(app.scene.info.get(id)?.color ?? 0);

const children = (element, count) => {
  while (element.children.length < count) element.append(make('i'));
  while (element.children.length > count) element.lastChild.remove();
  return [...element.children];
};

/** The buttons, streak and advice of one of the people on this device. */
class Hand {
  constructor(who, id, { studio, press, haunts }) {
    Object.assign(this, {
      who, id, studio, haunts,
    });
    this.el = $('hand').content.firstElementChild.cloneNode(true);
    this.part = (name) => (this.parts[name] ??= this.el.querySelector(`.${name}`));
    this.parts = {};
    this.item = -1;
    this.level = 1;
    this.charged = false;
    this.move = -1;
    this.tipUntil = 0;
    this.news = '';
    setText(this.part('who'), isShared() ? app.scene.info.get(id).name : '');
    this.part('who').style.background = colorOf(id).top;
    setText(this.part('go-key'), KEYS[who].go);
    setText(this.part('use-key'), KEYS[who].use);
    children(this.part('streak-bar'), BARS);
    press(this.part('go'), 'go', who);
    press(this.part('use'), 'use', who);
    $('hands').append(this.el);
  }

  tip(title, text, ms = 4200) {
    this.news = [title, text];
    this.tipUntil = performance.now() + ms;
  }

  /** What matters most right now. */
  #advice(self, now) {
    const { scene } = app;
    if (self.st === BUBBLED) {
      return self.bub > 0 ? ['Bubbled!', 'It can be popped in a moment.'] : ['You’re in a bubble.', 'Steer it to a teammate, who can pop it.'];
    }
    if (self.st === OUT) return isShared() && !scene.coop ? ['You’re out.', this.haunts(this.id, now)] : null;
    const stuck = scene.coop && scene.players.find((p) => p.st === BUBBLED);
    if (stuck) return [`${nameOf(stuck.id)} is in a bubble.`, 'Run into it to pop it.'];
    return now < this.tipUntil ? this.news : null;
  }

  paint(self, now, label) {
    const level = multiplier(self.str);
    setText(this.part('streak-by'), `×${level}`);
    const lit = level === STREAK_MAX ? BARS : ((self.str % STREAK_STEP) / STREAK_STEP) * BARS;
    [...this.part('streak-bar').children].forEach((bit, i) => bit.classList.toggle('lit', i < lit));
    this.el.classList.toggle('hot', level >= 3);
    if (level > this.level) {
      play('step', 1, level);
      label(self, `×${level}`, '#ffd93b');
    }
    this.level = level;

    const { move } = CHARACTERS[self.ch];
    const go = this.part('go');
    if (self.ch !== this.move) {
      this.move = self.ch;
      setText(this.part('go-name'), move);
      go.style.setProperty('--tone', MOVE_COLORS[self.ch]);
    }
    const fill = self.charge / MOVE_COST;
    go.style.setProperty('--fill', fill.toFixed(3));
    go.classList.toggle('ready', fill >= 1);
    if (fill >= 1 && !this.charged) {
      play('charged');
      if (career.rounds < NOVICE) this.tip(`${move} is ready.`, `${CHARACTERS[self.ch].text}${withKeys() ? ` Press ${KEYS[this.who].go}.` : ''}`);
    }
    this.charged = fill >= 1;

    if (self.item !== this.item) {
      const fresh = self.item > 0 && this.item >= 0;
      this.item = self.item;
      const use = this.part('use');
      use.classList.toggle('ready', self.item > 0);
      use.setAttribute('aria-label', self.item ? `Use ${ITEMS[self.item].name}` : 'No special key');
      setText(this.part('use-name'), self.item ? ITEMS[self.item].name : '');
      this.studio.icon(this.part('use-icon'), ...PICTURES.item(self.item));
      if (fresh) {
        use.animate?.([{ transform: 'scale(1.4) rotate(-10deg)' }, { transform: 'scale(1)' }], { duration: 380, easing: 'ease-out' });
        const { name, text } = ITEMS[self.item];
        this.tip(`${name}.`, `${text}${withKeys() ? ` Press ${KEYS[this.who].use}.` : ''}`);
      }
    }

    this.el.classList.toggle('away', self.st !== ALIVE);
    const advice = this.#advice(self, now);
    const tip = this.part('tip');
    tip.hidden = !advice;
    if (!advice) return;
    setText(this.part('tip-title'), advice[0]);
    setText(this.part('tip-text'), advice[1]);
  }
}

export class Hud {
  /** `press(element, button, who)` wires up the buttons on screen. */
  constructor(studio, press) {
    this.studio = studio;
    this.press = press;
    this.hands = [];
    this.chips = new Map(); // player id -> its marker on the height gauge
    this.reset();
  }

  reset() {
    this.banner = { text: '', until: 0 };
    this.level = -1; // the stretch of maze we last announced
    this.beeped = 0;
    this.eventKey = '';
    this.eventOn = false;
    this.ranksKey = '';
    this.hauntAt = new Map(); // player id -> when they may next drop a bug
    this.hands = [];
    this.chips.clear();
    $('hands').replaceChildren();
    $('track').replaceChildren($('rise'));
    $('feed').replaceChildren();
    $('danger').style.opacity = 0;
  }

  /** Give everyone on this device their buttons. */
  seat() {
    const kit = { studio: this.studio, press: this.press, haunts: (id, now) => this.#haunts(id, now) };
    this.hands = app.scene.hands.map(({ id }, who) => new Hand(who, id, kit));
  }

  /** Big words in the middle. */
  say(text, {
    ms = 1500, note = false, tone = '#fff', sub = '',
  } = {}) {
    if (this.banner.text !== text) {
      $('banner').animate?.([{ transform: 'scale(0.7)' }, { transform: 'scale(1.08)' }, { transform: 'scale(1)' }], 260);
    }
    this.banner = {
      text, note, tone, sub, until: performance.now() + ms,
    };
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

  /** Advice for everyone on this device. */
  tip(...words) {
    for (const hand of this.hands) hand.tip(...words);
  }

  flash(color) {
    $('flash').style.background = color;
    $('flash').animate?.([{ opacity: 0.4 }, { opacity: 0 }], { duration: 380, easing: 'ease-out' });
  }

  /** `target` is whoever the camera follows; `label` puts words over someone. */
  paint(target, now, label) {
    const { scene } = app;
    const { ours } = scene;
    const running = ours.filter((p) => p.st !== OUT);
    const out = !running.length;
    // Whoever is lowest has the most to fear.
    const lowest = running.reduce((a, b) => (b.y < a.y ? b : a), running[0] ?? target);
    const gap = (lowest.y - scene.glitch) / UNIT;
    const danger = Math.max(0, Math.min(1, 1 - (gap - 3) / (WORRY - 3)));

    this.#stats(ours);
    $('hands').hidden = out;
    for (const hand of this.hands) {
      const self = scene.player(hand.id);
      if (self) hand.paint(self, now, label);
    }
    this.#ghost(out, target, now, ours);
    this.#gauge();
    this.#ranks();
    this.#event();
    this.#countdown();
    this.#levels(running[0] ? Math.max(...running.map((p) => p.y)) / UNIT : target.y / UNIT);

    setText($('margin'), gap < WORRY && !out && lowest.st === ALIVE ? `Glitch ${Math.max(0, Math.floor(gap))} below` : '');
    $('margin').classList.toggle('close', gap < 6);
    $('danger').style.opacity = out ? 0 : danger;
    document.body.classList.toggle('slowed', slowed(scene));
    const on = scene.event && scene.tick >= scene.event.from ? scene.event.kind : 0;
    mood({
      playing: true, danger, fast: on === OVERCLOCK, dark: on === BLACKOUT, slow: slowed(scene), level: scene.maze.levelAt(target.y / UNIT),
    });
  }

  paintBanner(now) {
    const showing = now < this.banner.until;
    setText($('banner-text'), showing ? this.banner.text : '');
    setText($('banner-sub'), showing ? this.banner.sub ?? '' : '');
    $('banner').classList.toggle('note', !!this.banner.note);
    $('banner').style.color = this.banner.tone ?? '#fff';
  }

  /** Lives, points and height: the team's in co-op, or else your own. */
  #stats(ours) {
    const { scene } = app;
    const { coop } = scene;
    $('stats').hidden = !ours.length || (isShared() && !coop);
    if ($('stats').hidden) return;
    const [self] = ours;
    const lives = coop ? scene.lives : self.lives;
    children($('lives'), Math.max(lives, coop ? TEAM_LIVES : START_LIVES)).forEach((pip, i) => {
      pip.style.background = i < lives ? (coop ? '#ff5f96' : colorOf(self.id).top) : '';
      pip.classList.toggle('gone', i >= lives);
    });
    $('lives').classList.toggle('hearts', coop);
    $('lives').setAttribute('aria-label', `${lives} ${coop ? 'team lives' : 'lives'} left`);
    setText($('score-of'), coop ? 'Team score' : 'Score');
    setText($('score'), coop ? scene.players.reduce((sum, p) => sum + p.score, 0) : self.score);
    setText($('height'), coop ? Math.max(...scene.players.map((p) => p.row)) : self.row);
  }

  #levels(row) {
    const { maze, tick, start } = app.scene;
    const n = maze.levelOf(row);
    if (n <= this.level || tick < start + TICK_RATE * 1.4) return;
    this.level = n;
    const id = maze.levelAt(row);
    this.say(LEVELS[id].name, {
      note: true, ms: 3200, sub: LEVELS[id].hint, tone: LOOKS[id].signal,
    });
    if (n > 0) play('level');
  }

  /** How long until someone who is out may drop another bug. */
  #haunts(id, now) {
    const wait = Math.ceil(((this.hauntAt.get(id) ?? 0) - now) / 1000);
    return wait > 0 ? `Next bug in ${wait}` : `${withKeys() ? 'Click' : 'Tap'} the maze to drop a bug on them`;
  }

  mayHaunt(id) {
    return performance.now() >= (this.hauntAt.get(id) ?? 0);
  }

  haunted(id) {
    this.hauntAt.set(id, performance.now() + (HAUNT_TICKS / TICK_RATE) * 1000);
  }

  /** For whoever is out: whom they are watching, and how to be a nuisance. */
  #ghost(out, target, now, ours) {
    $('ghost').hidden = !out;
    if (!out) return;
    const { info, players } = app.scene;
    setText($('watching'), `Watching ${info.get(target.id)?.name ?? ''}`);
    $('skip').hidden = !ours.length || players.some((p) => p.st !== OUT && !info.get(p.id)?.bot);
    setText($('haunt'), ours.length ? this.#haunts(ours[0].id, now) : '');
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
      chip.classList.toggle('me', isMine(p.id));
      chip.classList.toggle('afloat', p.st === BUBBLED);
      chip.hidden = p.st === OUT;
      chip.style.bottom = at(p.y / UNIT);
    }
  }

  /** Who is still in it: by height, or in co-op by who has done the most. */
  #ranks() {
    const { scene } = app;
    const { coop, info } = scene;
    const sorted = [...scene.players].sort((a, b) => (coop
      ? b.score - a.score
      : (a.st === OUT) - (b.st === OUT) || b.row - a.row));
    const key = sorted.map((p) => `${p.id}:${coop ? p.score : p.lives}:${p.st}:${info.get(p.id)?.name}`).join();
    if (key === this.ranksKey) return;
    this.ranksKey = key;
    $('ranks').replaceChildren(...sorted.map((p) => {
      const li = make('li', [isMine(p.id) && 'me', p.st === OUT && 'out', p.st === BUBBLED && 'afloat'].filter(Boolean).join(' '));
      const chip = make('span', 'chip');
      chip.style.background = colorOf(p.id).top;
      const detail = make('span', coop ? 'points' : 'pips', coop ? (p.st === BUBBLED ? 'bubble!' : String(p.score)) : '');
      if (!coop) children(detail, Math.max(0, p.lives));
      li.append(chip, make('span', 'name', info.get(p.id)?.name), detail);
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
      box.animate?.([{ transform: 'translate(-50%, -140%)' }, { transform: 'translate(-50%, 0)' }], { duration: 320, easing: 'ease-out' });
      play('alarm');
    }
    if (on && !this.eventOn) {
      this.eventOn = true;
      if (event.kind === BLACKOUT) play('lightsOut');
      if (event.kind === OVERCLOCK) play('turbo');
      if (event.kind === GOLD_RUSH) play('coin');
    }
    box.classList.toggle('on', on);
    const left = on ? (event.to - tick) / (event.to - event.from) : 1 - (event.from - tick) / WARNING;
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
      this.say('Climb!', { ms: 1000 });
    }
  }
}
