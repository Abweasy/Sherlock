// Turns a maze into scenery, a slab of twelve rows at a time: a floor, one
// welded mesh of walls and whatever stands on them, and some print. Every slab
// belongs to one level; how that looks is in levels.js.
import { CELL_COLS, PITCH, W } from '../../../shared/constants.js';
import { LEVELS, MOTHERBOARD } from '../../../shared/levels.js';
import { LEVEL_ROWS } from '../../../shared/maze.js';
import { hash } from '../../../shared/rng.js';
import {
  LABELS, LABEL_COLUMNS, LABEL_ROWS, circuitFloor, labelMaterial, patternFloor, sheetGeometry,
} from './ground.js';
import {
  Kit, Stamper, THREE, brick, glyph, lettering, relief,
} from './kit.js';
import { LOOKS, WALL_TOP } from './levels.js';
import { solidMaterial } from './material.js';
import { portal, pylon } from './props/gates.js';
import * as motherboard from './props/motherboard.js';
import { raise, rgb, wallPieces } from './walls.js';

export const CHUNK = 12; // rows; a level is a whole number of these
const PI = Math.PI;
const FANS = 48;
const PRINT = '#b9b3c4';

/** The numbers that count the rows, in the colour of the level. */
const numerals = new Map();
function digit(n, color) {
  const key = n + color;
  if (!numerals.has(key)) numerals.set(key, new Kit().add(relief(glyph(n), 0.46, 0.05), color, { rough: 0.5, glow: 0.18 }).model());
  return numerals.get(key);
}

/** The models a level needs for itself, made when it first comes into view. */
class Kitbag {
  constructor(look, name) {
    this.pieces = wallPieces(look.wall);
    const [cx, cz] = [(W - 1) / 2, 0];
    this.yard = new Kit().add(new THREE.PlaneGeometry(40, CHUNK).rotateX(-PI / 2), look.yard, { rough: 0.7 }).model();
    this.pylon = pylon(look.signal)();
    const lit = { glow: 0.8, rough: 0.4 };
    const gate = new Kit().add(lettering(name, name.length * 0.62, 0.02), look.signal, { at: [cx, 0.005, cz], ...lit, glow: 0.62 });
    for (const z of [-0.56, 0.56]) gate.add(brick(W - 1, 0.02, 0.05), look.signal, { at: [cx, 0.01, z], ...lit });
    for (const x of [-22, W + 21]) gate.add(brick(39, 0.1, 0.14), look.signal, { at: [x, WALL_TOP + 0.05, 0.5], ...lit });
    this.gate = gate.model();
  }
}

export class Board {
  constructor(anisotropy = 4) {
    this.group = new THREE.Group();
    this.chunks = new Map();
    this.columns = 0; // of big props on either side
    this.stamper = new Stamper(60000, 60000);
    this.signal = { value: new THREE.Color() };
    this.flow = { value: 0 };
    this.walls = LOOKS.map((look) => solidMaterial({ skin: look.skin }));
    this.floors = LOOKS.map(({ floor }) => (floor.circuit ? circuitFloor(anisotropy, this.signal, this.flow) : patternFloor(floor)));
    this.labels = labelMaterial();
    this.bags = [];
    this.blades = new THREE.InstancedMesh(new THREE.BufferGeometry(), this.walls[MOTHERBOARD], FANS);
    this.blades.frustumCulled = false;
    this.group.add(this.blades);
    this.matrix = new THREE.Matrix4();
    this.spin = new THREE.Matrix4();
    // One speck of everything, never seen, so that all of it is compiled early.
    const swatches = new THREE.Group();
    const [solid, sheet] = [new Kit().add(brick(0.1, 0.1, 0.1), '#fff').geometry(), sheetGeometry([0, 0, 0], [0, 0], [0, 0, 0, 0], [0, 0, 0])];
    for (const material of this.walls) swatches.add(new THREE.Mesh(solid, material));
    for (const material of [...this.floors, this.labels]) swatches.add(new THREE.Mesh(sheet, material));
    for (const mesh of swatches.children) mesh.receiveShadow = true;
    swatches.visible = false;
    this.group.add(swatches);
  }

  clear() {
    for (const chunk of this.chunks.values()) this.#drop(chunk);
    this.chunks.clear();
  }

