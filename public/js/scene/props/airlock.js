// Airlock: a space station with a crew of one too many.
import {
  THREE, ball, box, brick, cluster, dome, hoop, loft, post, prop, relief, rod, span, spike, turned,
} from '../kit.js';

const PI = Math.PI;
const HULL = '#dfe5ec';
const DARK = '#3a4552';
const AMBER = '#ffb52e';
const RED = '#ff4b3e';
const GLASS = '#7fe3ff';
const SATIN = { rough: 0.38, metal: 0.65 };
const PLATE = { rough: 0.5, metal: 0.25 };
const LAMP = { glow: 0.85, rough: 0.3 };

export const terminal = prop((k) => {
  k.add(box(0.86, 0.42, 0.5, 0.05), DARK, { at: [0, 0.21, 0], ...PLATE });
  k.add(box(0.86, 0.1, 0.62, 0.03), HULL, { at: [0, 0.46, 0.04], turn: [0.35, 0, 0], ...PLATE });
  k.add(box(0.8, 0.5, 0.1, 0.04), HULL, { at: [0, 0.72, -0.24], turn: [-0.45, 0, 0], ...PLATE });
  k.add(brick(0.68, 0.38, 0.03), '#0c2433', { at: [0, 0.74, -0.18], turn: [-0.45, 0, 0], rough: 0.1 });
  k.add(relief(['#      ', '##   # ', '### ###', '#######'], 0.5, 0.02), GLASS, { at: [0, 0.75, -0.155], turn: [PI / 2 - 0.45, 0, 0], ...LAMP });
  [[-0.28, RED], [-0.1, AMBER], [0.08, '#7dff9a'], [0.26, GLASS]].forEach(([x, c], i) => {
    k.add(box(0.11, 0.05, 0.08, 0.02), c, { at: [x, 0.51, 0.1], turn: [0.35, 0, 0], ...LAMP, beat: 0.7, phase: i * 0.23 });
  });
});

export const tank = prop((k) => {
  k.add(turned([[0, 0.2], [0.03, 0.26], [0.3, 0.34], [0.62, 0.34], [0.86, 0.22], [0.92, 0.08]], 22), HULL, { at: [0, 0.04, 0], ...SATIN });
  k.add(turned([[0.36, 0.352], [0.54, 0.352]], 22), AMBER, { at: [0, 0.04, 0], rough: 0.4 });
  k.add(post(0.09, 0.1, 10), DARK, { at: [0, 0.94, 0], ...SATIN });
  for (let i = 0; i < 3; i++) k.add(rod([[Math.cos(i * 2.1) * 0.3, 0.3, Math.sin(i * 2.1) * 0.3], [Math.cos(i * 2.1) * 0.46, 0, Math.sin(i * 2.1) * 0.46]], 0.035, 0.035, 5, 2), DARK, SATIN);
}, { turns: true });

export const beacon = prop((k) => {
  k.add(post(0.32, 0.16, 18), DARK, PLATE);
  k.add(hoop(0.31, 0.035, 20, 6), AMBER, { at: [0, 0.12, 0], rough: 0.4 });
  k.add(turned([[0.15, 0.2], [0.34, 0.2], [0.44, 0.15], [0.49, 0.05]], 18), '#ff8a2a', { glow: 0.95, beat: 0.75, phase: 0.18, rough: 0.1 });
  for (let i = 0; i < 4; i++) k.add(rod([[Math.cos(i * PI / 2) * 0.24, 0.14, Math.sin(i * PI / 2) * 0.24], [Math.cos(i * PI / 2) * 0.2, 0.5, Math.sin(i * PI / 2) * 0.2], [0, 0.56, 0]], 0.018, 0.018, 4, 5), HULL, SATIN);
}, { turns: true });

