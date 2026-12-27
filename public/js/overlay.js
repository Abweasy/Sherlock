// Words pinned to things in the maze: name tags, points, speech bubbles, and
// arrows to teammates who are out of sight.
import { ALIVE, BUBBLED, TICK_RATE, UNIT } from '../../shared/constants.js';
import {
  app, isMine, isShared, make, setText,
} from './app.js';
import { colorsOf } from './palette.js';
import { tunnel } from './scene/avatar.js';

const LABELS = 28;
const LABEL_MS = 1100;
const SPEECH_MS = 2400;
const MARGIN = 48; // px that words keep from the sides
const TAG = { letter: 9, line: 17 }; // px, roughly
const FRAME = { top: 96, bottom: 170, side: 40 }; // px that arrows keep from the edges

export class Overlay {
  constructor(root, view) {
    this.root = root;
    this.view = view;
    this.labels = Array.from({ length: LABELS }, () => ({ el: this.#pin('label'), age: LABEL_MS }));
    this.next = 0;
    this.pins = new Map(); // player id -> its tag, speech bubble, and arrow
  }

  #pin(className) {
    const el = make('div', `pin ${className}`);
    el.hidden = true;
    this.root.append(el);
    return el;
  }

  /** Put an element over a spot in the maze. Returns whether it is in sight. */
  #place(el, x, row, height, scale = 1, tags = null) {
    const spot = this.view.project(x, row, height);
    el.hidden = !spot.seen;
    if (spot.seen) {
      const px = Math.max(MARGIN, Math.min(this.view.width - MARGIN, spot.x));
      const py = tags ? this.#clear(tags, px, spot.y, el.textContent.length) : spot.y;
      el.style.transform = `translate(${px.toFixed(1)}px, ${py.toFixed(1)}px) translate(-50%, -50%) scale(${scale.toFixed(3)})`;
    }
    return spot.seen;
  }

  /** How high a name can go without covering those of players close by. */
  #clear(tags, px, py, letters) {
    for (const tag of tags) {
      const reach = ((tag.letters + letters) / 2) * TAG.letter;
      if (Math.abs(tag.px - px) < reach && Math.abs(tag.py - py) < TAG.line) py = tag.py - TAG.line;
    }
    tags.push({ px, py, letters });
    return py;
  }

  clear() {
    for (const label of this.labels) {
      label.age = LABEL_MS;
      label.el.hidden = true;
    }
    for (const pins of this.pins.values()) this.#unpin(pins);
    this.pins.clear();
  }

  #unpin({ tag, speech, arrow }) {
    for (const el of [tag, speech, arrow]) el.remove();
  }

  /** Text that pops up at a spot, given in units, and drifts away. */
  label(x, y, text, color = '#fff', big = false) {
    const label = this.labels[this.next];
    this.next = (this.next + 1) % LABELS;
    Object.assign(label, {
      x: tunnel(x / UNIT).x, row: y / UNIT, age: 0, big,
    });
    label.el.textContent = text;
    label.el.style.color = color;
  }

  /** A speech bubble over a player. */
  say(id, text) {
    const pins = this.pins.get(id);
    if (!pins) return;
    pins.speech.textContent = text;
    pins.speaking = SPEECH_MS;
  }

  #pinsFor(id) {
    let pins = this.pins.get(id);
    if (!pins) {
      pins = {
        tag: this.#pin('tag'), speech: this.#pin('speech'), arrow: this.#pin('arrow'), speaking: 0,
      };
      pins.arrow.append(make('i'), make('span'));
      this.pins.set(id, pins);
    }
    return pins;
  }

  /** What to write over somebody, and how. */
  #tagOf(p, name) {
    if (p.st === BUBBLED) return p.bub > 0 ? [String(Math.ceil(p.bub / TICK_RATE)), 'locked'] : [isMine(p.id) && !isShared() ? '' : 'Pop me!', 'poppable'];
    return [isMine(p.id) && !isShared() ? '' : name, ''];
  }

  update(ms) {
    const { scene } = app;
    for (const label of this.labels) {
      if (label.age >= LABEL_MS) continue;
      label.age += ms;
      const t = Math.min(1, label.age / LABEL_MS);
      const pop = t < 0.15 ? 0.6 + (t / 0.15) * 0.7 : 1.3 - Math.min(0.3, (t - 0.15) * 2);
      this.#place(label.el, label.x, label.row, 1 + t * 1.8, pop * (label.big ? 1.35 : 1));
      label.el.style.opacity = t < 0.6 ? 1 : (1 - t) / 0.4;
      if (t === 1) label.el.hidden = true;
    }

    const tags = []; // those placed so far
    for (const p of scene.players) {
      const pins = this.#pinsFor(p.id);
      const { name = '', color = 0 } = scene.info.get(p.id) ?? {};
      const at = scene.playerAt(p);
      const { x } = tunnel(at.x / UNIT);
      const row = at.y / UNIT;
      const here = p.st === ALIVE || p.st === BUBBLED;
      const top = this.view.avatars.get(p.id)?.top() ?? 1;
      const [text, style] = name ? this.#tagOf(p, name) : ['', ''];
      let seen = true;
      if (here && text) {
        setText(pins.tag, text);
        pins.tag.className = `pin tag ${style}`;
        pins.tag.style.color = colorsOf(color).top;
        seen = this.#place(pins.tag, x, row, top + 0.75, 1, tags);
      } else {
        pins.tag.hidden = true;
        seen = this.view.project(x, row).seen;
      }
      pins.speaking = Math.max(0, pins.speaking - ms);
      if (here && pins.speaking > 0) {
        const age = SPEECH_MS - pins.speaking;
        this.#place(pins.speech, x, row, top + 1.7, Math.min(1, age / 90) * Math.min(1, pins.speaking / 120));
      } else {
        pins.speech.hidden = true;
      }
      this.#point(pins.arrow, p, { x, row, color }, here && !!name && scene.coop && !seen);
    }
    for (const [id, pins] of this.pins) {
      if (scene.players.some((p) => p.id === id)) continue;
      this.#unpin(pins);
      this.pins.delete(id);
    }
  }

  /** An arrow at the edge of the screen, with how many rows away a teammate is. */
  #point(el, p, { x, row, color }, shown) {
    el.hidden = !shown;
    if (!shown) return;
    const { width, height } = this.view;
    const spot = this.view.project(x, row, 0.4);
    const px = Math.max(FRAME.side, Math.min(width - FRAME.side, spot.x));
    const py = Math.max(FRAME.top, Math.min(height - FRAME.bottom, spot.y));
    el.classList.toggle('afloat', p.st === BUBBLED);
    el.style.setProperty('--tone', colorsOf(color).top);
    el.style.setProperty('--turn', `${Math.atan2(spot.y - py, spot.x - px).toFixed(3)}rad`);
    el.style.transform = `translate(${px.toFixed(1)}px, ${py.toFixed(1)}px) translate(-50%, -50%)`;
    const away = Math.abs(Math.round(row - (this.view.at?.row ?? row)));
    setText(el.lastChild, p.st === BUBBLED ? 'Help!' : String(away));
  }
}
