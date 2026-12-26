// The hardware that sits on top of the walls. Each part stands on y = 0 and
// fits a one-cell footprint of about 1.1, or 3.9 for the long ones.
import {
  Kit, THREE, ball, box, dome, hoop, loft, post, relief, rod, turned,
} from './kit.js';

const PI = Math.PI;
const PLASTIC = '#26232b';
const GOLD = '#f2b741';
const STEEL = { rough: 0.28, metal: 0.95 };
const SATIN = { rough: 0.42, metal: 0.8 };
const brick = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const span = (n, step) => Array.from({ length: n }, (_, i) => (i - (n - 1) / 2) * step);
const cached = (make) => {
  let model = null;
  return () => (model ??= (() => {
    const k = new Kit();
    make(k);
    return k.model();
  })());
};

/* ---- one cell ---- */

export const chip = cached((k) => {
  k.add(box(0.8, 0.14, 0.8, 0.03), PLASTIC, { at: [0, 0.1, 0], rough: 0.5 });
  for (const x of span(7, 0.1)) {
    for (const s of [-1, 1]) {
      k.add(brick(0.05, 0.03, 0.12), '#d5dae2', { at: [x, 0.05, s * 0.44], ...STEEL });
      k.add(brick(0.12, 0.03, 0.05), '#d5dae2', { at: [s * 0.44, 0.05, x], ...STEEL });
    }
  }
  k.add(post(0.045, 0.006, 10), '#57525f', { at: [-0.29, 0.17, 0.29] });
});

const canister = (sleeve, stripe) => cached((k) => {
  k.add(turned([[0, 0.24], [0.02, 0.26], [0.08, 0.26], [0.1, 0.245], [0.12, 0.26], [0.56, 0.26], [0.6, 0.235]], 20), sleeve, { rough: 0.3 });
  k.add(post(0.215, 0.012, 20), '#d5dae2', { at: [0, 0.595, 0], ...STEEL });
  for (const a of [0, PI / 2]) k.add(brick(0.3, 0.008, 0.025), '#6f747d', { at: [0, 0.609, 0], turn: [0, a + 0.4, 0] });
  k.add(new THREE.CylinderGeometry(0.263, 0.263, 0.44, 5, 1, true, -0.4, 0.8), stripe, { at: [0, 0.34, 0], rough: 0.4 });
});
const canBlue = canister('#2c56c9', '#e8eefc');
const canBlack = canister('#2b2830', '#d9b45a');
const canGold = canister('#c98a2b', '#2b2830');

const group = (list) => cached((k) => {
  for (const [make, x, z, size = 1] of list) {
    const m = make();
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(m.at, 3));
    const base = k.at.length / 3;
    for (let i = 0; i < m.at.length; i += 3) k.at.push(m.at[i] * size + x, m.at[i + 1] * size, m.at[i + 2] * size + z);
    k.normal.push(...m.normal);
    k.tint.push(...m.tint);
    k.finish.push(...m.finish);
    for (const i of m.index) k.index.push(base + i);
  }
});
export const capacitors = group([[canBlue, -0.26, -0.22, 0.95], [canBlue, 0.28, 0.2, 1.15], [canBlack, 0.3, -0.36, 0.62]]);
export const capacitorsDark = group([[canBlack, -0.24, 0.16, 1.2], [canGold, 0.3, -0.2, 0.9], [canBlack, 0.34, 0.36, 0.6]]);

export const heatSink = cached((k) => {
  k.add(box(0.98, 0.1, 0.98, 0.02), '#9aa3b0', { at: [0, 0.06, 0], ...SATIN });
  for (const x of span(8, 0.13)) k.add(brick(0.045, 0.36, 0.94), '#b9c2ce', { at: [x, 0.28, 0], ...SATIN });
});
export const heatSinkBlue = cached((k) => {
  k.add(box(0.98, 0.1, 0.98, 0.02), '#1d3f9e', { at: [0, 0.06, 0], ...SATIN });
  for (const x of span(6, 0.17)) for (const z of span(6, 0.17)) k.add(brick(0.075, 0.38, 0.075), '#3f6fe0', { at: [x, 0.28, z], ...SATIN });
});

