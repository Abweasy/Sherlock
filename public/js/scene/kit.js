// A small modelling kit: shapes, and a way to weld many of them into a single
// mesh in which every part keeps its own colour and finish.
import * as THREE from '../../vendor/three/three.module.min.js';

export { THREE };

/* ---- shapes; all are centred unless they say otherwise ---- */

/** One with sharp edges. */
export const brick = (w, h, d) => new THREE.BoxGeometry(w, h, d);

/** A box with rounded edges. */
export function box(w, h, d, r = 0.05, seg = 1) {
  r = Math.min(r, w / 2, h / 2, d / 2);
  const n = seg * 2 + 1;
  const g = new THREE.BoxGeometry(1, 1, 1, n, n, n);
  const { position, normal } = g.attributes;
  const half = [w / 2 - r, h / 2 - r, d / 2 - r];
  const out = new THREE.Vector3();
  const side = [0, 0, 0];
  for (let i = 0; i < position.count; i++) {
    for (let a = 0; a < 3; a++) {
      const k = Math.round((position.getComponent(i, a) + 0.5) * n);
      side[a] = k <= seg ? -1 : 1;
      out.setComponent(a, (k <= seg ? k - seg : k - seg - 1) / seg);
    }
    out.normalize();
    normal.setXYZ(i, out.x, out.y, out.z);
    position.setXYZ(i, side[0] * half[0] + out.x * r, side[1] * half[1] + out.y * r, side[2] * half[2] + out.z * r);
  }
  return g;
}

/**
 * Rounded rectangles stacked into a solid: each ring is [y, width, depth, corner].
 * Repeat a ring to get a crisp edge there; everything else is smoothed.
 */
export function loft(rings, corner = 4) {
  const per = 4 * (corner + 1);
  const at = [];
  const index = [];
  for (const [y, w, d, r] of rings) {
    for (let q = 0; q < 4; q++) {
      const cx = (q === 0 || q === 3 ? 1 : -1) * (w / 2 - r);
      const cz = (q < 2 ? 1 : -1) * (d / 2 - r);
      for (let i = 0; i <= corner; i++) {
        const angle = ((q + i / corner) * Math.PI) / 2;
        at.push(cx + Math.cos(angle) * r, y, cz + Math.sin(angle) * r);
      }
    }
  }
  const same = (a, b) => a.every((v, i) => v === b[i]);
  for (let k = 0; k + 1 < rings.length; k++) {
    if (same(rings[k], rings[k + 1])) continue;
    for (let j = 0; j < per; j++) {
      const a = k * per + j;
      const b = k * per + ((j + 1) % per);
      index.push(a, a + per, b, b, a + per, b + per);
    }
  }
  const cap = (k, up) => {
    const centre = at.length / 3;
    at.push(0, rings[k][0], 0);
    for (let j = 0; j < per; j++) {
      const a = k * per + j;
      const b = k * per + ((j + 1) % per);
      index.push(centre, up ? b : a, up ? a : b);
    }
  };
  cap(0, false);
  cap(rings.length - 1, true);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** The same with circles: each ring is [y, radius]. */
export const turned = (rings, sides = 16) =>
  loft(rings.map(([y, r]) => [y, r * 2, r * 2, r]), Math.max(1, Math.round(sides / 4)));

/** A plain cylinder standing on y = 0, with a slightly eased top edge. */
export const post = (r, h, sides = 12, ease = Math.min(r, h) * 0.15) =>
  turned([[0, r], [h - ease, r], [h, r - ease], [h, r - ease]], sides);

export const ball = (r, w = 14, h = 10) => new THREE.SphereGeometry(r, w, h);
export const dome = (r, w = 14, h = 6) => new THREE.SphereGeometry(r, w, h, 0, Math.PI * 2, 0, Math.PI / 2);
export const hoop = (r, thick, sides = 24, round = 8, arc = Math.PI * 2) =>
  new THREE.TorusGeometry(r, thick, round, sides, arc).rotateX(Math.PI / 2);
export const spike = (r, h, sides = 10) => new THREE.ConeGeometry(r, h, sides).translate(0, h / 2, 0);

/** A bent rod through the given points, tapering from one radius to another. */
export function rod(points, from, to = from, sides = 6, steps = 10) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  const g = new THREE.TubeGeometry(curve, steps, 1, sides);
  const { position } = g.attributes;
  const centre = new THREE.Vector3();
  const v = new THREE.Vector3();
  for (let i = 0; i <= steps; i++) {
    curve.getPointAt(i / steps, centre);
    const r = from + (to - from) * (i / steps);
    for (let j = 0; j <= sides; j++) {
      const k = i * (sides + 1) + j;
      v.fromBufferAttribute(position, k).sub(centre).multiplyScalar(r).add(centre);
      position.setXYZ(k, v.x, v.y, v.z);
    }
  }
  return g;
}