  #drop({ meshes }) {
    for (const mesh of meshes) {
      this.group.remove(mesh);
      mesh.geometry.dispose();
    }
  }

  /**
   * Keep the slabs between two rows built. One new slab per frame is plenty
   * while climbing; `now` builds everything in sight at once.
   */
  show(maze, low, high, { columns, now = false }) {
    if (columns !== this.columns || maze !== this.maze) {
      this.clear();
      this.columns = columns;
      this.maze = maze;
      now = true;
    }
    const first = Math.max(-3, Math.floor(low / CHUNK));
    const last = Math.floor(high / CHUNK);
    for (const [i, chunk] of this.chunks) {
      if (i >= first - 1 && i <= last + 2) continue;
      this.#drop(chunk);
      this.chunks.delete(i);
    }
    for (let i = first; i <= last + 1; i++) {
      if (this.chunks.has(i) || (now && i > last)) continue;
      this.chunks.set(i, this.#build(maze, i));
      if (!now && i > first) break;
    }
  }

  /** `racing` when the computer is overclocked. */
  animate(time, seconds, racing) {
    this.signal.value.set(racing ? '#ffd9a0' : LOOKS[MOTHERBOARD].signal);
    this.flow.value = (this.flow.value + seconds * (racing ? 1.1 : 0.22)) % 1;
    if (!this.blades.geometry.index) {
      this.stamper.clear();
      this.stamper.stamp(motherboard.fanBlades(), 0, 0, 0);
      this.blades.geometry = this.stamper.geometry();
    }
    let n = 0;
    for (const { fans } of this.chunks.values()) {
      for (const [x, y, z, size, speed] of fans) {
        if (n === FANS) break;
        this.matrix.makeTranslation(x, y, z);
        this.matrix.multiply(this.spin.makeRotationY(-time * speed)).scale({ x: size, y: size, z: size });
        this.blades.setMatrixAt(n++, this.matrix);
      }
    }
    this.blades.count = n;
    this.blades.instanceMatrix.needsUpdate = true;
  }

  #build(maze, index) {
    const y0 = index * CHUNK;
    if (y0 >= 0) maze.ensure(y0 + CHUNK + 1);
    const open = (x, y) => (x < 0 || x >= W
      ? x >= -1 && x <= W && y >= 0 && maze.isTunnel(y)
      : y >= 0 && maze.isOpen(x, y));
    const id = maze.levelAt(y0);
    const look = LOOKS[id];
    const bag = (this.bags[id] ??= new Kitbag(look, LEVELS[id].name));
    this.stamper.clear();
    this.fans = [];
    this.prints = [];
    for (let y = y0; y < y0 + CHUNK; y++) {
      for (let x = -2; x <= W + 1; x++) if (!open(x, y)) raise(this.stamper, bag.pieces, open, x, y);
    }
    this.#yard(maze, y0, look, bag);
    if (y0 >= 0) this.#decorate(maze, y0, look);
    if (y0 > 0 && y0 % LEVEL_ROWS === 0) {
      this.stamper.stamp(bag.gate, 0, 0, -y0);
      for (const x of [-1.1, W + 0.1]) this.stamper.stamp(bag.pylon, x, WALL_TOP, -y0 + 0.5);
    }

    const solid = new THREE.Mesh(this.stamper.geometry(), this.walls[id]);
    solid.castShadow = solid.receiveShadow = true;
    const floor = new THREE.Mesh(this.#ground(open, y0, rgb(look.floor.ground)), this.floors[id]);
    floor.receiveShadow = true;
    const meshes = [solid, floor];
    if (this.prints.length) {
      const labels = new THREE.Mesh(this.#printed(), this.labels);
      labels.renderOrder = 1;
      meshes.push(labels);
    }
    for (const mesh of meshes) {
      mesh.matrixAutoUpdate = false;
      this.group.add(mesh);
    }
    return { meshes, fans: this.fans };
  }

  /** Whatever stretches away on both sides of the maze. */
  #yard(maze, y0, look, bag) {
    const middle = -(y0 + CHUNK / 2 - 0.5);
    for (const x of [-22.5, W + 21.5]) this.stamper.stamp(bag.yard, x, WALL_TOP, middle);
    for (let y = Math.max(y0, 1); y < y0 + CHUNK; y++) {
      if (maze.isTunnel(y)) {
        this.stamper.stamp(portal(), -1.02, 0, -y, PI / 2);
        this.stamper.stamp(portal(), W + 0.02, 0, -y, -PI / 2);
      } else if (y % 10 === 0) {
        [...String(y)].forEach((n, i, all) => {
          for (const x of [-2.4, W + 1.4]) this.stamper.stamp(digit(n, look.numbers), x + (i - (all.length - 1) / 2) * 0.42, WALL_TOP, -y);
        });
      }
    }
    for (const side of [-1, 1]) {
      for (let column = 0; column < this.columns; column++) {
        const x = (side < 0 ? -2.6 : W + 1.6) + side * (2.6 + column * 5.4);
        const roll = hash(maze.seed, side + 2, column, y0 / CHUNK + 9);
        if (look === LOOKS[MOTHERBOARD] && roll % 5 === 0) {
          this.stamper.stamp(motherboard.cables(), x, WALL_TOP, middle);
          continue;
        }
        for (const half of [0, 1]) {
          const pick = hash(roll, half);
          const make = look.big[pick % look.big.length];
          const z = -(y0 + 2.5 + half * 6);
          const turn = make.turns ? ((pick >>> 8) % 4) * (PI / 2) : ((pick >>> 8) % 100) / 160 - 0.3;
          this.stamper.stamp(make(), x, WALL_TOP, z, turn);
          if (make === motherboard.bigFan) this.fans.push([x, WALL_TOP + 0.52, z, 3.7, 5]);
          if (make === motherboard.processor) this.#print(pick >>> 5, x, WALL_TOP + 0.415, z, 2.1, '#5b626d', turn);
        }
      }
    }
  }

  /** Dress the walls: long things where two cells join, small ones elsewhere. */
  #decorate(maze, y0, look) {
    const { seed } = maze;
    const same = (c, r, c2, r2) => c2 < CELL_COLS && maze.pieceAt(c, r) === maze.pieceAt(c2, r2);
    const wish = (c, r) => (c < 0 || c >= CELL_COLS || r < 0 ? 0 : hash(seed, c, r, 77) % 5); // 1 right, 2 up
    const takenFromLeft = (c, r) => wish(c - 1, r) === 1 && same(c - 1, r, c, r);
    const takenFromBelow = (c, r) => wish(c, r - 1) === 2 && same(c, r - 1, c, r) && !takenFromLeft(c, r);
    const free = (c, r) => ![1, 2].includes(wish(c, r));

    for (let r = y0 / PITCH; r < (y0 + CHUNK) / PITCH; r++) {
      for (let c = 0; c < CELL_COLS; c++) {
        const x = c * PITCH + 1.5;
        const z = -(r * PITCH + 1.5);
        const roll = hash(seed, c, r, 5);
        const [a, b] = [roll % 97, (roll >>> 9) % 101];
        const right = wish(c, r) === 1 && same(c, r, c + 1, r) && free(c + 1, r);
        const up = wish(c, r) === 2 && same(c, r, c, r + 1) && free(c, r + 1) && !takenFromLeft(c, r + 1);
        if (right || up) {
          const make = look.long[a % look.long.length];
          const [px, pz] = right ? [x + 1.5, z] : [x, z - 1.5];
          this.stamper.stamp(make(), px, WALL_TOP, pz, right ? 0 : PI / 2);
          if (make === motherboard.longChip) this.#print(b, px, WALL_TOP + 0.296, pz, 1.9, PRINT, right ? 0 : PI / 2);
          continue;
        }
        if (free(c, r) && (takenFromLeft(c, r) || takenFromBelow(c, r))) continue;
        if (a % 9 === 0) {
          // Some room to breathe.
          if (look !== LOOKS[MOTHERBOARD]) continue;
          if (b % 2) this.#print(a + b, x, WALL_TOP + 0.004, z, 1.25, look.numbers, 0);
          else this.stamper.stamp(motherboard.vent(), x, WALL_TOP, z);
          continue;
        }
        const make = look.small[a % look.small.length];
        this.stamper.stamp(make(), x, WALL_TOP, z, make.turns ? (b % 4) * (PI / 2) : 0);
        if (make === motherboard.chip) this.#print(b, x, WALL_TOP + 0.176, z, 0.72, PRINT, 0);
        if (make === motherboard.fanFrame) this.fans.push([x, WALL_TOP + 0.01, z, 1, 9 + (b % 5)]);
      }
    }
  }

  #print(n, x, y, z, width, color, yaw) {
    this.prints.push([n % LABELS.length, x, y, z, width, rgb(color), yaw]);
  }

  #printed() {
    const at = [];
    const uv = [];
    const tint = [];
    const index = [];
    this.prints.forEach(([n, x, y, z, width, color, yaw], i) => {
      const u = (n % LABEL_COLUMNS) / LABEL_COLUMNS;
      const v = 1 - (Math.floor(n / LABEL_COLUMNS) + 1) / LABEL_ROWS;
      for (const [cx, cy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const px = (cx * width) / 2;
        const pz = (-cy * width) / 8;
        at.push(x + px * Math.cos(yaw) + pz * Math.sin(yaw), y, z - px * Math.sin(yaw) + pz * Math.cos(yaw));
        uv.push(u + (cx > 0 ? 1 / LABEL_COLUMNS : 0), v + (cy > 0 ? 1 / LABEL_ROWS : 0));
        tint.push(...color, 235);
      }
      index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
    });
    return sheetGeometry(at, uv, tint, index);
  }

  /** The floor, darker where it meets a wall; its shading can tell by how much. */
  #ground(open, y0, color) {
    const at = [];
    const uv = [];
    const tint = [];
    const index = [];
    const left = -3;
    const columns = (W + 4) * 2 + 1;
    const solid = (x, y) => (open(Math.round(x), Math.round(y)) ? 0 : 1);
    for (let j = 0; j <= CHUNK * 2; j++) {
      const y = y0 - 0.5 + j / 2;
      for (let i = 0; i < columns; i++) {
        const x = left + i / 2;
        const walls = solid(x - 0.35, y - 0.35) + solid(x + 0.35, y - 0.35) + solid(x - 0.35, y + 0.35) + solid(x + 0.35, y + 0.35);
        const light = 1 - walls * 0.14;
        at.push(x, 0, -y);
        uv.push(x / CHUNK, y / CHUNK);
        tint.push(color[0] * light, color[1] * light, color[2] * light, 255 * light);
        if (i && j) {
          const k = j * columns + i;
          index.push(k - columns - 1, k - columns, k, k - columns - 1, k, k - 1);
        }
      }
    }
    return sheetGeometry(at, uv, tint, index);
  }
}
