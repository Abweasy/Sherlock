// Hats, bugs, and everything there is to pick up. All models face +z. The
// players themselves are in characters.js.
import {
  Kit, THREE, ball, box, dome, glyph, hoop, loft, post, relief, rod, soften, spike, turned,
} from './kit.js';
import { BUG_COLORS, colorsOf, ITEM_COLORS } from '../palette.js';
import {
  HUNTER, DROPPER, LURKER, DRIFTER, WORM, CRAWLER, MIMIC,
} from '../../../shared/constants.js';
import * as item from '../../../shared/items.js';

const PI = Math.PI;
const INK = '#1d1820';
const WHITE = '#fffaf0';
const GOLD = '#f4b93e';
const SHINY = { rough: 0.18 };
const CHROME = { rough: 0.2, metal: 1 };
const brick = (w, h, d) => new THREE.BoxGeometry(w, h, d);

const memo = (make) => {
  const kept = new Map();
  return (...args) => {
    const key = args.join();
    if (!kept.has(key)) kept.set(key, make(...args).geometry());
    return kept.get(key);
  };
};

/* ---- hats; y = 0 is the top of the head ---- */

const HAT_MAKERS = [
  null,
  function sprout(k) {
    k.add(rod([[0, -0.02, 0], [0.03, 0.14, 0], [0, 0.3, 0]], 0.03, 0.022), '#4f9a34');
    k.pair(ball(1), '#7ddb4a', { at: [0.17, 0.33, 0], size: [0.19, 0.035, 0.1], turn: [0, 0.2, 0.42], rough: 0.35 });
  },
  function party(k) {
    const colours = ['#ff4fa0', '#fff3c9', '#ff4fa0', '#fff3c9', '#ff4fa0'];
    colours.forEach((c, i) => {
      const r = (n) => 0.25 * (1 - n / 5.4);
      k.add(turned([[i * 0.115, r(i)], [(i + 1) * 0.115, r(i + 1)], [(i + 1) * 0.115, r(i + 1)]], 16), c);
    });
    k.add(ball(0.085), '#49c4ff', { at: [0, 0.62, 0], rough: 0.8 });
  },
  function headphones(k) {
    k.add(new THREE.TorusGeometry(0.47, 0.045, 8, 22, PI), '#2b2730', { at: [0, -0.18, -0.05], rough: 0.35 });
    k.pair(post(0.17, 0.13, 16), '#2b2730', { at: [0.4, -0.2, -0.05], turn: [0, 0, -PI / 2], rough: 0.35 });
    k.pair(hoop(0.1, 0.025, 16, 6), '#3fe3ff', { at: [0.53, -0.2, -0.05], turn: [0, 0, PI / 2], glow: 0.5 });
  },
  function propeller(k) {
    ['#ff5a46', '#ffd93b', '#49c4ff', '#6fd94a'].forEach((c, i) => {
      k.add(new THREE.SphereGeometry(0.3, 6, 8, (i * PI) / 2, PI / 2, 0, PI / 2), c, { size: [1, 0.86, 1], rough: 0.6 });
    });
    k.add(post(0.025, 0.12, 8), GOLD, { at: [0, 0.24, 0], ...CHROME });
  },
  function cone(k) {
    k.add(box(0.62, 0.06, 0.62, 0.03), '#ff7a1c', { at: [0, 0.02, 0] });
    const r = (y) => 0.23 * (1 - y / 0.75);
    [[0.04, 0.2, '#ff7a1c'], [0.2, 0.31, '#ffffff'], [0.31, 0.44, '#ff7a1c'], [0.44, 0.53, '#ffffff'], [0.53, 0.62, '#ff7a1c']]
      .forEach(([a, b, c]) => k.add(turned([[a, r(a)], [b, r(b)], [b, r(b)]], 16), c));
  },
  function topHat(k) {
    k.add(turned([[0, 0.37], [0.03, 0.39], [0.05, 0.37], [0.05, 0.2]], 20), '#25212b', { rough: 0.3 });
    k.add(turned([[0.04, 0.235], [0.36, 0.265], [0.4, 0.25], [0.4, 0.25]], 20), '#25212b', { rough: 0.3 });
    k.add(turned([[0.05, 0.243], [0.13, 0.25], [0.13, 0.25]], 20), '#e8412f', { rough: 0.5 });
  },
  function wizard(k) {
    k.add(turned([[0, 0.42], [0.02, 0.45], [0.05, 0.42], [0.09, 0.24]], 20), '#4b34b8', { rough: 0.55 });
    k.add(rod([[0, 0.04, 0], [0, 0.26, 0], [0.02, 0.46, -0.04], [0.12, 0.64, -0.12]], 0.25, 0.025, 14, 10), '#5f45dd', { rough: 0.55 });
    k.add(turned([[0.07, 0.25], [0.13, 0.235], [0.13, 0.235]], 20), GOLD, { rough: 0.35, metal: 0.6 });
    const star = relief(['  #  ', '#####', ' ### ', ' # # '], 0.13, 0.03);
    [[0.1, 0.25, 0.17, 0.5], [-0.12, 0.3, 0.12, -0.7], [0.02, 0.28, -0.2, PI], [-0.17, 0.24, -0.09, -2]]
      .forEach(([x, y, z, yaw]) => k.add(star, '#ffe04d', { at: [x, y, z], turn: [PI / 2, 0, -yaw], glow: 0.35 }));
  },
  function antenna(k) {
    k.add(turned([[0, 0.2], [0.06, 0.2], [0.13, 0.13], [0.15, 0.05]], 16), '#37323f', { rough: 0.35 });
    k.pair(rod([[0.03, 0.12, 0], [0.18, 0.4, -0.02], [0.33, 0.68, -0.05]], 0.018, 0.012, 5, 2), '#dfe5ee', CHROME);
    k.pair(ball(0.045, 10, 8), '#ff5a46', { at: [0.33, 0.69, -0.05], glow: 0.55 });
  },
  function duck(k) {
    k.add(ball(1, 18, 12), '#ffd61f', { at: [0, 0.15, -0.02], size: [0.24, 0.17, 0.28], ...SHINY });
    k.add(spike(0.1, 0.2, 10), '#ffd61f', { at: [0, 0.18, -0.2], turn: [-0.9, 0, 0], ...SHINY });
    k.add(ball(0.165, 16, 12), '#ffd61f', { at: [0, 0.37, 0.1], ...SHINY });
    k.add(ball(1), '#ff7a1c', { at: [0, 0.345, 0.27], size: [0.085, 0.035, 0.09], ...SHINY });
    k.pair(ball(0.028, 8, 6), INK, { at: [0.075, 0.42, 0.235], rough: 0.05 });
    k.pair(ball(1), '#f2bd00', { at: [0.215, 0.18, -0.04], size: [0.06, 0.09, 0.15], turn: [0.3, 0, 0], ...SHINY });
  },
  function halo(k) {
    k.add(hoop(0.29, 0.042, 28, 8), '#ffe27a', { at: [0, 0.34, 0], turn: [0.14, 0, 0], glow: 0.5, rough: 0.2 });
  },
];
export const hat = memo((n) => {
  const k = new Kit();
  HAT_MAKERS[n]?.(k);
  return k;
});
export const PROPELLER = 4; // the hat with a part that spins
export const propeller = memo(() => {
  const k = new Kit();
  k.add(ball(1), '#ff5a46', { at: [0.17, 0, 0], size: [0.19, 0.02, 0.055], turn: [0.4, 0, 0] });
  k.add(ball(1), '#ffd93b', { at: [-0.17, 0, 0], size: [0.19, 0.02, 0.055], turn: [-0.4, 0, 0] });
  return k.add(ball(0.04, 8, 6), GOLD, CHROME);
});

