// Bends the outlines in levels.js round every block of the maze. A wall tile is
// built from four quarters, each of which looks at its neighbours and picks a
// piece: a straight run, a corner turning out or in, or just the flat top.
import { THREE } from './kit.js';
import {
  EDGE, FOOT, GROOVE, RIM, SIDE, TOP, WALL_TOP,
} from './levels.js';

const ARC = 5; // steps round a corner
const QUARTERS = [[1, 1], [-1, 1], [1, -1], [-1, -1]];
const BLACK = [0, 0, 0];

export const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

const arc = (fn) => Array.from({ length: ARC + 1 }, (_, i) => {
  const a = ((i / ARC) * Math.PI) / 2;
  return fn(Math.cos(a), Math.sin(a));
});

/**
 * How the face of a wall runs through a quarter of a tile, as points of
 * [u, v, facing u, facing v], and the outline of what is left of the flat top.
 */
function runs({ face, strips, corner = face, square = false }) {
  const inset = strips.at(-1).at(-1)[0];
  const flat = face - inset;
  const turn = square ? 0 : corner;
  const hollow = square ? 0 : Math.min(0.5 - face, corner);
  const [near, far] = [face - turn, face + hollow];
  const bend = (centre, r) => (square
    ? [[face, face, 1, 0], [face, face, 0, 1]]
    : arc((c, s) => [centre + r * c, centre + r * s, c, s]));
  return {
    across: { path: [[0, face, 0, 1], [0.5, face, 0, 1]], top: [[0, 0], [0.5, 0], [0.5, flat], [0, flat]] },
    along: { path: [[face, 0, 1, 0], [face, 0.5, 1, 0]], top: [[0, 0], [flat, 0], [flat, 0.5], [0, 0.5]] },
    outer: {
      path: [[face, 0, 1, 0], ...bend(near, turn), [0, face, 0, 1]],
      top: [[0, 0], [flat, 0], ...arc((c, s) => [near + (turn - inset) * c, near + (turn - inset) * s]), [0, flat]],
    },
    inner: {
      path: [[face, 0.5, 1, 0], ...bend(far, -hollow), [0.5, face, 0, 1]],
      top: [[0, 0], [0.5, 0], [0.5, flat], ...arc((c, s) => [far - (hollow + inset) * s, far - (hollow + inset) * c]), [flat, 0.5], [0, 0.5]],
    },
    full: { path: [], top: [[0, 0], [0.5, 0], [0.5, 0.5], [0, 0.5]] },
  };
}

function quarter({ path, top }, strips, paint, sx, sy) {
  const at = [];
  const normal = [];
  const tint = [];
  const finish = [];
  const index = [];
  const vertex = (u, v, h, nu, nv, up, part) => {
    const length = Math.hypot(nu, nv, up);
    at.push(sx * u, h, -sy * v);
    normal.push((sx * nu) / length, up / length, (-sy * nv) / length);
    tint.push(...paint[part].tint);
    finish.push(...paint[part].finish);
    return at.length / 3 - 1;
  };
  const p = (i) => new THREE.Vector3().fromArray(at, i * 3);
  const face = (a, b, c) => {
    const cross = p(b).sub(p(a)).cross(p(c).sub(p(a)));
    if (cross.lengthSq() < 1e-12) return;
    const n = new THREE.Vector3().fromArray(normal, a * 3).add(new THREE.Vector3().fromArray(normal, c * 3));
    if (cross.dot(n) > 0) index.push(a, b, c);
    else index.push(a, c, b);
  };
  for (const strip of path.length ? strips : []) {
    // Slope of each piece of the outline, as [outwards, upwards].
    const slopes = strip.slice(1).map(([o, h], i) => [h - strip[i][1], o - strip[i][0]]);
    const rows = strip.map(([o, h, part], i) => {
      const near = [slopes[i - 1], slopes[i]].filter(Boolean).map(([a, b]) => [a / Math.hypot(a, b), b / Math.hypot(a, b)]);
      const out = near.reduce((sum, s) => sum + s[0], 0);
      const up = near.reduce((sum, s) => sum + s[1], 0);
      return path.map(([u, v, nu, nv]) => vertex(u - nu * o, v - nv * o, h, nu * out, nv * out, up, part));
    });
    for (let i = 1; i < rows.length; i++) {
      for (let j = 1; j < path.length; j++) {
        face(rows[i - 1][j - 1], rows[i - 1][j], rows[i][j]);
        face(rows[i - 1][j - 1], rows[i][j], rows[i][j - 1]);
      }
    }
  }
  const ring = top.map(([u, v]) => vertex(u, v, WALL_TOP, 0, 0, 1, TOP));
  for (let i = 2; i < ring.length; i++) face(ring[0], ring[i - 1], ring[i]);
  return {
    at: new Float32Array(at), normal: new Float32Array(normal), tint: new Uint8Array(tint), finish: new Uint8Array(finish), index: new Uint16Array(index),
  };
}

/** What each part of a wall is painted with. */
function paints({
  top, side, hi, foot, edge, rim, groove, glow = {}, rough = 0.43, roughTop = rough, metal = 0,
}) {
  const [t, s, h] = [top, side, hi].map(rgb);
  const colors = [];
  colors[FOOT] = foot ? rgb(foot) : mix(s, BLACK, 0.45);
  colors[SIDE] = s;
  colors[EDGE] = edge ? rgb(edge) : mix(t, h, 0.6);
  colors[RIM] = rim ? rgb(rim) : mix(t, h, 0.75);
  colors[GROOVE] = groove ? rgb(groove) : mix(s, t, 0.3);
  colors[TOP] = t;
  return colors.map((color, part) => ({
    tint: [...color, (glow[part] ?? 0) * 255],
    finish: [(part === TOP ? roughTop : rough) * 255, (typeof metal === 'number' ? metal : metal[part] ?? 0) * 255, 0, 0],
  }));
}

/** Every piece a level's walls are put together from. */
export function wallPieces(wall) {
  const paint = paints(wall);
  return Object.fromEntries(Object.entries(runs(wall.shape)).map(([kind, run]) => [
    kind, QUARTERS.map(([sx, sy]) => quarter(run, wall.shape.strips, paint, sx, sy)),
  ]));
}

/** Put up the wall on tile (x, y), given which tiles are open. */
export function raise(stamper, pieces, open, x, y) {
  QUARTERS.forEach(([sx, sy], i) => {
    const h = !open(x + sx, y);
    const v = !open(x, y + sy);
    const kind = h && v ? (open(x + sx, y + sy) ? 'inner' : 'full') : h ? 'across' : v ? 'along' : 'outer';
    stamper.stamp(pieces[kind][i], x, 0, -y);
  });
}
