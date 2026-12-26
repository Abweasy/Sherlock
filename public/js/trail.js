import {
  UNIT, WU, NONE, WORM, CRAWLER, LEAP_TICKS, HOP_TICKS,
} from '../../shared/constants.js';
import { wormBody, wrapDelta } from '../../shared/actors.js';

const SNAP = 4 * UNIT; // a jump this large is a teleport, not a step

const wrapX = (x) => ((x % WU) + WU) % WU;
const jumped = (a, b) => Math.abs(wrapDelta(a.x, b.x)) + Math.abs(a.y - b.y) > SNAP;
const blend = (now, before, back) => ({
  x: wrapX(now.x + wrapDelta(now.x, before.x) * back),
  y: now.y + (before.y - now.y) * back,
});

/**
 * Remembers where everything was one tick ago, so it can be drawn smoothly
 * between ticks, plus a small offset that fades out after a correction.
 */
export class Trail {
  constructor() {
    this.marks = new Map(); // entity key -> { x, y, ox, oy, face, body }
  }

  static #entries({ players, bugs }) {
    return [...players.map((p) => [`p${p.id}`, p]), ...bugs.map((b) => [`b${b.id}`, b])];
  }

  /** Call just before the simulation moves everyone. */
  remember(scene) {
    for (const [key, e] of Trail.#entries(scene)) {
      const body = e.k === WORM ? wormBody(e) : null;
      const mark = this.marks.get(key);
      if (mark) Object.assign(mark, { x: e.x, y: e.y, body });
      else this.marks.set(key, { x: e.x, y: e.y, ox: 0, oy: 0, face: e.k === undefined ? 0 : 2, body });
    }
  }

  /** Call just after. */
  turn(scene) {
    for (const [key, e] of Trail.#entries(scene)) if (e.d !== NONE) this.marks.get(key).face = e.d;
  }

  /** Where everything is being drawn, to compare with after a correction. */
  freeze(scene, back) {
    return new Map(Trail.#entries(scene).map(([key, e]) => [key, this.at(key, e, back)]));
  }

  /** Glide from the old drawing positions to the corrected ones. */
  absorb(scene, back, drawn) {
    const live = new Set();
    for (const [key, e] of Trail.#entries(scene)) {
      live.add(key);
      const before = drawn.get(key);
      const mark = this.marks.get(key);
      if (!before || !mark) continue;
      mark.ox = mark.oy = 0;
      const now = this.at(key, e, back);
      if (jumped(now, before)) continue;
      mark.ox = wrapDelta(now.x, before.x);
      mark.oy = before.y - now.y;
    }
    for (const key of this.marks.keys()) if (!live.has(key)) this.marks.delete(key);
  }

  fade(keep) {
    for (const mark of this.marks.values()) {
      mark.ox *= keep;
      mark.oy *= keep;
    }
  }

  /**
   * Where to draw something: `back` is how much of the latest tick is still to
   * come (1 to 0). `lift` is progress through a jump, or 0 on the ground.
   */
  at(key, e, back) {
    const mark = this.marks.get(key);
    let lift = 0;
    if (e.air > 0) lift = 1 - (e.air + back) / LEAP_TICKS;
    else if (e.k === CRAWLER && e.z < 0) lift = 1 - (back - e.z) / HOP_TICKS;
    if (!mark) return { x: e.x, y: e.y, face: 0, lift, body: e.k === WORM ? wormBody(e) : null };
    const spot = jumped(e, mark) ? { x: e.x, y: e.y } : blend(e, mark, back);
    const nudge = (s) => ({ x: wrapX(s.x + mark.ox), y: s.y + mark.oy });
    let body = null;
    if (e.k === WORM) {
      body = wormBody(e).map((part, i) => nudge(mark.body?.[i] ? blend(part, mark.body[i], back) : part));
    }
    return { ...nudge(spot), face: mark.face, lift: Math.max(0, lift), body };
  }
}