export const crown = memo(() => {
  const k = new Kit();
  const metal = { rough: 0.24, metal: 0.8, glow: 0.12 };
  // Up the outside and down the inside, so it is open at the top.
  k.add(turned([[0, 0.23], [0, 0.23], [0.15, 0.27], [0.15, 0.27], [0.15, 0.235], [0.15, 0.235], [0.03, 0.2], [0.03, 0.2]], 24), '#ffc933', metal);
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * PI * 2;
    const out = [Math.sin(a), Math.cos(a)];
    k.add(spike(1, 1, 4), '#ffc933', { at: [out[0] * 0.255, 0.13, out[1] * 0.255], size: [0.115, 0.2, 0.028], turn: [0.16 * out[1], a, -0.16 * out[0]], ...metal });
    k.add(ball(0.034, 8, 6), '#fff6d0', { at: [out[0] * 0.288, 0.335, out[1] * 0.288], rough: 0.1, glow: 0.3 });
    k.add(ball(0.03, 8, 6), i % 2 ? '#ff3d5e' : '#2f9dff', { at: [out[0] * 0.262, 0.08, out[1] * 0.262], rough: 0.05, glow: 0.35 });
  }
  return k;
});

const keycap = (w, h) => loft([
  [0, w, w, w * 0.2], [h * 0.1, w, w, w * 0.2], [h * 0.8, w * 0.84, w * 0.84, w * 0.18],
  [h * 0.94, w * 0.78, w * 0.78, w * 0.17], [h, w * 0.68, w * 0.68, w * 0.15], [h * 0.97, w * 0.4, w * 0.4, w * 0.1],
], 5);

