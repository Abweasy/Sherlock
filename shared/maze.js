import {
  W, PITCH, CELL_COLS, DX, DY, LEFT, RIGHT, LEAP_ROWS,
} from './constants.js';
import { LEVELS, LEVEL_CELLS, Programme } from './levels.js';
import { mulberry32 } from './rng.js';

const OPEN = 1;
export const DOT = 2;
export const POWER = 4;
const TUNNEL = 8;
export const KEY = 16;
export const PAD = 32;
export const BOOST = 64;
export const CRATE = 128;
export const HEART = 256;
const TAKEN = POWER | KEY | PAD | CRATE | HEART;

export const LEVEL_ROWS = LEVEL_CELLS * PITCH;

const WALL_PIECE = 0;
const UNSET = -1;
const UNKNOWN = 255;
const HALF = CELL_COLS / 2;

/**
 * Endless maze, generated bottom-up and fully determined by its seed.
 *
 * Coarse cells are grouped into random pieces of at most five cells, and
 * corridors run along the borders between different pieces. The number of piece
 * changes around a lattice point can never be exactly one, so dead ends are
 * impossible, and pieces that small cannot contain holes, so every corridor is
 * reachable from every other.
 *
 * Levels follow each other upwards. No piece crosses from one into the next, nor
 * does the casing bulge in there, so each begins with a corridor right across:
 * that is where its gate stands.
 */
export class Maze {
  constructor(seed) {
    this.seed = seed >>> 0;
    this.rows = []; // rows[y] = Uint16Array(W) of flags
    this.ways = []; // ways[y] = Uint8Array(W) of exits, filled in when asked for
    this.random = mulberry32(this.seed);
    this.cells = []; // cells[r][c] = piece id
    this.sizes = [0];
    this.twins = [0]; // the reflection of each piece, where a level has a mirror
    this.programme = new Programme(this.seed);
    this.lastTunnel = 0;
    // The next coarse row to hold one of these.
    this.nextPower = 3;
    this.nextKey = 3;
    this.nextPad = 5;
  }

  ensure(y) {
    while (this.rows.length <= y) this.#emitCellRow(this.rows.length / PITCH);
  }

  /** Which level a row belongs to, counting up from 0 at the bottom. */
  levelOf(y) {
    return Math.max(0, Math.floor(y / LEVEL_ROWS));
  }

  /** What that level is: an index into LEVELS. */
  levelAt(y) {
    return this.programme.at(this.levelOf(y));
  }

  /** And how it plays. */
  rulesAt(y) {
    return LEVELS[this.levelAt(y)];
  }

  /** What is on a tile, all in one go: DOT, POWER, KEY and so on. */
  at(x, y) {
    if (y < 0 || x < 0 || x >= W) return 0;
    this.ensure(y);
    return this.rows[y][x];
  }

  isOpen(x, y) {
    return (this.at(x, y) & OPEN) !== 0;
  }

  hasDot(x, y) {
    return (this.at(x, y) & DOT) !== 0;
  }

  hasPower(x, y) {
    return (this.at(x, y) & POWER) !== 0;
  }

  /** A mystery key: whoever takes it gets a random power. */
  hasKey(x, y) {
    return (this.at(x, y) & KEY) !== 0;
  }

  /** A launch pad: throws players up over the walls. */
  hasPad(x, y) {
    return (this.at(x, y) & PAD) !== 0;
  }

  /** A strip of floor that speeds you along. */
  hasBoost(x, y) {
    return (this.at(x, y) & BOOST) !== 0;
  }

  /** A crate that goes bang a little after it is touched. */
  hasCrate(x, y) {
    return (this.at(x, y) & CRATE) !== 0;
  }

  /** A life. */
  hasHeart(x, y) {
    return (this.at(x, y) & HEART) !== 0;
  }