export const pod = prop((k) => {
  k.add(post(0.4, 0.2, 22), HULL, PLATE);
  k.add(post(0.33, 0.05, 20), '#5b3d2a', { at: [0, 0.18, 0], rough: 0.9 });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * PI * 2;
    k.add(rod([[0, 0.22, 0], [Math.cos(a) * 0.12, 0.42, Math.sin(a) * 0.12], [Math.cos(a) * 0.24, 0.4, Math.sin(a) * 0.24]], 0.045, 0.012, 5, 6), i % 2 ? '#58b548' : '#7ddb4a', { rough: 0.5 });
  }
  k.add(ball(0.08, 10, 8), '#ff7ab0', { at: [0, 0.5, 0], glow: 0.2 });
  for (let i = 0; i < 4; i++) k.add(new THREE.TorusGeometry(0.38, 0.016, 5, 16, PI), GLASS, { at: [0, 0.2, 0], turn: [0, (i * PI) / 4, 0], rough: 0.1, glow: 0.3 });
  k.add(hoop(0.27, 0.014, 20, 5), GLASS, { at: [0, 0.46, 0], glow: 0.3 });
}, { turns: true });

export const reactor = prop((k) => {
  k.add(turned([[0, 0.44], [0.12, 0.44], [0.18, 0.34], [0.18, 0.34]], 8), DARK, PLATE);
  k.add(post(0.16, 0.6, 14), '#5df2ff', { at: [0, 0.16, 0], ...LAMP });
  for (const y of [0.3, 0.46, 0.62]) k.add(hoop(0.24, 0.045, 18, 6), HULL, { at: [0, y, 0], ...SATIN });
  k.add(turned([[0.72, 0.3], [0.84, 0.3], [0.9, 0.2], [0.9, 0.2]], 8), DARK, PLATE);
}, { turns: true });

export const hatch = prop((k) => {
  k.add(loft([[0, 0.98, 0.98, 0.28], [0.1, 0.98, 0.98, 0.28], [0.15, 0.86, 0.86, 0.26], [0.15, 0.86, 0.86, 0.26]], 6), HULL, PLATE);
  k.add(hoop(0.24, 0.04, 22, 7), RED, { at: [0, 0.26, 0], rough: 0.35 });
  for (const a of [0, PI / 3, (2 * PI) / 3]) k.add(rod([[Math.cos(a) * 0.24, 0.26, Math.sin(a) * 0.24], [-Math.cos(a) * 0.24, 0.26, -Math.sin(a) * 0.24]], 0.024, 0.024, 5, 1), RED, { rough: 0.35 });
  k.add(post(0.06, 0.28, 10), DARK, SATIN);
  for (const x of [-1, 1]) for (const z of [-1, 1]) k.add(post(0.05, 0.03, 6), DARK, { at: [x * 0.32, 0.15, z * 0.32], ...SATIN });
}, { turns: true });

export const cargo = prop((k) => {
  k.add(box(0.8, 0.6, 0.72, 0.05), '#4d7fb8', { at: [0, 0.32, 0], ...PLATE });
  for (const x of [-0.22, 0.22]) k.add(box(0.1, 0.64, 0.76, 0.03), HULL, { at: [x, 0.32, 0], ...PLATE });
  k.add(relief(['#   #', ' # # ', '  #  ', ' # # ', '#   #'], 0.18, 0.02), AMBER, { at: [0, 0.63, 0], rough: 0.5 });
  k.add(box(0.36, 0.26, 0.34, 0.03), AMBER, { at: [0.12, 0.76, -0.08], turn: [0, 0.4, 0], ...PLATE });
}, { turns: true });

export const antenna = prop((k) => {
  k.add(post(0.26, 0.14, 8), DARK, PLATE);
  k.add(rod([[0, 0.1, 0], [0, 0.95, 0]], 0.035, 0.02, 6, 1), HULL, SATIN);
  k.add(turned([[0, 0.05], [0.05, 0.22], [0.15, 0.36], [0.17, 0.36], [0.06, 0.16], [0.04, 0.02]], 18), HULL, { at: [0, 0.6, 0.03], turn: [0.7, 0, 0], ...SATIN });
  k.add(ball(0.05, 8, 6), RED, { at: [0, 0.98, 0], ...LAMP, beat: 0.9, phase: 0.33 });
}, { turns: true });