/** A golden key with a question mark on every side, centred on the origin. */
function goldenKey(k, mark = glyph('?')) {
  const lit = { glow: 0.35 };
  k.add(keycap(0.78, 0.6), '#ffb81c', { at: [0, -0.3, 0], rough: 0.25, glow: 0.05 });
  k.add(relief(mark, 0.38, 0.04), '#fffdf0', { at: [0, 0.27, 0], ...lit });
  // Stand the mark up against each face, leaning with its slope.
  const face = new Kit().add(relief(mark, 0.38, 0.04), '#fffdf0', { at: [0, -0.03, 0.345], turn: [PI / 2 - 0.12, 0, 0], ...lit }).geometry();
  for (let i = 0; i < 4; i++) k.add(face, '#fffdf0', { turn: [0, (i * PI) / 2, 0], ...lit });
  return k;
}
export const mysteryKey = memo(() => goldenKey(new Kit()));

/* ---- bugs ---- */

/** Legs that swing: `hips` lists z positions, front to back. */
function legs(k, color, hips, { hip = 0.17, knee = [0.4, 0.36], foot = 0.55, splay = 0.55, thick = 0.035, y = 0.2 } = {}) {
  hips.forEach((z, i) => {
    const out = z * splay;
    const line = (side) => rod([[hip, y, z], [knee[0], knee[1], z + out * 0.6], [foot, 0.01, z + out]], thick, thick * 0.55, 5, 6);
    const beat = (v) => Math.max(0, Math.min(1, (v.x - hip) / (foot - hip)));
    k.add(line(), color, { beat, phase: (i % 2) * 0.5, rough: 0.4 });
    k.add(line(), color, { size: [-1, 1, 1], beat, phase: ((i + 1) % 2) * 0.5, rough: 0.4 });
  });
}
const feelers = (k, color, from, to, tip) => {
  const mid = from.map((v, i) => (v + to[i]) / 2 + (i === 1 ? 0.08 : 0));
  k.pair(rod([from, mid, to], 0.018, 0.012, 5, 5), color);
  if (tip) k.pair(ball(0.04, 8, 6), tip, { at: to, glow: 0.25 });
};