export const coil = cached((k) => {
  k.add(new THREE.TorusGeometry(0.31, 0.12, 10, 24).rotateX(PI / 2), '#2f7d4d', { at: [0, 0.16, 0], rough: 0.5 });
  for (let i = 0; i < 17; i++) {
    const a = (i / 18) * PI * 2;
    k.add(new THREE.TorusGeometry(0.142, 0.024, 5, 10), '#d9793a', {
      at: [Math.cos(a) * 0.31, 0.16, Math.sin(a) * 0.31], turn: [0, -a, 0], rough: 0.25, metal: 0.9,
    });
  }
});

export const coinCell = cached((k) => {
  k.add(turned([[0, 0.5], [0.12, 0.5], [0.14, 0.47], [0.14, 0.47]], 24), PLASTIC, { rough: 0.5 });
  k.add(turned([[0.1, 0.43], [0.18, 0.43], [0.2, 0.41], [0.2, 0.41], [0.2, 0.36], [0.19, 0.355]], 28), '#d9dee6', { rough: 0.2, metal: 0.95 });
  k.add(relief(['  #  ', '  #  ', '#####', '  #  ', '  #  '], 0.22, 0.008), '#8d939d', { at: [0, 0.19, -0.12] });
  k.add(box(0.2, 0.07, 0.16, 0.02), GOLD, { at: [0, 0.2, 0.42], ...STEEL });
});

export const fanFrame = cached((k) => {
  k.add(turned([[0, 0.47], [0.02, 0.47], [0.02, 0.47]], 28), '#17151b');
  for (const a of [0, 1, 2, 3]) k.add(brick(1.08, 0.24, 0.07), PLASTIC, { at: [Math.sin(a * PI / 2) * 0.505, 0.12, Math.cos(a * PI / 2) * 0.505], turn: [0, a * PI / 2, 0], rough: 0.5 });
  k.add(hoop(0.475, 0.035, 28, 6), '#3b3743', { at: [0, 0.235, 0] });
  for (const x of [-1, 1]) for (const z of [-1, 1]) {
    k.add(brick(0.22, 0.22, 0.22), PLASTIC, { at: [x * 0.43, 0.12, z * 0.43], turn: [0, PI / 4, 0], rough: 0.5 });
    k.add(post(0.06, 0.03, 8), '#c9ced6', { at: [x * 0.445, 0.235, z * 0.445], ...STEEL });
  }
});
/** Drawn separately, because it turns. */
export const fanBlades = cached((k) => {
  k.add(post(0.15, 0.2, 18), '#4a4555', { at: [0, 0.02, 0], rough: 0.35 });
  k.add(post(0.1, 0.012, 16), '#ff5a46', { at: [0, 0.215, 0] });
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * PI * 2;
    k.add(box(0.3, 0.025, 0.17, 0.012), '#5b5567', {
      at: [Math.cos(a) * 0.28, 0.12, -Math.sin(a) * 0.28], turn: [0, a, 0], rough: 0.3,
    });
  }
});

const bands = [['#8a4a21', '#1d1820', '#d9352b'], ['#d9352b', '#d9352b', '#8a4a21'], ['#e6b422', '#7b4fc9', '#e07a1f']];
export const resistors = cached((k) => {
  bands.forEach((colours, i) => {
    const z = (i - 1) * 0.31;
    const lie = { turn: [0, 0, PI / 2], rough: 0.35 };
    k.add(turned([[-0.27, 0.05], [-0.25, 0.1], [-0.19, 0.115], [-0.13, 0.095], [0.13, 0.095], [0.19, 0.115], [0.25, 0.1], [0.27, 0.05]], 14), '#e2c79a', { at: [0, 0.16, z], ...lie });
    [...colours, GOLD].forEach((c, j) => k.add(turned([[-0.018, 0.099], [0.018, 0.099]], 14), c, { at: [[-0.09, -0.02, 0.05, 0.19][j], 0.16, z], size: j === 3 ? [1.2, 1, 1.2] : 1, ...lie }));
    k.pair(rod([[0.27, 0.16, z], [0.4, 0.16, z], [0.45, 0, z]], 0.018, 0.018, 5, 5), '#d5dae2', STEEL);
  });
});