  /** Where a leap from this tile comes down: the nearest opening a few rows up. */
  leapTarget(x, y) {
    const row = Math.ceil((y + LEAP_ROWS) / PITCH) * PITCH;
    for (let i = 0; i < W; i++) {
      if (this.isOpen(x - i, row)) return [x - i, row];
      if (this.isOpen(x + i, row)) return [x + i, row];
    }
    return [x, y]; // cannot happen: every corridor line has an opening
  }

  /** The wall piece that fills a coarse cell; 0 is the outer casing. */
  pieceAt(c, r) {
    if (c < 0 || r < 0 || c >= CELL_COLS) return WALL_PIECE;
    this.ensure(r * PITCH);
    return this.cells[r][c];
  }

  /** Rows where the maze wraps from one side to the other. */
  isTunnel(y) {
    return (this.at(0, y) & TUNNEL) !== 0;
  }

  canGo(x, y, dir) {
    if (dir < 0) return false;
    if ((dir === LEFT && x === 0) || (dir === RIGHT && x === W - 1)) return this.isTunnel(y);
    return this.isOpen(x + DX[dir], y + DY[dir]);
  }

  /** Every way out of a tile, as a bit for each direction. */
  exits(x, y) {
    while (this.ways.length <= y) this.ways.push(new Uint8Array(W).fill(UNKNOWN));
    const row = this.ways[y];
    if (row[x] === UNKNOWN) {
      let bits = 0;
      for (let dir = 0; dir < 4; dir++) if (this.canGo(x, y, dir)) bits |= 1 << dir;
      row[x] = bits;
    }
    return row[x];
  }