export const pipes = prop((k) => {
  [[-0.28, 0.13, '#c9d2dc'], [0, 0.16, '#ff8a2a'], [0.3, 0.11, '#7f8b98']].forEach(([z, r, c]) => {
    k.add(rod([[-1.8, r, z], [1.8, r, z]], r, r, 10, 1), c, SATIN);
    for (const x of [-1.5, -0.2, 1.1]) k.add(turned([[-0.05, r * 1.28], [0.05, r * 1.28]], 12), DARK, { at: [x + z * 0.6, r, z], turn: [0, 0, PI / 2], ...SATIN });
  });
  k.add(hoop(0.17, 0.035, 16, 6), RED, { at: [0.5, 0.46, 0], rough: 0.35 });
  k.add(post(0.05, 0.3, 8), DARK, { at: [0.5, 0.18, 0], ...SATIN });
}, { turns: true });

export const solarPanel = prop((k) => {
  k.add(box(0.5, 0.36, 0.5, 0.05), HULL, { at: [0, 0.2, 0], ...PLATE });
  for (const s of [-1, 1]) {
    k.add(box(1.5, 0.05, 0.84, 0.02), HULL, { at: [s * 1.08, 0.46, 0], turn: [0.12, 0, 0], ...SATIN });
    for (const x of span(4, 0.36)) for (const z of span(2, 0.38)) k.add(brick(0.32, 0.02, 0.34), '#1f3f9e', { at: [s * 1.08 + x, 0.488 - z * 0.12, z], turn: [0.12, 0, 0], rough: 0.08, metal: 0.8 });
  }
}, { turns: true });

export const escapePod = prop((k) => {
  k.add(turned([[-1.3, 0.12], [-1.2, 0.36], [-0.5, 0.46], [0.6, 0.44], [1.15, 0.26], [1.4, 0.04]], 20), HULL, { at: [0, 0.46, 0], turn: [0, 0, -PI / 2], ...PLATE });
  k.add(turned([[-0.2, 0.47], [0.1, 0.472]], 20), '#ff8a2a', { at: [0, 0.46, 0], turn: [0, 0, -PI / 2], rough: 0.4 });
  for (const x of [0.35, 0.72]) k.add(ball(0.11, 12, 8), GLASS, { at: [x, 0.8 - (x - 0.3) * 0.2, 0], size: [1, 0.5, 1], glow: 0.6, rough: 0.05 });
  for (const a of [0, 2.1, 4.2]) k.add(box(0.5, 0.36, 0.06, 0.02), RED, { at: [-1.1, 0.46 + Math.cos(a) * 0.42, Math.sin(a) * 0.42], turn: [a, 0, 0], ...PLATE });
  k.add(turned([[0, 0.24], [0.2, 0.3], [0.2, 0.22]], 16), DARK, { at: [-1.24, 0.46, 0], turn: [0, 0, PI / 2], ...SATIN });
  k.add(post(0.2, 0.03, 14), '#5df2ff', { at: [-1.4, 0.46, 0], turn: [0, 0, PI / 2], ...LAMP });
  k.pair(box(0.16, 0.12, 0.9, 0.03), DARK, { at: [0.6, 0.06, 0], ...PLATE });
}, { turns: true });

/* ---- beside the maze ---- */