const led = (color) => cached((k) => {
  k.add(turned([[0, 0.15], [0.05, 0.15], [0.06, 0.125], [0.18, 0.12]], 16), color, { glow: 0.42, beat: 0.75, rough: 0.12 });
  k.add(dome(0.12, 14, 6), color, { at: [0, 0.18, 0], glow: 0.42, beat: 0.75, rough: 0.1 });
});
const ledRed = led('#ff3b3b');
const ledGreen = led('#4dff7c');
const ledAmber = led('#ffc53b');
const ledBlue = led('#49a6ff');
export const leds = group([[ledRed, -0.32, 0], [ledAmber, 0, 0], [ledGreen, 0.32, 0]]);
export const ledCool = group([[ledBlue, -0.2, -0.16], [ledGreen, 0.22, 0.14]]);

export const crystal = cached((k) => {
  k.add(loft([[0.02, 0.92, 0.4, 0.19], [0.05, 0.98, 0.46, 0.22], [0.08, 0.92, 0.4, 0.19], [0.26, 0.92, 0.4, 0.19], [0.3, 0.84, 0.32, 0.15]], 6), '#dbe1ea', { rough: 0.2, metal: 0.95 });
});

export const switches = cached((k) => {
  k.add(box(1.04, 0.22, 0.52, 0.03), '#d8362c', { at: [0, 0.12, 0], rough: 0.35 });
  span(6, 0.16).forEach((x, i) => {
    k.add(brick(0.09, 0.02, 0.3), '#5d120d', { at: [x, 0.23, 0] });
    k.add(brick(0.075, 0.09, 0.12), '#fff8ea', { at: [x, 0.25, (i * 7) % 3 ? -0.08 : 0.08] });
  });
});

export const jumpers = cached((k) => {
  k.add(brick(0.98, 0.14, 0.34), PLASTIC, { at: [0, 0.07, 0] });
  for (const x of span(6, 0.16)) for (const z of [-0.08, 0.08]) k.add(brick(0.045, 0.42, 0.045), GOLD, { at: [x, 0.26, z], ...STEEL });
  k.add(box(0.14, 0.26, 0.34, 0.02), '#2f7dff', { at: [-0.24, 0.34, 0], rough: 0.35 });
  k.add(box(0.14, 0.26, 0.34, 0.02), '#ff5a46', { at: [0.24, 0.34, 0], rough: 0.35 });
});

export const regulators = cached((k) => {
  k.add(box(1.04, 0.44, 0.1, 0.02), '#aab3c0', { at: [0, 0.24, -0.24], ...SATIN });
  for (const x of span(3, 0.34)) {
    k.add(box(0.27, 0.3, 0.13, 0.02), PLASTIC, { at: [x, 0.24, -0.12], rough: 0.45 });
    k.add(brick(0.25, 0.16, 0.03), '#d5dae2', { at: [x, 0.44, -0.17], ...STEEL });
    for (const dx of [-0.07, 0, 0.07]) k.add(brick(0.03, 0.12, 0.03), '#d5dae2', { at: [x + dx, 0.05, -0.12], ...STEEL });
  }
});

export const transformer = cached((k) => {
  k.add(box(0.98, 0.46, 0.44, 0.04), '#3b3532', { at: [0, 0.25, 0], rough: 0.6 });
  k.add(box(0.56, 0.52, 0.8, 0.08, 2), '#f3c92f', { at: [0, 0.28, 0], rough: 0.35 });
  k.add(box(0.58, 0.05, 0.82, 0.02), '#b48c0a', { at: [0, 0.2, 0], rough: 0.4 });
});

