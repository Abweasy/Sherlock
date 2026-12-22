import { TICK_RATE, UNIT, WU, OUT, NONE } from '../../shared/constants.js';
import { World } from '../../shared/world.js';
import { wrapDelta } from '../../shared/actors.js';

const TICK_MS = 1000 / TICK_RATE;

/** Bots playing on the title screen. Same shape as a Predictor for drawing. */
export class Demo {
  constructor() {
    this.me = 0;
    this.owed = 0;
    this.#restart();
  }

  #restart() {
    const players = [0, 1, 2, 3, 4, 5].map((i) => ({ id: i + 1, name: '', color: i, bot: true }));
    this.world = new World({ seed: Math.floor(Math.random() * 2 ** 31), players });
    this.world.tick = this.world.start;
    this.info = new Map(players.map((p) => [p.id, p]));
    this.trail = new Map();
    // Skip the shuffle at the start line.
    for (let i = 0; i < TICK_RATE * 8 && !this.world.over; i++) this.#advance();
  }

  get maze() { return this.world.maze; }
  get players() { return this.world.players; }
  get bugs() { return this.world.bugs; }
  get glitch() { return this.world.glitch; }
  get tick() { return this.world.tick; }
  get start() { return this.world.start; }

  isEaten(index) {
    return this.world.eaten.has(index);
  }

  #advance() {
    const all = [...this.world.players, ...this.world.bugs];
    for (const e of all) this.trail.set(e, { x: e.x, y: e.y, face: this.trail.get(e)?.face ?? 1 });
    this.world.step();
    this.world.drain();
    for (const e of all) if (e.d !== NONE) this.trail.get(e).face = e.d;
  }

  /** Returns true when a fresh maze has replaced the old one. */
  update(ms) {
    this.owed = Math.min(this.owed + ms, 250);
    for (; this.owed >= TICK_MS; this.owed -= TICK_MS) this.#advance();
    if (!this.world.over) return false;
    this.#restart();
    return true;
  }

  /** Follow the middle of the pack. */
  focus() {
    const rows = this.players.filter((p) => p.st !== OUT).map((p) => p.y / UNIT).sort((a, b) => a - b);
    return rows.length ? rows[rows.length >> 1] : 0;
  }

  #at(e) {
    const t = this.trail.get(e) ?? { x: e.x, y: e.y, face: 1 };
    const back = 1 - this.owed / TICK_MS;
    const jumped = Math.abs(t.y - e.y) > UNIT;
    return {
      x: jumped ? e.x : (e.x + wrapDelta(e.x, t.x) * back + WU) % WU,
      y: jumped ? e.y : e.y + (t.y - e.y) * back,
      face: t.face,
    };
  }

  playerAt(p) { return this.#at(p); }
  bugAt(b) { return this.#at(b); }
}