const rocketAt = (k, size) => {
  k.add(turned([[0.5, 0.5], [0.8, 0.66], [2.4, 0.7], [3.2, 0.56], [3.9, 0.26], [4.2, 0.03]].map(([y, r]) => [y * size, r * size]), 26), HULL, PLATE);
  k.add(turned([[3.2, 0.565], [3.9, 0.265], [4.21, 0.035]].map(([y, r]) => [y * size, r * size]), 26), RED, { rough: 0.4 });
  k.add(turned([[1.2, 0.692], [1.45, 0.7]].map(([y, r]) => [y * size, r * size]), 26), RED, { rough: 0.4 });
  k.add(ball(0.26 * size, 18, 12), GLASS, { at: [0, 2.3 * size, 0.56 * size], glow: 0.35, rough: 0.05 });
  k.add(new THREE.TorusGeometry(0.28 * size, 0.06 * size, 8, 22), DARK, { at: [0, 2.3 * size, 0.62 * size], ...SATIN });
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * PI * 2 + PI / 4;
    k.add(box(0.1 * size, 1.3 * size, 0.8 * size, 0.05), RED, { at: [Math.sin(a) * 0.86 * size, 0.7 * size, Math.cos(a) * 0.86 * size], turn: [-0.3, a, 0], ...PLATE });
  }
  k.add(turned([[0.1, 0.44], [0.5, 0.3]].map(([y, r]) => [y * size, r * size]), 20), DARK, SATIN);
};
export const rocket = prop((k) => {
  k.add(turned([[0, 1.7], [0.18, 1.7], [0.24, 1.55], [0.24, 1.55]], 8), DARK, PLATE);
  k.add(hoop(1.5, 0.05, 8, 5), AMBER, { at: [0, 0.24, 0], ...LAMP, beat: 0.6, phase: 0.2 });
  rocketAt(k, 1.05);
});
export const satellite = prop((k) => {
  k.add(rod([[0, 0, 0], [0, 1.5, 0]], 0.1, 0.07, 8, 1), DARK, SATIN);
  k.add(box(0.9, 0.9, 1.2, 0.1, 2), '#e8b64a', { at: [0, 1.9, 0], rough: 0.3, metal: 0.8 });
  for (const s of [-1, 1]) {
    k.add(rod([[s * 0.4, 1.9, 0], [s * 0.8, 1.9, 0]], 0.05, 0.05, 6, 1), HULL, SATIN);
    k.add(box(1.5, 0.06, 1.7, 0.02), HULL, { at: [s * 1.5, 1.9, 0], turn: [0.35, 0, 0], ...SATIN });
    for (const x of span(3, 0.46)) for (const z of span(3, 0.52)) k.add(brick(0.42, 0.03, 0.47), '#1f3f9e', { at: [s * 1.5 + x, 1.935 - z * 0.36, z * 0.95], turn: [0.35, 0, 0], rough: 0.08, metal: 0.8 });
  }
  k.add(turned([[0, 0.05], [0.1, 0.34], [0.28, 0.56], [0.31, 0.56], [0.12, 0.28], [0.07, 0.02]], 22), HULL, { at: [0, 2.35, 0.2], turn: [0.6, 0, 0], ...SATIN });
});
export const planet = prop((k) => {
  k.add(ball(1.35, 34, 24), '#e0885a', { at: [0, 1.7, 0], rough: 0.8 });
  for (const [y, r, c] of [[0.5, 1.262, '#f0b98a'], [-0.1, 1.352, '#c96a44'], [-0.62, 1.21, '#f0b98a']]) k.add(turned([[-0.12, r * 0.995], [0.12, r * 0.995]], 34), c, { at: [0, 1.7 + y, 0], rough: 0.8 });
  for (const [r, c] of [[1.95, '#f6dcae'], [2.2, '#d9b27c'], [2.42, '#f6dcae']]) k.add(new THREE.RingGeometry(r - 0.1, r + 0.1, 48).rotateX(-PI / 2), c, { at: [0, 1.7, 0], turn: [0.35, 0, 0.3], rough: 0.6, glow: 0.1 });
}, { turns: true });
export const thruster = prop((k) => {
  k.add(box(3.9, 0.5, 3.2, 0.14, 2), DARK, { at: [0, 0.25, 0], ...PLATE });
  for (const x of [-1, 1]) {
    k.add(turned([[0.4, 0.5], [0.9, 0.62], [1.5, 0.86], [1.56, 0.86], [1.5, 0.76], [0.9, 0.5]], 26), HULL, { at: [x, 0, 0], ...SATIN });
    k.add(post(0.56, 0.05, 22), '#5df2ff', { at: [x, 0.95, 0], ...LAMP });
    k.add(dome(0.34, 16, 8), '#e8fdff', { at: [x, 1.0, 0], ...LAMP });
    for (const y of [0.7, 1.1]) k.add(hoop(y === 0.7 ? 0.58 : 0.72, 0.05, 24, 6), AMBER, { at: [x, y, 0], rough: 0.4 });
  }
  k.add(spike(0.3, 1.2, 12), RED, { at: [0, 0.5, -1.1], ...PLATE });
});
export const depot = cluster([[cargo, -1.1, -0.8, 1.6, 0.2], [cargo, 0.6, -1, 1.5, -0.3], [cargo, -0.2, 0.7, 1.4, 0.6], [tank, 1.4, 0.7, 1.8], [beacon, -1.6, 0.9, 1.4]]);
