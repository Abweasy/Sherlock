// Words pinned to things in the maze: name tags, points, speech bubbles.
import { ALIVE, UNIT } from '../../shared/constants.js';
import { app, make, setText } from './app.js';
import { colorsOf } from './palette.js';
import { tunnel } from './scene/avatar.js';

const LABELS = 28;
const LABEL_MS = 1000;
const BUBBLE_MS = 2200;
const MARGIN = 48; // px that words keep from the sides

export class Overlay {
  constructor(root, view) {
    this.root = root;
    this.view = view;
    this.labels = Array.from({ length: LABELS }, () => ({ el: this.#pin('label'), age: LABEL_MS }));
    this.next = 0;
    this.tags = new Map(); // player id -> its name tag and speech bubble
  }

  #pin(className) {
    const el = make('div', `pin ${className}`);
    el.hidden = true;
    this.root.append(el);
    return el;
  }

  #place(el, x, row, height, scale = 1) {
    const spot = this.view.project(x, row, height);
    el.hidden = !spot.seen;
    if (spot.seen) {
      const px = Math.max(MARGIN, Math.min(this.view.width - MARGIN, spot.x));
      el.style.transform = `translate(${px.toFixed(1)}px, ${spot.y.toFixed(1)}px) translate(-50%, -50%) scale(${scale.toFixed(3)})`;
    }
  }

  clear() {
    for (const label of this.labels) {
      label.age = LABEL_MS;
      label.el.hidden = true;
    }
    for (const { tag, bubble } of this.tags.values()) {
      tag.remove();
      bubble.remove();
    }
    this.tags.clear();
  }

  /** Text that pops up at a spot, given in units, and drifts away. */
  label(x, y, text, color = '#fff', big = false) {
    const label = this.labels[this.next];
    this.next = (this.next + 1) % LABELS;
    Object.assign(label, { x: tunnel(x / UNIT).x, row: y / UNIT, age: 0, big });
    label.el.textContent = text;
    label.el.style.color = color;
  }

  /** A speech bubble over a player. */
  say(id, text) {
    const tag = this.tags.get(id);
    if (!tag) return;
    tag.bubble.textContent = text;
    tag.speaking = BUBBLE_MS;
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

    for (const p of scene.players) {
      let tag = this.tags.get(p.id);
      if (!tag) this.tags.set(p.id, (tag = { tag: this.#pin('tag'), bubble: this.#pin('bubble'), speaking: 0 }));
      const { name = '', color = 0 } = scene.info.get(p.id) ?? {};
      const shown = p.st === ALIVE;
      const at = scene.playerAt(p);
      const x = tunnel(at.x / UNIT).x;
      const top = this.view.avatars.get(p.id)?.top() ?? 1;
      if (shown && name && p.id !== scene.me) {
        setText(tag.tag, name);
        tag.tag.style.color = colorsOf(color).top;
        this.#place(tag.tag, x, at.y / UNIT, top + 0.75);
      } else {
        tag.tag.hidden = true;
      }
      tag.speaking = Math.max(0, tag.speaking - ms);
      if (shown && tag.speaking > 0) {
        const age = BUBBLE_MS - tag.speaking;
        this.#place(tag.bubble, x, at.y / UNIT, top + 1.7, Math.min(1, age / 90) * Math.min(1, tag.speaking / 120));
      } else {
        tag.bubble.hidden = true;
      }
    }
    for (const [id, { tag, bubble }] of this.tags) {
      if (scene.players.some((p) => p.id === id)) continue;
      tag.remove();
      bubble.remove();
      this.tags.delete(id);
    }
  }
}