  #cell(c, r) {
    if (r < 0 || c < 0 || c >= CELL_COLS) return WALL_PIECE;
    while (this.cells.length <= r) this.cells.push(new Int32Array(CELL_COLS).fill(UNSET));
    return this.cells[r][c];
  }

  #assignRow(r) {
    const rules = this.rulesAt(r * PITCH);
    const columns = rules.mirror ? HALF : CELL_COLS;
    for (let c = 0; c < columns; c++) {
      if (this.#cell(c, r) !== UNSET) continue;
      const atEdge = c === 0 || c === CELL_COLS - 1;
      if (atEdge && r >= 2 && r % LEVEL_CELLS !== 0 && this.random() < 0.16) {
        this.#set(c, r, WALL_PIECE, rules);
        continue;
      }
      this.#growPiece(c, r, rules, columns);
    }
  }

  #set(c, r, id, rules) {
    this.#cell(c, r);
    this.cells[r][c] = id;
    if (rules.mirror) this.cells[r][CELL_COLS - 1 - c] = this.twins[id];
  }

  #newPiece() {
    this.twins.push(this.sizes.length);
    return this.sizes.push(0) - 1;
  }

  #growPiece(c, r, rules, columns) {
    const { sizes, reach = 1 } = rules;
    const target = sizes[Math.floor(this.random() * sizes.length)];
    const top = Math.min(r + 2, (Math.floor(r / LEVEL_CELLS) + 1) * LEVEL_CELLS - 1);
    const id = this.#newPiece();
    const members = [[c, r]];
    this.cells[r][c] = id;
    while (members.length < target) {
      const options = [];
      let total = 0;
      for (const [mc, mr] of members) {
        for (let d = 0; d < 4; d++) {
          const nc = mc + DX[d];
          const nr = mr + DY[d];
          if (nr < r || nr > top || nc >= columns || this.#cell(nc, nr) !== UNSET) continue;
          total += DX[d] ? 1 : reach;
          options.push([nc, nr, total]);
        }
      }
      if (!options.length) break;
      const roll = this.random() * total;
      const pick = options.find(([, , upTo]) => roll < upTo);
      this.cells[pick[1]][pick[0]] = id;
      members.push(pick);
    }
    this.sizes[id] = members.length;
    const home = members.length === 1 && target > 1 ? this.#absorbSingle(c, r) : id;
    if (!rules.mirror) return;
    if (home === id) this.twins[id] = this.#meets(members) ? id : this.#newPiece();
    for (const [mc, mr] of members) this.#set(mc, mr, home, rules);
  }

  /**
   * Should a piece join up with its reflection? Only where the two would touch
   * along a single stretch, or they could close a ring around something.
   */
  #meets(members) {
    const rows = members.filter(([c]) => c === HALF - 1).map(([, r]) => r);
    if (!rows.length || Math.max(...rows) - Math.min(...rows) !== rows.length - 1) return false;
    return this.random() < 0.6;
  }

  /** Lone cells make fiddly little blocks; fold them into a small neighbour. */
  #absorbSingle(c, r) {
    const own = this.cells[r][c];
    const options = [];
    for (let d = 0; d < 4; d++) {
      const nr = r + DY[d];
      if (Math.floor(nr / LEVEL_CELLS) !== Math.floor(r / LEVEL_CELLS)) continue;
      const id = this.#cell(c + DX[d], nr);
      if (id > 0 && id !== own && this.sizes[id] <= 3) options.push(id);
    }
    if (!options.length) return own;
    const id = options[Math.floor(this.random() * options.length)];
    this.cells[r][c] = id;
    this.sizes[id]++;
    this.sizes[own] = 0;
    return id;
  }

  #emitCellRow(r) {
    this.#assignRow(r);
    const rules = this.rulesAt(r * PITCH);
    const horizontal = (c) => this.#cell(c, r - 1) !== this.#cell(c, r);
    const vertical = (c, row) => this.#cell(c - 1, row) !== this.#cell(c, row);
    const line = new Uint16Array(W);
    const mid = [];
    for (let i = 1; i < PITCH; i++) mid.push(new Uint16Array(W));
    const stretch = (odds) => {
      if (rules.strips && this.random() < odds) return OPEN | BOOST;
      return this.random() < 0.75 ? OPEN | DOT : OPEN;
    };

    const junctions = [];
    for (let c = 0; c <= CELL_COLS; c++) {
      const x = c * PITCH;
      if (c < CELL_COLS && horizontal(c)) {
        const flags = stretch(0.1);
        for (let i = 1; i < PITCH; i++) line[x + i] = flags;
      }
      if (vertical(c, r)) {
        const flags = stretch(0.2);
        for (const row of mid) row[x] = flags;
      }
      const open =
        (c > 0 && horizontal(c - 1)) ||
        (c < CELL_COLS && horizontal(c)) ||
        vertical(c, r) ||
        vertical(c, r - 1);
      if (open) {
        line[x] = this.random() < 0.8 ? OPEN | DOT : OPEN;
        junctions.push(x);
      }
    }

    const place = (flag, spots) => {
      const free = spots.filter((x) => !(line[x] & TAKEN));
      if (free.length) line[free[Math.floor(this.random() * free.length)]] = OPEN | flag;
    };
    if (r >= this.nextPower) {
      place(POWER, junctions);
      this.nextPower = r + 3 + Math.floor(this.random() * 4);
    }
    if (r >= this.nextKey) {
      place(KEY, junctions);
      if (this.random() < 0.4) place(KEY, junctions);
      this.nextKey = r + 2 + Math.floor(this.random() * 3);
    }
    if (r >= this.nextPad) {
      place(PAD, junctions.filter((x) => x > 0 && x < W - 1)); // never in a tunnel mouth
      this.nextPad = r + 4 + Math.floor(this.random() * 4);
    }
    if (rules.keys && this.random() < 0.3) place(KEY, junctions);
    if (rules.crates && this.random() < 0.4) place(CRATE, junctions);
    if (rules.hearts && this.random() < 0.08) place(HEART, junctions);
    const sidesOpen = line[0] & OPEN && line[W - 1] & OPEN;
    if (sidesOpen && r - this.lastTunnel >= 3 && this.random() < 0.4) {
      line[0] |= TUNNEL;
      line[W - 1] |= TUNNEL;
      this.lastTunnel = r;
    }
    this.rows.push(line, ...mid);
  }
}