export const dieMirror = cached((k) => {
  k.add(box(1.02, 0.07, 1.02, 0.02), '#1c7a55', { at: [0, 0.04, 0], rough: 0.4 });
  k.add(box(0.52, 0.08, 0.52, 0.015), '#6d7fb0', { at: [0, 0.1, 0], turn: [0, PI / 4, 0], rough: 0.06, metal: 1 });
  for (const x of span(4, 0.13)) for (const s of [-1, 1]) {
    k.add(brick(0.07, 0.05, 0.05), '#c9a06a', { at: [x + s * 0.18, 0.09, s * 0.42] });
    k.add(brick(0.05, 0.05, 0.07), '#c9a06a', { at: [s * 0.42, 0.09, x - s * 0.18] });
  }
});

export const buzzer = cached((k) => {
  k.add(turned([[0, 0.38], [0.3, 0.38], [0.34, 0.34], [0.34, 0.34], [0.33, 0.12]], 24), '#1f1c24', { rough: 0.35 });
  k.add(post(0.07, 0.01, 12), '#000000', { at: [0, 0.332, 0] });
});

export const platters = cached((k) => {
  for (const y of [0.05, 0.16]) k.add(turned([[y, 0.5], [y + 0.03, 0.5], [y + 0.03, 0.5], [y + 0.03, 0.12]], 32), '#e3e9f2', { rough: 0.07, metal: 1 });
  k.add(post(0.13, 0.26, 20), '#8e97a5', STEEL);
  k.add(rod([[0.5, 0.24, 0.42], [0.3, 0.24, 0.24], [0.12, 0.24, 0.16]], 0.05, 0.02, 5, 4), '#aab3c0', SATIN);
  k.add(post(0.1, 0.3, 14), '#6d7582', { at: [0.5, 0, 0.42], ...SATIN });
});

const keySwitch = (stem) => cached((k) => {
  k.add(loft([[0, 0.62, 0.62, 0.05], [0.16, 0.62, 0.62, 0.05], [0.2, 0.5, 0.5, 0.05], [0.3, 0.46, 0.46, 0.05], [0.3, 0.46, 0.46, 0.05]], 2), '#2b2830', { rough: 0.4 });
  k.add(brick(0.24, 0.16, 0.08), stem, { at: [0, 0.36, 0] });
  k.add(brick(0.08, 0.16, 0.24), stem, { at: [0, 0.36, 0] });
});
export const keySwitches = group([[keySwitch('#2f8dff'), 0, 0, 1.3]]);
export const keySwitchRed = group([[keySwitch('#ff4b4b'), 0, 0, 1.3]]);

export const tinyParts = cached((k) => {
  [-0.36, -0.12, 0.12, 0.36].forEach((z, row) => {
    for (const x of span(4, 0.27)) {
      const dark = row % 2;
      k.add(brick(0.11, 0.06, 0.1), dark ? '#26232b' : '#c79c63', { at: [x, 0.035, z] });
      for (const s of [-1, 1]) k.add(brick(0.035, 0.065, 0.105), '#dfe4ec', { at: [x + s * 0.07, 0.035, z], ...STEEL });
    }
  });
});

export const screw = cached((k) => {
  k.add(turned([[0, 0.2], [0.05, 0.2], [0.1, 0.13], [0.11, 0.05]], 18), '#c3cad4', STEEL);
  for (const a of [0.3, 0.3 + PI / 2]) k.add(brick(0.24, 0.02, 0.045), '#4a4d55', { at: [0, 0.105, 0], turn: [0, a, 0] });
});

export const vent = cached((k) => {
  for (const z of span(5, 0.19)) k.add(box(0.98, 0.02, 0.09, 0.009), '#1d1a21', { at: [0, 0.004, z], rough: 0.8 });
});

/* ---- two cells, lying along x ---- */