const BUG_MAKERS = {
  [HUNTER](k) {
    const [red] = BUG_COLORS;
    k.add(ball(1, 20, 14), red, { at: [0, 0.27, -0.13], size: [0.34, 0.25, 0.4], rough: 0.2 });
    k.add(ball(1, 20, 14), '#4d0d09', { at: [0, 0.275, -0.13], size: [0.014, 0.252, 0.405] });
    k.add(ball(1, 18, 12), '#a32417', { at: [0, 0.26, 0.23], size: [0.27, 0.2, 0.16], rough: 0.2 });
    k.add(ball(1), '#2a1210', { at: [0, 0.22, 0.41], size: [0.2, 0.15, 0.15], rough: 0.3 });
    k.pair(rod([[0.08, 0.2, 0.48], [0.23, 0.22, 0.6], [0.2, 0.23, 0.76], [0.07, 0.22, 0.84]], 0.055, 0.015, 7, 10), '#2a1210', { rough: 0.25 });
    k.pair(ball(0.068, 10, 8), '#ffe14d', { at: [0.115, 0.32, 0.45], glow: 0.55 });
    k.pair(box(0.16, 0.05, 0.06, 0.02), '#2a1210', { at: [0.12, 0.385, 0.45], turn: [0, 0, 0.45] });
    legs(k, '#2a1210', [0.24, 0, -0.26]);
  },
  [DROPPER](k) {
    const amber = BUG_COLORS[DROPPER];
    for (let i = 0; i < 4; i++) {
      const r = [0.13, 0.21, 0.25, 0.23][i];
      k.add(ball(1), i % 2 ? amber : '#2c1c0c', { at: [0, 0.34, -0.48 + i * 0.135], size: [r, r * 0.95, 0.115], rough: 0.25 });
    }
    k.add(spike(0.05, 0.2, 8), '#2c1c0c', { at: [0, 0.33, -0.55], turn: [-PI / 2, 0, 0], rough: 0.2 });
    k.add(ball(0.2), '#53381a', { at: [0, 0.38, 0.13], rough: 0.7 });
    k.add(ball(0.18, 16, 12), amber, { at: [0, 0.35, 0.36], rough: 0.25 });
    k.pair(ball(1), '#1d1208', { at: [0.115, 0.39, 0.42], size: [0.09, 0.115, 0.1], rough: 0.05 });
    k.pair(ball(0.025, 6, 5), '#ffffff', { at: [0.13, 0.46, 0.49], glow: 0.4 });
    const flap = (v) => Math.max(0, v.x + 0.5);
    k.pair(ball(1, 14, 8), '#e4f6ff', { at: [0.37, 0.5, 0.08], size: [0.32, 0.014, 0.13], turn: [0, 0.35, 0.12], glow: 0.12, beat: flap, rough: 0.1 });
    k.pair(ball(1, 14, 8), '#e4f6ff', { at: [0.31, 0.49, -0.12], size: [0.24, 0.012, 0.1], turn: [0, -0.3, 0.08], glow: 0.12, beat: flap, phase: 0.4, rough: 0.1 });
    feelers(k, '#2c1c0c', [0.05, 0.5, 0.46], [0.16, 0.62, 0.66]);
    legs(k, '#2c1c0c', [0.22, 0.1, -0.04], { hip: 0.1, knee: [0.24, 0.24], foot: 0.32, y: 0.28, thick: 0.026 });
  },
  [LURKER](k, asleep) {
    const violet = BUG_COLORS[LURKER];
    k.add(ball(1, 20, 14), violet, { at: [0, 0.34, -0.2], size: [0.32, 0.28, 0.34], rough: 0.28 });
    k.add(relief(['#####', ' ### ', '  #  ', ' ### ', '#####'], 0.24, 0.05), '#ffd23f', { at: [0, 0.585, -0.2], glow: asleep ? 0.02 : 0.4 });
    k.add(ball(1, 18, 12), '#6a35bd', { at: [0, 0.29, 0.2], size: [0.24, 0.2, 0.21], rough: 0.28 });
    if (asleep) {
      k.pair(hoop(0.07, 0.016, 10, 5, PI), '#24103f', { at: [0.1, 0.43, 0.3], turn: [0.8, 0, 0] });
    } else {
      k.pair(ball(0.09, 12, 10), '#fff7c2', { at: [0.1, 0.42, 0.31], glow: 0.35 });
      k.pair(ball(0.042, 8, 6), INK, { at: [0.095, 0.455, 0.385], rough: 0.05 });
      k.pair(ball(0.036, 8, 6), '#fff7c2', { at: [0.2, 0.4, 0.22], glow: 0.35 });
    }
    k.pair(spike(0.04, 0.14, 6), '#24103f', { at: [0.07, 0.2, 0.38], turn: [2.5, 0, 0] });
    legs(k, '#4a2391', [0.24, 0.1, -0.06, -0.24], { hip: 0.16, knee: [0.44, 0.6], foot: 0.66, splay: 1.1, thick: 0.034, y: 0.28 });
  },
  [DRIFTER](k) {
    const green = BUG_COLORS[DRIFTER];
    const at = [0, 0.1, -0.04];
    k.add(dome(1, 22, 10), green, { at, size: [0.4, 0.38, 0.45], rough: 0.16 });
    k.add(ball(1, 20, 14), '#123019', { at, size: [0.012, 0.384, 0.454] });
    k.add(post(0.36, 0.08, 18), '#123019', { at: [0, 0.05, -0.04], size: [1.04, 1, 1.18] });
    for (const [x, z] of [[0.2, 0.14], [0.27, -0.12], [0.12, -0.3]]) {
      const y = 0.38 * Math.sqrt(Math.max(0, 1 - (x / 0.4) ** 2 - (z / 0.45) ** 2));
      k.pair(ball(1, 12, 6), '#123019', { at: [x, 0.1 + y, z - 0.04], size: [0.085, 0.03, 0.085], turn: [z * 1.6, 0, -x * 2.2], rough: 0.3 });
    }
    k.add(ball(1), '#1d2b20', { at: [0, 0.2, 0.42], size: [0.21, 0.16, 0.15], rough: 0.3 });
    k.pair(ball(0.075, 12, 10), WHITE, { at: [0.1, 0.3, 0.46], rough: 0.1 });
    k.pair(ball(0.036, 8, 6), INK, { at: [0.1, 0.33, 0.525], rough: 0.05 });
    feelers(k, '#1d2b20', [0.07, 0.32, 0.5], [0.2, 0.5, 0.66], '#c8ff7a');
    legs(k, '#1d2b20', [0.24, 0, -0.24], { hip: 0.26, knee: [0.44, 0.22], foot: 0.54, y: 0.12 });
  },
  [WORM](k, part) {
    const coral = BUG_COLORS[WORM];
    if (part) {
      k.add(ball(1, 16, 12), coral, { at: [0, 0.24, 0], size: [0.29, 0.24, 0.29], rough: 0.3 });
      k.add(ball(1, 16, 12), '#ffd0a8', { at: [0, 0.245, 0], size: [0.295, 0.243, 0.09], rough: 0.3 });
      k.add(spike(0.05, 0.12, 6), '#ffe27a', { at: [0, 0.46, 0], glow: 0.2 });
      legs(k, '#7a2416', [0], { hip: 0.22, knee: [0.38, 0.24], foot: 0.46, y: 0.14 });
      return;
    }
    k.add(ball(1, 18, 14), coral, { at: [0, 0.29, 0.04], size: [0.34, 0.29, 0.33], rough: 0.3 });
    k.pair(ball(0.1, 14, 10), WHITE, { at: [0.15, 0.47, 0.22], rough: 0.1 });
    k.pair(ball(0.048, 8, 6), INK, { at: [0.145, 0.505, 0.305], rough: 0.05 });
    k.pair(rod([[0.1, 0.18, 0.32], [0.2, 0.16, 0.44], [0.08, 0.16, 0.54]], 0.045, 0.012, 6, 6), '#7a2416', { rough: 0.25 });
    k.add(ball(1), '#7a2416', { at: [0, 0.2, 0.34], size: [0.14, 0.05, 0.04] });
    feelers(k, '#7a2416', [0.1, 0.55, 0.12], [0.24, 0.76, 0.24], '#ffe27a');
    legs(k, '#7a2416', [0], { hip: 0.24, knee: [0.4, 0.26], foot: 0.5, y: 0.14 });
  },
  [CRAWLER](k) {
    const teal = BUG_COLORS[CRAWLER];
    k.add(ball(1, 18, 12), teal, { at: [0, 0.38, -0.12], size: [0.2, 0.25, 0.4], turn: [0.35, 0, 0], rough: 0.22 });
    for (const z of [-0.3, -0.15, 0]) k.add(ball(1, 16, 10), '#0d5560', { at: [0, 0.4 + z * 0.36 + 0.06, z - 0.02], size: [0.205, 0.235, 0.022], turn: [0.35, 0, 0] });
    k.add(ball(0.2, 16, 12), teal, { at: [0, 0.42, 0.27], rough: 0.22 });
    k.pair(ball(0.1, 12, 10), '#ffef5a', { at: [0.14, 0.5, 0.35], glow: 0.35, rough: 0.1 });
    k.pair(ball(0.045, 8, 6), INK, { at: [0.155, 0.53, 0.435], rough: 0.05 });
    k.pair(rod([[0.17, 0.34, -0.12], [0.33, 0.6, -0.26], [0.38, 0.84, -0.44]], 0.085, 0.045, 7, 8), '#17899a', { rough: 0.25 });
    k.pair(rod([[0.38, 0.84, -0.44], [0.4, 0.4, -0.4], [0.42, 0.02, -0.32], [0.42, 0.01, -0.16]], 0.04, 0.022, 6, 8), '#0d5560');
    k.pair(rod([[0.13, 0.3, 0.12], [0.3, 0.26, 0.26], [0.34, 0.01, 0.32]], 0.03, 0.02, 5, 6), '#0d5560');
    feelers(k, '#0d5560', [0.06, 0.58, 0.36], [0.24, 0.92, 0.7]);
  },
  [MIMIC](k, sitting) {
    if (sitting) {
      // Look closely: its question marks are back to front.
      const shell = goldenKey(new Kit(), glyph('?').map((row) => [...row].reverse().join(''))).geometry();
      k.add(shell, '#ffffff', { at: [0, 0.32, 0] });
      return;
    }
    const gold = BUG_COLORS[MIMIC];
    k.add(loft([[0, 0.7, 0.7, 0.15], [0.05, 0.78, 0.78, 0.16], [0.2, 0.75, 0.75, 0.15], [0.21, 0.66, 0.66, 0.13]], 5), gold, { at: [0, 0.14, 0], rough: 0.25 });
    k.add(loft([[0.2, 0.68, 0.68, 0.13], [0.225, 0.68, 0.68, 0.13], [0.225, 0.68, 0.68, 0.13]]), '#5d1020', { at: [0, 0.14, 0], rough: 0.7 });
    k.add(ball(1), '#ff4f7c', { at: [0, 0.38, 0.26], size: [0.13, 0.05, 0.3], turn: [0.25, 0, 0], rough: 0.25 });
    // The lid, thrown back, with teeth all round.
    const lid = new Kit();
    lid.add(loft([[0, 0.76, 0.76, 0.16], [0.03, 0.78, 0.78, 0.16], [0.24, 0.66, 0.66, 0.14], [0.29, 0.6, 0.6, 0.13], [0.31, 0.52, 0.52, 0.11], [0.31, 0.52, 0.52, 0.11]], 5), gold, { rough: 0.25 });
    lid.add(relief(glyph('?').map((row) => [...row].reverse().join('')), 0.34, 0.03), '#fffdf0', { at: [0, 0.305, 0], glow: 0.35 });
    for (const x of [-0.27, -0.09, 0.09, 0.27]) lid.add(spike(0.055, 0.15, 5), WHITE, { at: [x, 0.02, 0.33], turn: [PI, 0, 0], ...SHINY });
    lid.pair(spike(0.05, 0.13, 5), WHITE, { at: [0.33, 0.02, 0.12], turn: [PI, 0, 0], ...SHINY });
    lid.pair(ball(0.13, 14, 10), WHITE, { at: [0.17, 0.32, 0.2], rough: 0.1 });
    lid.pair(ball(0.06, 10, 8), INK, { at: [0.16, 0.38, 0.3], rough: 0.05 });
    lid.pair(box(0.24, 0.06, 0.08, 0.02), INK, { at: [0.17, 0.45, 0.24], turn: [0.3, 0.2, 0.42] });
    k.add(lid.geometry(), '#ffffff', { at: [0, 0.44, -0.06], turn: [-0.5, 0, 0] });
    for (const x of [-0.27, -0.09, 0.09, 0.27]) k.add(spike(0.05, 0.13, 5), WHITE, { at: [x, 0.35, 0.33], ...SHINY });
    legs(k, '#8a5a06', [0.2, 0, -0.2], { hip: 0.26, knee: [0.48, 0.26], foot: 0.58, y: 0.16 });
  },
};
/** `variant` picks a sleeping lurker, a body part of a worm, or a mimic playing dead. */
export const bug = memo((kind, variant = 0) => {
  const k = new Kit();
  BUG_MAKERS[kind](k, variant);
  return k;
});