/**
 * A piece of cloth hanging from y = 0, facing -z, seen from both sides. It
 * flares from one width to another and falls in `folds`, `deep` tiles deep.
 */
export function cloth(top, bottom, length, { folds = 2, deep = 0.05, across = 14, down = 6 } = {}) {
  const at = [];
  const index = [];
  for (let j = 0; j <= down; j++) {
    const v = j / down;
    const half = (top + (bottom - top) * v) / 2;
    for (let i = 0; i <= across; i++) {
      const u = (i / across) * 2 - 1;
      at.push(u * half, -v * length, Math.sin(u * folds * Math.PI + v) * deep * (0.35 + v) - (1 - u * u) * 0.05);
    }
  }
  const row = across + 1;
  for (let j = 0; j < down; j++) {
    for (let i = 0; i < across; i++) {
      const a = j * row + i;
      index.push(a, a + 1, a + row, a + 1, a + row + 1, a + row);
    }
  }
  // A second skin just inside, facing the other way.
  const count = at.length / 3;
  const inside = index.length;
  for (let i = 0; i < count * 3; i += 3) at.push(at[i], at[i + 1], at[i + 2] + 0.012);
  for (let i = 0; i < inside; i += 3) index.push(count + index[i], count + index[i + 2], count + index[i + 1]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** Shade a shape smoothly wherever its faces meet at less than `crease` radians. */
export function soften(shape, crease = 0.9) {
  const g = shape.index ? shape.toNonIndexed() : shape;
  g.computeVertexNormals(); // one per face, since nothing is shared
  const { position, normal } = g.attributes;
  const meet = new Map();
  const n = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    const key = [0, 1, 2].map((a) => Math.round(position.getComponent(i, a) * 1e4)).join();
    if (!meet.has(key)) meet.set(key, []);
    meet.get(key).push({ i, face: new THREE.Vector3().fromBufferAttribute(normal, i) });
  }
  for (const corner of meet.values()) {
    for (const { i, face } of corner) {
      n.set(0, 0, 0);
      for (const other of corner) if (face.dot(other.face) > Math.cos(crease)) n.add(other.face);
      n.normalize();
      normal.setXYZ(i, n.x, n.y, n.z);
    }
  }
  return g;
}

/** Pixel art pushed out into blocks. Lies flat, reading from above. `grow` fattens it. */
export function relief(rows, size, height, grow = 0) {
  const across = rows[0].length;
  const step = size / Math.max(across, rows.length);
  const list = [];
  rows.forEach((row, j) => {
    for (const run of row.matchAll(/[^ .]+/g)) {
      const w = run[0].length * step;
      list.push(new THREE.BoxGeometry(w + grow * 2, height, step + grow * 2).translate(
        (run.index - across / 2) * step + w / 2, height / 2, (j + 0.5 - rows.length / 2) * step,
      ));
    }
  });
  return list;
}

const FONT = {
  A: 'ehhvhhh', B: 'uhhuhhu', C: 'ehggghe', D: 'uhhhhhu', E: 'vgguggv', F: 'vgguggg', G: 'ehgnhhf',
  H: 'hhhvhhh', I: 'e44444e', J: '72222ic', K: 'hikokih', L: 'ggggggv', M: 'hrllhhh', N: 'hpljhhh',
  O: 'ehhhhhe', P: 'uhhuggg', Q: 'ehhhlid', R: 'uhhukih', S: 'fgge11u', T: 'v444444', U: 'hhhhhhe',
  V: 'hhhhha4', W: 'hhhllrh', X: 'hha4ahh', Y: 'hha4444', Z: 'v1248gv',
  0: 'ehjlphe', 1: '4c4444e', 2: 'eh168gv', 3: 'eh161he', 4: '26aiv22', 5: 'vgu11he', 6: '68guhhe',
  7: 'v124888', 8: 'ehhehhe', 9: 'ehhf12c', '?': 'eh16404', '!': '4444404',
};

/** A letter as rows of pixels. Accents are dropped; anything unknown is a smile. */
export function glyph(char) {
  if (char === ' ') return Array(7).fill('     ');
  const plain = char.normalize('NFD')[0]?.toUpperCase();
  const rows = FONT[plain];
  if (!rows) return ['     ', '#   #', '     ', '#   #', ' ### ', '     '];
  return [...rows].map((c) => [16, 8, 4, 2, 1].map((bit) => (parseInt(c, 32) & bit ? '#' : ' ')).join(''));
}

/** A word in the same letters, as wide as `width`. */
export const lettering = (text, width, height, grow = 0) => relief(
  [0, 1, 2, 3, 4, 5, 6].map((j) => [...text].map((c) => glyph(c)[j] ?? '     ').join(' ')), width, height, grow,
);

/* ---- welding ---- */

const matrix = new THREE.Matrix4();
const turnMatrix = new THREE.Matrix3();
const euler = new THREE.Euler();
const quaternion = new THREE.Quaternion();
const vector = new THREE.Vector3();
const scaling = new THREE.Vector3();
const colour = new THREE.Color();
const byte = (v) => Math.max(0, Math.min(255, Math.round(v * 255)));

/**
 * Collects shapes into one model. Finish options: `rough` and `metal` as in any
 * physically based material, `glow` for its own light, and two spare numbers
 * the shaders use to blink lights (`phase`, `beat`) or swing legs.
 */
export class Kit {
  constructor() {
    this.at = [];
    this.normal = [];
    this.tint = [];
    this.finish = [];
    this.index = [];
  }

  /** `shape` may be a list, or the geometry of a finished model. */
  add(shape, color, {
    at = [0, 0, 0], turn = [0, 0, 0], size = 1,
    rough = 0.45, metal = 0, glow = 0, phase = 0, beat = 0,
  } = {}) {
    if (Array.isArray(shape)) {
      for (const s of shape) this.add(s, color, { at, turn, size, rough, metal, glow, phase, beat });
      return this;
    }
    if (typeof size === 'number') scaling.setScalar(size);
    else scaling.set(...size);
    matrix.compose(vector.set(...at), quaternion.setFromEuler(euler.set(...turn)), scaling);
    turnMatrix.getNormalMatrix(matrix);
    const { position, normal, aTint, aFinish } = shape.attributes;
    const base = this.at.length / 3;
    const flip = matrix.determinant() < 0;
    const { r, g, b } = colour.set(color).convertLinearToSRGB();
    for (let i = 0; i < position.count; i++) {
      vector.fromBufferAttribute(position, i);
      const swing = typeof beat === 'function' ? beat(vector) : beat;
      vector.applyMatrix4(matrix);
      this.at.push(vector.x, vector.y, vector.z);
      vector.fromBufferAttribute(normal, i).applyMatrix3(turnMatrix).normalize();
      this.normal.push(vector.x, vector.y, vector.z);
      if (aTint) {
        // Part of a finished model: it keeps its own colours.
        this.tint.push(...aTint.array.subarray(i * 4, i * 4 + 4));
        this.finish.push(...aFinish.array.subarray(i * 4, i * 4 + 4));
        continue;
      }
      this.tint.push(byte(r), byte(g), byte(b), byte(glow));
      this.finish.push(byte(rough), byte(metal), byte(phase), byte(swing));
    }
    const list = shape.index?.array ?? Array.from({ length: position.count }, (_, i) => i);
    for (let i = 0; i < list.length; i += 3) {
      this.index.push(base + list[i], base + list[i + (flip ? 2 : 1)], base + list[i + (flip ? 1 : 2)]);
    }
    return this;
  }

  /** The same on the left and on the right. */
  pair(shape, color, options = {}) {
    const { at = [0, 0, 0], turn = [0, 0, 0], size = 1 } = options;
    const [sx, sy, sz] = typeof size === 'number' ? [size, size, size] : size;
    this.add(shape, color, options);
    return this.add(shape, color, {
      ...options, at: [-at[0], at[1], at[2]], turn: [turn[0], -turn[1], -turn[2]], size: [-sx, sy, sz],
    });
  }

  /** Finished arrays, ready to be stamped into a bigger mesh or drawn. */
  model() {
    return {
      at: new Float32Array(this.at),
      normal: new Float32Array(this.normal),
      tint: new Uint8Array(this.tint),
      finish: new Uint8Array(this.finish),
      index: new Uint32Array(this.index),
    };
  }

  geometry() {
    return toGeometry(this.model());
  }
}

/** `n` places along a line, `step` apart and centred on 0. */
export const span = (n, step) => Array.from({ length: n }, (_, i) => (i - (n - 1) / 2) * step);

/**
 * Something to decorate the maze with, built when first asked for. `turns` is
 * for things that look right whichever way they face.
 */
export function prop(make, { turns = false } = {}) {
  let model = null;
  const get = () => {
    if (!model) {
      const k = new Kit();
      make(k);
      model = k.model();
    }
    return model;
  };
  get.turns = turns;
  return get;
}

/** Several of those in one place: each is [prop, x, z, size, yaw]. */
export const cluster = (list, options) => prop((k) => {
  for (const [make, x, z, size = 1, yaw = 0] of list) {
    k.add(toGeometry(make()), '#ffffff', { at: [x, 0, z], size, turn: [0, yaw, 0] });
  }
}, options);

export function toGeometry({ at, normal, tint, finish, index }) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(at, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  g.setAttribute('aTint', new THREE.BufferAttribute(tint, 4, true));
  g.setAttribute('aFinish', new THREE.BufferAttribute(finish, 4, true));
  g.setIndex(new THREE.BufferAttribute(at.length / 3 > 65535 ? index : new Uint16Array(index), 1));
  return g;
}

/** Copies many finished models into one big mesh, quickly. */
export class Stamper {
  constructor(vertices = 40000, triangles = 40000) {
    this.at = new Float32Array(vertices * 3);
    this.normal = new Float32Array(vertices * 3);
    this.tint = new Uint8Array(vertices * 4);
    this.finish = new Uint8Array(vertices * 4);
    this.index = new Uint32Array(triangles * 3);
    this.clear();
  }

  clear() {
    this.vertices = 0;
    this.corners = 0;
  }

  #room(vertices, corners) {
    const grow = (key, need) => {
      if (this[key].length >= need) return;
      const bigger = new this[key].constructor(Math.max(need, this[key].length * 2));
      bigger.set(this[key]);
      this[key] = bigger;
    };
    grow('at', (this.vertices + vertices) * 3);
    grow('normal', (this.vertices + vertices) * 3);
    grow('tint', (this.vertices + vertices) * 4);
    grow('finish', (this.vertices + vertices) * 4);
    grow('index', this.corners + corners);
  }

  /** `yaw` turns the model; `paint(i, tint)` may recolour vertex i. */
  stamp(model, x, y, z, yaw = 0, size = 1, paint = null) {
    const count = model.at.length / 3;
    this.#room(count, model.index.length);
    const c = Math.cos(yaw);
    const s = Math.sin(yaw);
    const base = this.vertices;
    for (let i = 0, o = base * 3; i < count * 3; i += 3, o += 3) {
      const px = model.at[i] * size;
      const pz = model.at[i + 2] * size;
      this.at[o] = x + px * c + pz * s;
      this.at[o + 1] = y + model.at[i + 1] * size;
      this.at[o + 2] = z - px * s + pz * c;
      const nx = model.normal[i];
      const nz = model.normal[i + 2];
      this.normal[o] = nx * c + nz * s;
      this.normal[o + 1] = model.normal[i + 1];
      this.normal[o + 2] = nz * c - nx * s;
    }
    if (paint) for (let i = 0; i < count; i++) paint(i, this.tint, (base + i) * 4);
    else this.tint.set(model.tint, base * 4);
    this.finish.set(model.finish, base * 4);
    for (let i = 0; i < model.index.length; i++) this.index[this.corners + i] = base + model.index[i];
    this.vertices += count;
    this.corners += model.index.length;
  }

  geometry() {
    return toGeometry({
      at: this.at.slice(0, this.vertices * 3),
      normal: this.normal.slice(0, this.vertices * 3),
      tint: this.tint.slice(0, this.vertices * 4),
      finish: this.finish.slice(0, this.vertices * 4),
      index: this.index.slice(0, this.corners),
    });
  }
}