export const longChip = cached((k) => {
  k.add(box(2.7, 0.22, 0.7, 0.04), PLASTIC, { at: [0, 0.18, 0], rough: 0.45 });
  k.add(post(0.09, 0.006, 12), '#4b4653', { at: [-1.2, 0.29, 0] });
  for (const x of span(10, 0.27)) for (const s of [-1, 1]) {
    k.add(brick(0.12, 0.05, 0.12), '#d5dae2', { at: [x, 0.16, s * 0.4], ...STEEL });
    k.add(brick(0.07, 0.16, 0.04), '#d5dae2', { at: [x, 0.08, s * 0.45], ...STEEL });
  }
});

const memory = (board) => cached((k) => {
  k.add(box(3.7, 0.16, 0.34, 0.03), PLASTIC, { at: [0, 0.08, 0] });
  k.pair(box(0.2, 0.52, 0.3, 0.05), '#fff8ea', { at: [1.76, 0.26, 0], rough: 0.4 });
  k.add(brick(3.3, 0.62, 0.05), board, { at: [0, 0.4, 0], rough: 0.4 });
  k.add(brick(3.2, 0.08, 0.06), GOLD, { at: [0, 0.18, 0], ...STEEL });
  for (const x of span(8, 0.39)) for (const s of [-1, 1]) k.add(brick(0.27, 0.32, 0.05), PLASTIC, { at: [x, 0.47, s * 0.045], rough: 0.5 });
});
export const memoryGreen = memory('#1d8a56');
export const memoryBlue = memory('#2455c4');

export const longHeatSink = cached((k) => {
  k.add(box(3.6, 0.1, 0.98, 0.02), '#8f98a6', { at: [0, 0.06, 0], ...SATIN });
  for (const z of span(7, 0.14)) k.add(brick(3.5, 0.4, 0.05), '#c2cad6', { at: [0, 0.3, z], ...SATIN });
});

export const ribbonPort = cached((k) => {
  k.add(box(3.1, 0.36, 0.72, 0.04), '#1f1c24', { at: [0, 0.18, 0], rough: 0.5 });
  k.add(brick(2.8, 0.02, 0.44), '#0c0a0f', { at: [0, 0.36, 0] });
  for (const x of span(16, 0.17)) for (const z of [-0.09, 0.09]) k.add(brick(0.05, 0.14, 0.05), GOLD, { at: [x, 0.38, z], ...STEEL });
  k.pair(box(0.26, 0.5, 0.26, 0.05), '#d8362c', { at: [1.66, 0.25, 0], rough: 0.4 });
});

export const canRow = cached((k) => {
  span(6, 0.6).forEach((x, i) => {
    k.add(turned([[0, 0.23], [0.03, 0.25], [0.66, 0.25], [0.72, 0.22]], 18), i % 2 ? '#2b2830' : '#c23b31', { at: [x, 0, 0], rough: 0.28 });
    k.add(post(0.19, 0.012, 18), '#dfe4ec', { at: [x, 0.715, 0], ...STEEL });
    k.add(brick(0.26, 0.006, 0.025), '#6f747d', { at: [x, 0.73, 0], turn: [0, 0.5, 0] });
  });
});

/* ---- big things for the casing beside the maze ---- */

const cable = (k, points, r, color, steps = 24) => k.add(rod(points, r, r, 8, steps), color, { rough: 0.4 });

export const floppies = cached((k) => {
  [['#2f55d4', 0.06, 0], ['#e8412f', -0.22, 0.13], ['#2b2830', 0.16, 0.26]].forEach(([color, yaw, y]) => {
    const at = (x, dy, z) => [x * Math.cos(yaw) + z * Math.sin(yaw), y + dy, z * Math.cos(yaw) - x * Math.sin(yaw)];
    k.add(box(2.5, 0.12, 2.6, 0.05), color, { at: at(0, 0.06, 0), turn: [0, yaw, 0], rough: 0.4 });
    k.add(box(1.3, 0.04, 0.8, 0.015), '#d5dae2', { at: at(0.15, 0.115, -0.9), turn: [0, yaw, 0], ...SATIN });
    k.add(brick(0.3, 0.042, 0.6), color, { at: at(0.35, 0.118, -0.9), turn: [0, yaw, 0] });
    k.add(brick(1.9, 0.012, 1.25), '#fff8ea', { at: at(0, 0.125, 0.6), turn: [0, yaw, 0], rough: 0.8 });
    for (const dz of [0.35, 0.6, 0.85]) k.add(brick(1.6, 0.014, 0.03), '#9ab0d8', { at: at(0, 0.126, dz), turn: [0, yaw, 0] });
  });
});