/* ---- things lying about ---- */

export const dot = memo(() => new Kit().add(ball(0.105, 10, 8), '#ffe9a8', { rough: 0.3, glow: 0.22 }));

export const coin = memo(() => {
  const k = new Kit();
  const disc = turned([[-0.04, 0.2], [0.04, 0.2], [0.04, 0.2], [0.04, 0.16], [0.02, 0.15], [0.02, 0.15]], 18);
  const metal = { rough: 0.22, metal: 0.7, glow: 0.16 };
  k.add(disc, '#ffc933', { ...metal, turn: [PI / 2, 0, 0] });
  k.add(disc, '#ffc933', { ...metal, turn: [-PI / 2, 0, 0] });
  k.add(brick(0.05, 0.17, 0.09), '#fff0a8', { glow: 0.3 });
  return k;
});

const BOLT = ['    ## ', '   ##  ', '  ##   ', ' ##### ', '   ##  ', '  ##   ', ' ##    '];
export const powerChip = memo(() => {
  const k = new Kit();
  for (let i = -3; i <= 3; i++) {
    for (const side of [-1, 1]) {
      k.add(brick(0.05, 0.05, 0.14), GOLD, { at: [i * 0.1, -0.02, side * 0.42], ...CHROME });
      k.add(brick(0.14, 0.05, 0.05), GOLD, { at: [side * 0.42, -0.02, i * 0.1], ...CHROME });
    }
  }
  k.add(box(0.8, 0.09, 0.8, 0.04), '#157a55', { rough: 0.35 });
  k.add(box(0.56, 0.12, 0.56, 0.05, 2), '#e9eef5', { at: [0, 0.08, 0], rough: 0.25, metal: 0.9 });
  k.add(relief(BOLT, 0.42, 0.05), '#ffd21f', { at: [0, 0.135, 0], glow: 0.75 });
  return k;
});

