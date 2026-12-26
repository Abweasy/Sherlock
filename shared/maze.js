import {
  W, PITCH, CELL_COLS, DX, DY, LEFT, RIGHT, LEAP_ROWS,
} from './constants.js';
import { mulberry32 } from './rng.js';

const OPEN = 1;
const DOT = 2;
const POWER = 4;
const TUNNEL = 8;
const KEY = 16;
const PAD = 32;

const WALL_PIECE = 0;
const UNSET = -1;
const UNKNOWN = 255;
const PIECE_SIZES = [2, 3, 3, 4, 4, 5];

/**
 * Endless maze, generated bottom-up and fully determined by its seed.
 *
 * Coarse cells are grouped into random pieces of at most five cells, and
 * corridors run along the borders between different pieces. The number of piece
 * changes around a lattice point can never be exactly one, so dead ends are
 * impossible, and pieces that small cannot contain holes, so every corridor is
 * reachable from every other.
 */
export class Maze {
  constructor(seed) {
    this.seed = seed >>> 0;
    this.rows = []; // rows[y] = Uint8Array(W) of flags
    this.ways = []; // ways[y] = Uint8Array(W) of exits, filled in when asked for
    this.random = mulberry32(this.seed);
    this.cells = []; // cells[r][c] = piece id
    this.sizes = [0];
    this.lastTunnel = 0;
    // The next coarse row to hold one of these.
    this.nextPower = 3;
    this.nextKey = 3;
    this.nextPad = 5;
  }

  ensure(y) {
    while (this.rows.length <= y) this.#emitCellRow(this.rows.length / PITCH);
  }

  #flags(x, y) {
    if (y < 0 || x < 0 || x >= W) return 0;
    this.ensure(y);
    return this.rows[y][x];
  }

  isOpen(x, y) {
    return (this.#flags(x, y) & OPEN) !== 0;
  }

  hasDot(x, y) {
    return (this.#flags(x, y) & DOT) !== 0;
  }

  hasPower(x, y) {
    return (this.#flags(x, y) & POWER) !== 0;
  }

  /** A mystery key: whoever takes it gets a random power. */
  hasKey(x, y) {
    return (this.#flags(x, y) & KEY) !== 0;
  }

  /** A launch pad: throws players up over the walls. */
  hasPad(x, y) {
    return (this.#flags(x, y) & PAD) !== 0;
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
    return (this.#flags(0, y) & TUNNEL) !== 0;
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
    for (let c = 0; c < CELL_COLS; c++) {
      if (this.#cell(c, r) !== UNSET) continue;
      const atEdge = c === 0 || c === CELL_COLS - 1;
      if (atEdge && r >= 2 && this.random() < 0.16) {
        this.cells[r][c] = WALL_PIECE;
        continue;
      }
      this.#growPiece(c, r);
    }
  }

  #growPiece(c, r) {
    const target = PIECE_SIZES[Math.floor(this.random() * PIECE_SIZES.length)];
    const id = this.sizes.length;
    const members = [[c, r]];
    this.cells[r][c] = id;
    while (members.length < target) {
      const options = [];
      for (const [mc, mr] of members) {
        for (let d = 0; d < 4; d++) {
          const nc = mc + DX[d];
          const nr = mr + DY[d];
          if (nr >= r && nr <= r + 2 && this.#cell(nc, nr) === UNSET) options.push([nc, nr]);
        }
      }
      if (!options.length) break;
      const pick = options[Math.floor(this.random() * options.length)];
      this.cells[pick[1]][pick[0]] = id;
      members.push(pick);
    }
    this.sizes.push(members.length);
    if (members.length === 1) this.#absorbSingle(c, r);
  }

  /** Lone cells make fiddly little blocks; fold them into a small neighbour. */
  #absorbSingle(c, r) {
    const own = this.cells[r][c];
    const options = [];
    for (let d = 0; d < 4; d++) {
      const id = this.#cell(c + DX[d], r + DY[d]);
      if (id > 0 && id !== own && this.sizes[id] <= 3) options.push(id);
    }
    if (!options.length) return;
    const id = options[Math.floor(this.random() * options.length)];
    this.cells[r][c] = id;
    this.sizes[id]++;
    this.sizes[own] = 0;
  }

  #emitCellRow(r) {
    this.#assignRow(r);
    const horizontal = (c) => this.#cell(c, r - 1) !== this.#cell(c, r);
    const vertical = (c, row) => this.#cell(c - 1, row) !== this.#cell(c, row);
    const line = new Uint8Array(W);
    const mid = [];
    for (let i = 1; i < PITCH; i++) mid.push(new Uint8Array(W));

    const junctions = [];
    for (let c = 0; c <= CELL_COLS; c++) {
      const x = c * PITCH;
      if (c < CELL_COLS && horizontal(c)) {
        const flags = this.random() < 0.75 ? OPEN | DOT : OPEN;
        for (let i = 1; i < PITCH; i++) line[x + i] = flags;
      }
      if (vertical(c, r)) {
        const flags = this.random() < 0.75 ? OPEN | DOT : OPEN;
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
      const free = spots.filter((x) => !(line[x] & (POWER | KEY | PAD)));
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
    const sidesOpen = line[0] & OPEN && line[W - 1] & OPEN;
    if (sidesOpen && r - this.lastTunnel >= 3 && this.random() < 0.4) {
      line[0] |= TUNNEL;
      line[W - 1] |= TUNNEL;
      this.lastTunnel = r;
    }
    this.rows.push(line, ...mid);
  }
}