export const discs = cached((k) => {
  k.add(turned([[0, 1.45], [0.05, 1.45], [0.05, 1.45], [0.05, 0.42], [0.05, 0.42]], 48), '#dfe8ff', { rough: 0.1, metal: 1 });
  k.add(post(0.44, 0.09, 32, 0.01), '#fff8ea', { rough: 0.3 });
  k.add(post(0.2, 0.096, 24, 0.001), '#17151b');
  [[1.34, '#ff8fd0'], [1.12, '#8fe8ff'], [0.9, '#fff39a'], [0.68, '#a8ff9a']].forEach(([r, c], i) => {
    k.add(post(r, 0.056 + i * 0.006, 48, 0.001), c, { rough: 0.12, metal: 0.9 });
  });
});

export const bigFan = cached((k) => {
  k.add(loft([[0, 4.2, 4.2, 0.4], [0.5, 4.2, 4.2, 0.4], [0.58, 4.05, 4.05, 0.36], [0.58, 4.05, 4.05, 0.36]], 4), PLASTIC, { rough: 0.45 });
  k.add(post(1.9, 0.02, 40), '#0f0d12', { at: [0, 0.575, 0], rough: 0.9 });
  for (const r of [1.9, 1.4, 0.9]) k.add(hoop(r, 0.045, 40, 6), '#c3cad4', { at: [0, 1.0 - (r - 0.9) * 0.3, 0], ...STEEL });
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * PI * 2 + PI / 4;
    const p = (r, y) => [Math.cos(a) * r, y, Math.sin(a) * r];
    k.add(rod([p(0.2, 1.02), p(0.9, 1.02), p(1.4, 0.87), p(2.3, 0.6)], 0.045, 0.045, 6, 10), '#c3cad4', STEEL);
    k.add(post(0.2, 0.08, 14), '#c3cad4', { at: p(2.42, 0.56), ...STEEL });
  }
});

export const speaker = cached((k) => {
  k.add(turned([[0, 1.5], [0.24, 1.5], [0.3, 1.42], [0.3, 1.42], [0.3, 1.24]], 40), '#aab3c0', SATIN);
  k.add(turned([[0.28, 1.27], [0.36, 1.18], [0.36, 1.08], [0.28, 1.0], [0.1, 0.42], [0.1, 0.42]], 36), '#2b2830', { rough: 0.85 });
  k.add(dome(0.42, 24, 8), '#4a4555', { at: [0, 0.1, 0], size: [1, 0.7, 1], rough: 0.4 });
});

export const processor = cached((k) => {
  k.add(box(3.5, 0.2, 3.5, 0.06), '#1b7a53', { at: [0, 0.1, 0], rough: 0.4 });
  k.add(box(2.5, 0.22, 2.5, 0.12, 2), '#d9dee6', { at: [0, 0.3, 0], rough: 0.3, metal: 0.9 });
  for (const x of span(12, 0.27)) for (const s of [-1, 1]) {
    k.add(brick(0.12, 0.04, 0.24), GOLD, { at: [x, 0.2, s * 1.55], ...STEEL });
    k.add(brick(0.24, 0.04, 0.12), GOLD, { at: [s * 1.55, 0.2, x], ...STEEL });
  }
});

export const bigCans = group([[canBlue, -0.9, -0.7, 2.6], [canBlack, 0.75, -0.3, 3.1], [canGold, -0.5, 1, 2.1]]);
export const bigSink = cached((k) => {
  k.add(box(3.8, 0.24, 3, 0.05), '#8f98a6', { at: [0, 0.12, 0], ...SATIN });
  for (const x of span(13, 0.28)) k.add(brick(0.09, 1.0, 2.9), '#c2cad6', { at: [x, 0.7, 0], ...SATIN });
});