export const padBase = memo(() => {
  const k = new Kit();
  k.add(box(1.16, 0.1, 1.16, 0.05), '#2b2730', { at: [0, 0.05, 0] });
  for (let i = -2; i <= 2; i++) {
    for (const side of [-1, 1]) {
      k.add(brick(0.12, 0.012, 0.08), '#ffd21f', { at: [i * 0.22, 0.1, side * 0.52] });
      k.add(brick(0.08, 0.012, 0.12), '#ffd21f', { at: [side * 0.52, 0.1, i * 0.22] });
    }
  }
  return k;
});
export const padTop = memo(() => {
  const k = new Kit();
  k.add(keycap(0.9, 0.22), '#27c4e8', { at: [0, 0.08, 0], rough: 0.25, glow: 0.05 });
  const chevron = relief(['  #  ', ' ### ', '## ##'], 0.42, 0.04);
  k.add(chevron, '#ffffff', { at: [0, 0.29, -0.13], glow: 0.7, phase: 0.1, beat: 0.7 });
  k.add(chevron, '#ffffff', { at: [0, 0.29, 0.13], glow: 0.7, phase: 0.2, beat: 0.7 });
  return k;
});

/** What a crate is full of is anyone's guess, but it goes bang. */
export const crate = memo(() => {
  const k = new Kit();
  k.add(box(0.74, 0.7, 0.74, 0.02), '#d9493a', { at: [0, 0.36, 0], rough: 0.7 });
  k.add(box(0.77, 0.2, 0.77, 0.015), '#fff6e0', { at: [0, 0.36, 0], rough: 0.7 });
  const mark = relief(glyph('!'), 0.17, 0.02);
  for (let i = 0; i < 4; i++) {
    const a = (i * PI) / 2;
    k.add(mark, '#2b2023', { at: [Math.sin(a) * 0.385, 0.36, Math.cos(a) * 0.385], turn: [PI / 2, 0, -a], rough: 0.7 });
    k.add(brick(0.06, 0.72, 0.06), '#a32a20', { at: [(i % 2 ? 1 : -1) * 0.36, 0.36, (i < 2 ? 1 : -1) * 0.36], rough: 0.7 });
  }
  for (const x of [-0.18, 0, 0.18]) for (const z of [-0.18, 0, 0.18]) k.add(brick(0.12, 0.03, 0.12), '#fff6e0', { at: [x, 0.715, z], rough: 0.7 });
  k.add(rod([[0, 0.7, 0], [0.02, 0.8, 0], [0.1, 0.88, 0.02]], 0.025, 0.02, 5, 5), '#4a4038', { rough: 0.8 });
  return k;
});

