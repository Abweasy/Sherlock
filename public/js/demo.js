import {
  TICK_RATE, UNIT, OUT, HATS,
} from '../../shared/constants.js';
import { CHARACTERS } from '../../shared/characters.js';
import { World } from '../../shared/world.js';
import { Trail } from './trail.js';

const TICK_MS = 1000 / TICK_RATE;

const shuffled = (n) => Array.from({ length: n }, (_, i) => i).sort(() => Math.random() - 0.5);

/** A team of bots playing on the title screen. Same shape as a Predictor for drawing. */
export class Demo {
  constructor() {
    this.me = 0;
    this.ours = []; // nobody here is playing
    this.coop = true;
    this.owed = 0;
    this.onStep = () => {}; // told what happened: { events, dots }
    this.#restart();
  }

  #restart() {
    const [hats, cast] = [shuffled(HATS), shuffled(CHARACTERS.length)];
    const players = [0, 1, 2, 3].map((i) => ({ id: i + 1, name: '', color: i, hat: hats[i], ch: cast[i], bot: true }));
    this.world = new World({ seed: Math.floor(Math.random() * 2 ** 31), players, coop: true });
    this.world.tick = this.world.start;
    this.info = new Map(players.map((p) => [p.id, p]));
    this.trail = new Trail();
    this.trail.remember(this);
    // Skip the shuffle at the start line.
    for (let i = 0; i < TICK_RATE * 8 && !this.world.over; i++) this.#advance();
  }

  get maze() { return this.world.maze; }
  get players() { return this.world.players; }
  get bugs() { return this.world.bugs; }
  get things() { return this.world.things; }
  get embers() { return this.world.embers; }
  get slow() { return this.world.slow; }
  get event() { return this.world.event; }
  get glitch() { return this.world.glitch; }
  get tick() { return this.world.tick; }
  get start() { return this.world.start; }

  isEaten(index) {
    return this.world.eaten.has(index);
  }

  #advance() {
    this.trail.remember(this);
    this.world.step();
    this.trail.remember({ players: [], bugs: this.bugs.filter((b) => !this.trail.marks.has(`b${b.id}`)) });
    this.trail.turn(this);
    return this.world.drain();
  }

  /** Returns true when a fresh maze has replaced the old one. */
  update(ms) {
    this.owed = Math.min(this.owed + ms, 250);
    for (; this.owed >= TICK_MS; this.owed -= TICK_MS) this.onStep(this.#advance());
    if (!this.world.over) return false;
    this.#restart();
    return true;
  }

  /** Follow the middle of the pack. */
  focus() {
    const rows = this.players.filter((p) => p.st !== OUT).map((p) => p.y / UNIT).sort((a, b) => a - b);
    return rows.length ? rows[rows.length >> 1] : 0;
  }

  get back() {
    return 1 - Math.min(1, this.owed / TICK_MS);
  }

  playerAt(p) { return this.trail.at(`p${p.id}`, p, this.back); }
  bugAt(b) { return this.trail.at(`b${b.id}`, b, this.back); }
}
