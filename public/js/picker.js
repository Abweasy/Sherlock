// Choosing who to play as: one card for each person on this device, and
// everybody's portrait underneath.
import { CHARACTERS } from '../../shared/characters.js';
import {
  UP, RIGHT, DOWN, LEFT,
} from '../../shared/constants.js';
import {
  $, make, setText,
} from './app.js';
import { play } from './audio.js';
import { HATS, progress, unlocked } from './hats.js';
import { withKeys } from './hud.js';
import { keepLook, lookOf } from './looks.js';
import { colorsOf, MOVE_COLORS } from './palette.js';
import { PICTURES } from './studio.js';

const COUNT = CHARACTERS.length;
/** How each of two people on one device plays. */
const CONTROLS = {
  keys: ['WASD, Space and E, or a gamepad', 'Arrows, Enter and right Shift, or a gamepad'],
  touch: ['Left half of the screen', 'Right half of the screen'],
};

export class Picker {
  constructor(studio) {
    this.studio = studio;
    this.cards = [];
    this.turn = 0; // whom a click on a portrait is for
    this.done = null; // what to do once everyone has chosen
    this.onChange = () => {}; // told whenever somebody changes something
    this.faces = CHARACTERS.map(({ name }, ch) => {
      const button = make('button', 'face');
      button.type = 'button';
      const canvas = make('canvas');
      canvas.setAttribute('aria-hidden', 'true');
      button.append(canvas, make('span', '', name));
      button.addEventListener('click', () => {
        this.#choose(this.turn, ch);
        if (this.cards.length > 1) this.#pass(1 - this.turn);
      });
      return { button, canvas };
    });
    $('roster').replaceChildren(...this.faces.map(({ button }) => button));
    $('picked').addEventListener('click', () => this.finish());
    $('picker-close').addEventListener('click', () => $('picker').close());
    $('picker').addEventListener('close', () => (this.done = null));
  }

  get isOpen() {
    return $('picker').open;
  }

  /**
   * Let `people` persons choose, in these `colors`, and unless `named` is false
   * say what they are called. `action` is what the big button says, and `done`
   * runs when it is pressed; closing the window any other way does not.
   */
  open({
    people = 1, colors = [0, 1], named = true, action = 'Done', note = '', done = () => {},
  }) {
    this.done = done;
    this.turn = 0;
    this.colors = colors;
    this.named = named;
    this.people = people;
    this.cards = Array.from({ length: people }, (_, who) => this.#card(who));
    $('pickers').replaceChildren(...this.cards.map(({ el }) => el));
    $('picker').classList.toggle('pair', people > 1);
    setText($('picked'), action);
    setText($('picker-note'), note);
    this.faces.forEach(({ canvas }, ch) => this.studio.icon(canvas, ...PICTURES.player(ch, colors[0])));
    this.#paint();
    $('picker').showModal();
    $('picked').focus({ preventScroll: true });
  }

  finish() {
    const { done } = this;
    $('picker').close();
    done?.();
  }

  /** What the mirrors should show. */
  mirrors() {
    if (!this.isOpen) return [];
    return this.cards.map(({ canvas, hat }, who) => {
      const { name, ch } = lookOf(who);
      return { canvas, look: { name: name.trim() || (this.people > 1 ? `${who + 1}` : 'Guest'), ch, hat, color: this.colors[who] } };
    });
  }

  /** A direction from someone's keys or gamepad. */
  steer(who, dir) {
    if (!this.cards[who]) return;
    const { ch } = lookOf(who);
    const across = getComputedStyle($('roster')).gridTemplateColumns.split(' ').length;
    const step = { [UP]: -across, [DOWN]: across, [LEFT]: -1, [RIGHT]: 1 }[dir];
    this.#choose(who, (ch + step + COUNT * 2) % COUNT);
  }

  #card(who) {
    const el = $('pick').content.firstElementChild.cloneNode(true);
    const part = (name) => el.querySelector(`.${name}`);
    const look = lookOf(who);
    const card = {
      el, part, canvas: part('mirror'), hat: look.hat, // the hat in the mirror, which may still be locked
    };
    const pair = this.people > 1;
    const name = part('call');
    name.hidden = !this.named;
    name.value = look.name;
    name.placeholder = pair ? `Player ${who + 1}` : 'Your name';
    name.setAttribute('aria-label', pair ? `Name of player ${who + 1}` : 'Your name');
    name.addEventListener('input', () => {
      keepLook(who, { name: name.value });
      this.onChange(who);
    });
    name.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      name.blur();
    });
    setText(part('keys'), pair ? CONTROLS[withKeys() ? 'keys' : 'touch'][who] : '');
    el.style.setProperty('--own', colorsOf(this.colors[who]).top);
    el.addEventListener('pointerdown', () => this.#pass(who));
    for (const [side, step] of [['back', -1], ['next', 1]]) {
      part(side).addEventListener('click', () => this.#tryHat(who, step));
    }
    return card;
  }

  #choose(who, ch) {
    keepLook(who, { ch });
    play('tick');
    this.studio.spin(who);
    this.#paint();
    this.onChange(who);
  }

  #tryHat(who, step) {
    const card = this.cards[who];
    card.hat = (card.hat + step + HATS.length) % HATS.length;
    play('tick');
    this.studio.spin(who);
    if (unlocked(card.hat)) {
      keepLook(who, { hat: card.hat });
      this.onChange(who);
    }
    this.#paint();
  }

  /** Make it somebody's turn to click a portrait. */
  #pass(who) {
    this.turn = who;
    this.#paint();
  }

  #paint() {
    this.cards.forEach(({ el, part, hat }, who) => {
      const { ch } = lookOf(who);
      const { name, move, text } = CHARACTERS[ch];
      setText(part('role'), name);
      setText(part('move'), move);
      part('move').style.background = MOVE_COLORS[ch];
      setText(part('does'), text);
      setText(part('hat'), HATS[hat].name);
      const open = unlocked(hat);
      setText(part('how'), open ? '' : `${HATS[hat].how} (${progress(hat)} of ${HATS[hat].goal})`);
      el.classList.toggle('locked', !open);
      el.classList.toggle('turn', this.cards.length > 1 && who === this.turn);
    });
    this.faces.forEach(({ button }, ch) => {
      const by = this.cards.map((_, who) => who).filter((who) => lookOf(who).ch === ch);
      button.setAttribute('aria-pressed', String(by.length > 0));
      button.style.setProperty('--first', by.length ? colorsOf(this.colors[by[0]]).top : 'transparent');
      button.style.setProperty('--second', by.length ? colorsOf(this.colors[by.at(-1)]).top : 'transparent');
    });
  }
}