/** A heart, standing up, centred on the origin. */
export const heart = memo(() => {
  const k = new Kit();
  const outline = new THREE.Shape();
  outline.moveTo(0, -0.34);
  outline.bezierCurveTo(-0.08, -0.22, -0.42, -0.02, -0.4, 0.17);
  outline.bezierCurveTo(-0.39, 0.4, -0.1, 0.42, 0, 0.2);
  outline.bezierCurveTo(0.1, 0.42, 0.39, 0.4, 0.4, 0.17);
  outline.bezierCurveTo(0.42, -0.02, 0.08, -0.22, 0, -0.34);
  const solid = soften(new THREE.ExtrudeGeometry(outline, {
    depth: 0.1, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.06, bevelSegments: 4, curveSegments: 10,
  }).translate(0, 0, -0.05));
  k.add(solid, '#ff2f6e', { rough: 0.14, glow: 0.16 });
  k.add(ball(1, 10, 8), '#ffd9e6', { at: [-0.2, 0.2, 0.125], size: [0.075, 0.05, 0.03], turn: [0, 0, 0.6], glow: 0.35 });
  k.add(ball(1, 10, 8), '#ffd9e6', { at: [-0.2, 0.2, -0.125], size: [0.075, 0.05, 0.03], turn: [0, 0, 0.6], glow: 0.35 });
  return k;
});

export const trap = memo(() => {
  const k = new Kit();
  k.add(turned([[0, 0.4], [0.05, 0.4], [0.08, 0.35], [0.08, 0.35]], 8), '#2b2730');
  k.add(dome(0.25, 16, 8), '#ff1f3d', { at: [0, 0.07, 0], size: [1, 0.75, 1], glow: 0.55, phase: 0.5, beat: 0.5, rough: 0.15 });
  for (let i = 0; i < 8; i++) {
    const a = ((i + 0.5) / 8) * PI * 2;
    k.add(spike(0.045, 0.12, 5), '#dfe5ee', { at: [Math.sin(a) * 0.33, 0.07, Math.cos(a) * 0.33], ...CHROME });
  }
  return k;
});

/* ---- special keys, for the buttons on screen ---- */