export const mouse = cached((k) => {
  k.add(loft([[0, 1.5, 2.4, 0.6], [0.3, 1.56, 2.46, 0.62], [0.6, 1.4, 2.2, 0.6], [0.78, 1.0, 1.7, 0.46], [0.84, 0.5, 1.0, 0.24]], 8), '#eadfc3', { rough: 0.45 });
  for (const s of [-1, 1]) k.add(box(0.62, 0.12, 0.9, 0.05, 2), '#fdf8e8', { at: [s * 0.34, 0.68, -0.72], turn: [-0.32, 0, 0], rough: 0.4 });
  cable(k, [[0, 0.3, -1.2], [0.1, 0.2, -1.9], [0.9, 0.12, -2.4], [1.6, 0.1, -3.4], [1.2, 0.1, -4.6]], 0.09, '#a3906a');
});

const looseKey = (k, color, x, z, art, yaw) => {
  k.add(loft([[0, 1.25, 1.25, 0.24], [0.1, 1.25, 1.25, 0.24], [0.52, 1.05, 1.05, 0.2], [0.62, 0.96, 0.96, 0.19], [0.65, 0.84, 0.84, 0.17], [0.62, 0.5, 0.5, 0.12]], 5), color, { at: [x, 0, z], turn: [0, yaw, 0], rough: 0.35 });
  k.add(relief(art, 0.5, 0.03), '#4a4032', { at: [x, 0.625, z], turn: [0, yaw, 0] });
};
const ARROW = ['  #  ', ' ### ', '#####', '  #  ', '  #  '];
export const arrowKeys = cached((k) => {
  looseKey(k, '#fdf8e8', 0, -0.7, ARROW, 0);
  looseKey(k, '#eadfc3', -1.35, 0.65, ARROW, PI / 2);
  looseKey(k, '#eadfc3', 0, 0.65, ARROW, PI);
  looseKey(k, '#ff7a5c', 1.35, 0.65, ARROW, -PI / 2);
});

/** A loom of power leads running a whole slab's height. */
export const cables = cached((k) => {
  ['#e8412f', '#2b2830', '#f1c53f', '#2b2830', '#e8412f', '#e07a1f'].forEach((color, i) => {
    const x = (i - 2.5) * 0.3;
    const wave = (z, a) => [x + Math.sin(z * 0.52 + a) * 0.22, 0.15 + (i % 2) * 0.05, z];
    cable(k, [-6, -4, -2, 0, 2, 4, 6].map((z) => wave(z, z === -6 || z === 6 ? 0 : i * 0.5)), 0.14, color, 30);
  });
  for (const z of [-3, 3]) k.add(box(2.1, 0.42, 0.3, 0.08), '#1f1c24', { at: [0, 0.18, z] });
});

/** The mouth of a tunnel. */
export const portal = cached((k) => {
  k.add(brick(1.5, 1.14, 0.04), '#0b0912', { at: [0, 0.57, -0.24], rough: 1 });
  k.pair(box(0.42, 1.24, 0.5, 0.08, 2), '#d5dae2', { at: [0.92, 0.6, 0], ...SATIN });
  k.add(box(2.3, 0.4, 0.56, 0.1, 2), '#d5dae2', { at: [0, 1.32, 0], ...SATIN });
  k.pair(box(0.07, 1.1, 0.07, 0.03), '#3fe3ff', { at: [0.72, 0.55, 0.25], glow: 0.85 });
  k.add(box(1.5, 0.07, 0.07, 0.03), '#3fe3ff', { at: [0, 1.11, 0.25], glow: 0.85 });
  k.add(relief(['#  #  ', ' #  # ', '  #  #', ' #  # ', '#  #  '], 0.4, 0.03), '#3fe3ff', { at: [0, 1.52, 0], turn: [0, PI / 2, 0], glow: 0.6, beat: 0.6, phase: 0.3 });
});