const ICONS = {
  [item.DEL]: ['    #    ', '    #    ', '  #####  ', '  #   #  ', '### # ###', '  #   #  ', '  #####  ', '    #    ', '    #    '],
  [item.ESC]: ['    #    ', '   ###   ', '  #####  ', ' ####### ', '   ###   ', '   ###   ', '         ', '   ###   ', '   ###   '],
  [item.SHIFT]: ['##  ##   ', ' ##  ##  ', '  ##  ## ', '   ##  ##', '  ##  ## ', ' ##  ##  ', '##  ##   '],
  [item.TAB]: ['     #   ', '     ##  ', ' ####### ', '     ##  ', '   # #   ', '  ##     ', ' ####### ', '  ##     ', '   #     '],
  [item.UNDO]: [' ####### ', '#########', '###   ###', '## ### ##', ' ## #### ', ' ##   ## ', '  #####  ', '   ###   ', '    #    '],
  [item.INS]: ['#########', '#########', '#       #', '#  # #  #', '#   #   #', '#  # #  #', '#       #', '#########'],
  [item.BREAK]: ['  #####  ', ' ####### ', '#########', '#########', '#########', '#########', '#########', ' ####### ', '  #####  '],
  [item.ALL]: ['## ### ##', '#       #', '   ###   ', '#  ###  #', '#  ###  #', '#  ###  #', '   ###   ', '#       #', '## ### ##'],
  [item.PAUSE]: ['         ', ' ### ### ', ' ### ### ', ' ### ### ', ' ### ### ', ' ### ### ', ' ### ### ', ' ### ### ', '         '],
  [item.CAPS]: ['   ######', '      ###', '     ####', '    ## ##', '   ##   #', '####     ', '####     ', '####     ', '####     '],
  [item.CTRL]: ['######   ', '     #   ', '     #   ', '     ####', '        #', '   ######', '   #     ', ' ####    ', ' ####    '],
  [item.ALT]: ['  ####   ', ' ######  ', '#####    ', '####   # ', '###   # #', '####   # ', '#####    ', ' ######  ', '  ####   '],
  [item.END]: ['#### # # ', '#####  # ', '### ## # ', '##### #  ', '#### #  #', '###### # ', '### ##  #', '#####  # ', '#### # # '],
  [item.HOME]: ['    #    ', '   ###   ', '  #####  ', ' ####### ', '#########', ' ####### ', ' ##   ## ', ' ##   ## ', ' ##   ## '],
  [item.LINK]: ['    #### ', '   ####  ', '  ####   ', ' ####### ', '    ###  ', '   ###   ', '   ##    ', '  ##     ', '  #      '],
  [item.MOUSE]: [' #       ', ' ##      ', ' ###     ', ' ####    ', ' #####   ', ' ######  ', ' ###     ', ' #  ##   ', '    ##   '],
};
export const itemKey = memo((n) => {
  const k = new Kit();
  k.add(keycap(1, 0.42), n ? '#3a3442' : '#cbbf9f', { rough: 0.35 });
  if (n) k.add(relief(ICONS[n], 0.56, 0.09), ITEM_COLORS[n], { at: [0, 0.4, 0], glow: 0.28, rough: 0.3 });
  return k;
});

/** One of the pointers that circle whoever pressed the Cursors key. Lies flat. */
export const cursor = memo(() => {
  const k = new Kit();
  const outline = [[0, 0], [0, 0.62], [0.15, 0.48], [0.25, 0.7], [0.36, 0.65], [0.26, 0.43], [0.46, 0.43]];
  const flat = (grow) => {
    const shape = new THREE.Shape();
    const [cx, cy] = [0.16, 0.36];
    outline.forEach(([x, y], i) => {
      const at = [x + Math.sign(x - cx) * grow, y + Math.sign(y - cy) * grow];
      if (i) shape.lineTo(at[0] - 0.2, -at[1] + 0.35);
      else shape.moveTo(at[0] - 0.2, -at[1] + 0.35);
    });
    return new THREE.ExtrudeGeometry(shape, { depth: 0.08, bevelEnabled: false }).rotateX(-PI / 2);
  };
  k.add(flat(0.05), INK, { rough: 0.5 });
  k.add(flat(0), '#ffffff', { at: [0, 0.03, 0], rough: 0.3, glow: 0.35 });
  return k;
});

export const letterKey = memo((color, letter) => {
  const { top } = colorsOf(color);
  const k = new Kit();
  k.add(keycap(1, 0.6), top, { rough: 0.28 });
  k.add(relief(glyph(letter), 0.52, 0.06, 0.035), '#2a1f1a', { at: [0, 0.57, 0], rough: 0.5 });
  return k.add(relief(glyph(letter), 0.52, 0.1), '#fffdf4', { at: [0, 0.57, 0], rough: 0.4, glow: 0.12 });
});
