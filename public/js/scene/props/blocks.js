// Block Party: everything is made of cubes, and nothing is round. The grain on
// every surface comes from the level's own shading; see ../levels.js.
import {
  brick, cluster, prop, span,
} from '../kit.js';

const LEAF = ['#3f9b35', '#58b548', '#4aa83e'];
const LOG = '#6b4a2b';
const PLANK = '#b98a52';
const STONE = '#8b9097';
const DULL = { rough: 0.95 };

/** Cubes on a grid of `u`: each is [x, y, z, colour, width, height, depth]. */
const pile = (k, u, list, finish = DULL) => {
  for (const [x, y, z, color, w = 1, h = 1, d = 1] of list) {
    k.add(brick(w * u, h * u, d * u), color, { at: [x * u, (y + h / 2) * u, z * u], ...finish });
  }
};

export const tree = prop((k) => {
  pile(k, 0.21, [
    [0, 0, 0, LOG, 1, 2.2, 1], [0, 2, 0, LEAF[0], 5, 1.5, 5], [0, 3.5, 0, LEAF[1], 3, 1, 3], [0, 4.5, 0, LEAF[2], 1.6, 0.8, 1.6],
    [2.2, 3.5, -1, LEAF[2], 1, 0.7, 1], [-1.9, 3.5, 1.6, LEAF[1], 1, 0.6, 1],
  ]);
}, { turns: true });

export const flowers = prop((k) => {
  const flower = (x, z, h, color) => pile(k, 0.09, [
    [x, 0, z, '#4aa83e', 0.7, h, 0.7], [x, h, z, '#ffd83d', 1.2, 1.2, 1.2],
    [x + 1.2, h, z, color, 1.2, 1.1, 1.2], [x - 1.2, h, z, color, 1.2, 1.1, 1.2], [x, h, z + 1.2, color, 1.2, 1.1, 1.2], [x, h, z - 1.2, color, 1.2, 1.1, 1.2],
  ]);
  flower(-3.2, -2.4, 3, '#ff5a7a');
  flower(2.8, -2.8, 4, '#ffffff');
  flower(3.4, 2.8, 2.4, '#ffb03a');
  flower(-1.4, 2.6, 3.4, '#6fb4ff');
  for (const [x, z] of [[0, 0], [-4.4, 1], [4.8, 0]]) pile(k, 0.09, [[x, 0, z, LEAF[1], 0.6, 2, 0.6], [x + 0.9, 0, z + 0.4, LEAF[0], 0.6, 1.4, 0.6]]);
}, { turns: true });

export const mushrooms = prop((k) => {
  pile(k, 0.13, [
    [-1.2, 0, -0.8, '#f3e9d2', 1.4, 2.6, 1.4], [-1.2, 2.4, -0.8, '#d9352b', 4.4, 1.6, 4.4], [-1.2, 4, -0.8, '#d9352b', 2.8, 0.8, 2.8],
    [-2.4, 3.95, 0.6, '#fffaf0', 1, 0.2, 1], [0.1, 3.95, -2, '#fffaf0', 1, 0.2, 1], [-1.2, 4.75, -0.8, '#fffaf0', 1.1, 0.15, 1.1], [-1.2, 3, 1.35, '#fffaf0', 1, 0.8, 0.2],
    [2.4, 0, 2, '#f3e9d2', 1, 1.6, 1], [2.4, 1.5, 2, '#b98a52', 2.8, 1, 2.8],
  ]);
}, { turns: true });

export const torches = prop((k) => {
  for (const [x, z, h] of [[-0.24, 0.1, 5], [0.26, -0.16, 6]]) {
    k.add(brick(0.1, h * 0.1, 0.1), LOG, { at: [x, h * 0.05, z], ...DULL });
    k.add(brick(0.12, 0.12, 0.12), '#ffd13d', { at: [x, h * 0.1 + 0.05, z], glow: 0.9, beat: 0.15, phase: h / 9 });
    k.add(brick(0.07, 0.09, 0.07), '#fff3b0', { at: [x, h * 0.1 + 0.14, z], glow: 0.9 });
  }
}, { turns: true });

export const lantern = prop((k) => {
  k.add(brick(0.72, 0.66, 0.72), '#e8821c', { at: [0, 0.33, 0], ...DULL });
  for (const x of [-0.24, 0, 0.24]) k.add(brick(0.12, 0.68, 0.74), '#f0932c', { at: [x, 0.335, 0], ...DULL });
  k.add(brick(0.14, 0.14, 0.14), '#4f7a2c', { at: [0, 0.73, 0], ...DULL });
  const face = { glow: 0.85, beat: 0.1, phase: 0.7 };
  k.pair(brick(0.16, 0.14, 0.03), '#ffe45c', { at: [0.17, 0.42, 0.37], ...face });
  k.add(brick(0.44, 0.08, 0.03), '#ffe45c', { at: [0, 0.2, 0.37], ...face });
  k.pair(brick(0.08, 0.08, 0.03), '#ffe45c', { at: [0.18, 0.27, 0.37], ...face });
  // The same grin on top, for whoever looks down on it.
  k.pair(brick(0.16, 0.03, 0.14), '#ffe45c', { at: [0.17, 0.675, -0.12], ...face });
  k.add(brick(0.44, 0.03, 0.08), '#ffe45c', { at: [0, 0.675, 0.18], ...face });
});

const ore = (gem) => prop((k) => {
  k.add(brick(0.74, 0.74, 0.74), STONE, { at: [0, 0.37, 0], ...DULL });
  const bits = [[-0.2, -0.18], [0.14, -0.24], [0.22, 0.1], [-0.08, 0.06], [-0.24, 0.24], [0.08, 0.26]];
  for (const [a, b] of bits) {
    k.add(brick(0.13, 0.03, 0.13), gem, { at: [a, 0.745, b], rough: 0.25, glow: 0.2 });
    k.add(brick(0.13, 0.13, 0.03), gem, { at: [a, 0.37 + b, 0.375], rough: 0.25, glow: 0.2 });
    k.pair(brick(0.03, 0.13, 0.13), gem, { at: [0.375, 0.37 + b, a], rough: 0.25, glow: 0.2 });
  }
}, { turns: true });
export const goldOre = ore('#ffd23a');
export const gemOre = ore('#4fe8e0');

const animal = (body, face, legs, nose) => prop((k) => {
  k.add(brick(0.46, 0.36, 0.66), body, { at: [0, 0.42, -0.06], ...DULL });
  for (const x of [-0.14, 0.14]) for (const z of [-0.28, 0.16]) k.add(brick(0.12, 0.26, 0.12), legs, { at: [x, 0.13, z], ...DULL });
  k.add(brick(0.34, 0.32, 0.26), face, { at: [0, 0.6, 0.36], ...DULL });
  k.pair(brick(0.07, 0.07, 0.03), '#1d1820', { at: [0.11, 0.66, 0.49] });
  k.pair(brick(0.04, 0.04, 0.035), '#ffffff', { at: [0.09, 0.675, 0.49] });
  k.add(brick(0.16, 0.1, 0.06), nose, { at: [0, 0.53, 0.5], ...DULL });
});
export const sheep = animal('#f4f1ea', '#e0b48c', '#e0b48c', '#d49a94');
export const pig = animal('#f2a3ae', '#f2a3ae', '#e08c99', '#d9707f');

export const chest = prop((k) => {
  k.add(brick(0.78, 0.36, 0.6), '#a8702f', { at: [0, 0.18, 0], ...DULL });
  k.add(brick(0.8, 0.22, 0.62), '#bd8238', { at: [0, 0.48, 0], ...DULL });
  for (const x of [-0.37, 0.37]) k.add(brick(0.08, 0.6, 0.64), '#5b3d1e', { at: [x, 0.3, 0], ...DULL });
  k.add(brick(0.82, 0.05, 0.64), '#5b3d1e', { at: [0, 0.37, 0], ...DULL });
  k.add(brick(0.14, 0.18, 0.06), '#ffd23a', { at: [0, 0.38, 0.32], rough: 0.3, metal: 0.7 });
});

export const cactus = prop((k) => {
  k.add(brick(0.9, 0.1, 0.9), '#dcc88a', { at: [0, 0.05, 0], ...DULL });
  pile(k, 0.2, [[0, 0.5, 0, '#3d8a3a', 1.2, 4, 1.2], [1.3, 2, 0, '#3d8a3a', 1.6, 0.9, 0.9], [1.7, 2.6, 0, '#3d8a3a', 0.9, 1.3, 0.9], [-1.2, 1.4, 0, '#3d8a3a', 1.4, 0.9, 0.9], [-1.6, 2, 0, '#3d8a3a', 0.9, 1.2, 0.9], [0, 4.5, 0, '#ff7ab0', 0.6, 0.5, 0.6]]);
}, { turns: true });

export const fence = prop((k) => {
  for (const x of span(5, 0.9)) k.add(brick(0.16, 0.62, 0.16), PLANK, { at: [x, 0.31, 0], ...DULL });
  for (const y of [0.22, 0.46]) k.add(brick(3.7, 0.1, 0.1), PLANK, { at: [0, y, 0], ...DULL });
}, { turns: true });

export const cottage = prop((k) => {
  k.add(brick(1.7, 0.62, 0.86), '#e6d6ae', { at: [0, 0.31, 0], ...DULL });
  for (const x of [-0.8, 0.8]) for (const z of [-0.38, 0.38]) k.add(brick(0.16, 0.64, 0.16), LOG, { at: [x, 0.32, z], ...DULL });
  [[1.02, 0.66], [0.72, 0.8], [0.42, 0.94], [0.14, 1.08]].forEach(([d, y]) => k.add(brick(1.96, 0.15, d + 0.1), '#b8432f', { at: [0, y, 0], ...DULL }));
  k.add(brick(0.24, 0.42, 0.04), '#7a5228', { at: [0, 0.21, 0.44], ...DULL });
  k.pair(brick(0.26, 0.22, 0.04), '#ffe27a', { at: [0.48, 0.36, 0.44], glow: 0.7 });
  k.add(brick(0.2, 0.44, 0.2), STONE, { at: [0.55, 1.12, -0.16], ...DULL });
  k.add(brick(0.9, 0.1, 0.5), '#4aa83e', { at: [-1.45, 0.05, 0], ...DULL });
  for (const x of [-1.7, -1.45, -1.2]) k.add(brick(0.12, 0.24, 0.12), '#ffb03a', { at: [x, 0.2, 0], ...DULL });
  k.add(brick(0.5, 0.5, 0.5), LEAF[1], { at: [1.4, 0.25, 0.05], ...DULL });
});

export const rails = prop((k) => {
  for (const x of span(8, 0.48)) k.add(brick(0.14, 0.05, 0.8), LOG, { at: [x, 0.025, 0], ...DULL });
  for (const s of [-1, 1]) k.add(brick(3.8, 0.06, 0.07), '#c3cad4', { at: [0, 0.08, s * 0.26], rough: 0.3, metal: 0.9 });
  k.add(brick(0.92, 0.42, 0.7), '#5d6470', { at: [0.4, 0.38, 0], rough: 0.5, metal: 0.6 });
  k.add(brick(0.78, 0.04, 0.56), '#2b2f36', { at: [0.4, 0.58, 0], ...DULL });
  for (const [x, z, c] of [[0.2, -0.1, '#ffd23a'], [0.5, 0.12, '#4fe8e0'], [0.62, -0.12, '#ffd23a'], [0.3, 0.16, '#ff5a7a']]) k.add(brick(0.2, 0.18, 0.2), c, { at: [x, 0.64, z], rough: 0.2, glow: 0.15 });
  for (const x of [0.12, 0.68]) for (const s of [-1, 1]) k.add(brick(0.2, 0.2, 0.06), '#2b2f36', { at: [x, 0.14, s * 0.36], ...DULL });
}, { turns: true });

export const flock = cluster([[sheep, -1.2, 0.05, 1, 0.5], [pig, 0.1, -0.1, 1, -0.6], [sheep, 1.3, 0.1, 0.8, -0.2]]);

/* ---- beside the maze ---- */

export const hill = prop((k) => {
  const steps = [[4.4, 0.7, 4.2, '#8a5a35'], [3.5, 0.7, 3.3, '#8a5a35'], [2.5, 0.8, 2.4, STONE], [1.5, 0.8, 1.5, STONE]];
  let y = 0;
  steps.forEach(([w, h, d, color], i) => {
    const x = i * 0.14 - 0.2;
    k.add(brick(w, h, d), color, { at: [x, y + h / 2, -i * 0.12], ...DULL });
    y += h;
    k.add(brick(w + 0.02, 0.16, d + 0.02), i < 2 ? '#6cbf3f' : i === 2 ? STONE : '#f6fbff', { at: [x, y - 0.06, -i * 0.12], ...DULL });
  });
  // A stream coming down the front.
  k.add(brick(0.5, 0.06, 0.6), '#3f8bff', { at: [-0.4, 1.4, 1.42], rough: 0.1, glow: 0.12 });
  k.add(brick(0.5, 0.74, 0.08), '#5aa2ff', { at: [-0.4, 1.03, 1.72], rough: 0.1, glow: 0.12 });
  k.add(brick(0.5, 0.06, 0.6), '#3f8bff', { at: [-0.4, 0.68, 1.95], rough: 0.1, glow: 0.12 });
  k.add(brick(0.5, 0.7, 0.08), '#5aa2ff', { at: [-0.4, 0.33, 2.2], rough: 0.1, glow: 0.12 });
  k.add(brick(0.2, 0.6, 0.2), LOG, { at: [1.5, 1.0, 1.5], ...DULL });
  k.add(brick(0.8, 0.6, 0.8), LEAF[1], { at: [1.5, 1.5, 1.5], ...DULL });
});
export const bigTree = prop((k) => {
  pile(k, 0.62, [
    [0, 0, 0, LOG, 1.2, 3.2, 1.2], [0, 2.7, 0, LEAF[0], 5.4, 1.5, 5.2], [0, 4.2, 0, LEAF[1], 3.8, 1.1, 3.6], [0.2, 5.3, 0, LEAF[2], 2, 0.9, 2],
    [2.4, 4.2, 1.6, LEAF[2], 1.2, 0.6, 1.2], [-2.2, 4.2, -1.4, LEAF[2], 1.2, 0.5, 1.4], [1.7, 0, 1.7, '#d9352b', 0.7, 0.7, 0.7], [-1.8, 0, 1.5, '#ffd83d', 0.4, 0.8, 0.4],
  ]);
}, { turns: true });
export const castle = prop((k) => {
  k.add(brick(3, 1.5, 2), STONE, { at: [0, 0.75, 0], ...DULL });
  for (const [x, z, h] of [[-1.6, 0.9, 2.5], [1.6, 0.9, 2.5], [0, -0.8, 3.3]]) {
    k.add(brick(0.95, h, 0.95), '#9aa0a8', { at: [x, h / 2, z], ...DULL });
    for (const dx of [-0.36, 0, 0.36]) for (const dz of [-0.36, 0, 0.36]) if (dx || dz) k.add(brick(0.22, 0.24, 0.22), '#9aa0a8', { at: [x + dx, h + 0.12, z + dz], ...DULL });
    k.add(brick(0.2, 0.3, 0.04), '#ffe27a', { at: [x, h * 0.68, z + 0.48], glow: 0.7 });
  }
  k.add(brick(0.8, 1.0, 0.06), '#5b3d1e', { at: [0, 0.5, 1.01], ...DULL });
  for (const x of span(5, 0.5)) k.add(brick(0.26, 0.2, 0.26), STONE, { at: [x, 1.6, 0.86], ...DULL });
  k.add(brick(0.06, 1.0, 0.06), LOG, { at: [0, 3.9, -0.8], ...DULL });
  k.add(brick(0.7, 0.4, 0.05), '#ff4f7c', { at: [0.37, 4.2, -0.8], ...DULL });
});
export const balloon = prop((k) => {
  const [a, b] = ['#ff5a46', '#fff3d6'];
  [[1.4, 2.2, a], [2.4, 2.7, b], [3, 3.3, a], [3, 3.9, b], [2.4, 4.5, a], [1.4, 5, b]].forEach(([w, y, c]) => k.add(brick(w, 0.62, w), c, { at: [0, y, 0], ...DULL }));
  k.add(brick(0.86, 0.6, 0.86), PLANK, { at: [0, 0.75, 0], ...DULL });
  for (const x of [-0.36, 0.36]) for (const z of [-0.36, 0.36]) k.add(brick(0.05, 0.95, 0.05), LOG, { at: [x, 1.5, z], ...DULL });
  k.add(brick(0.2, 0.26, 0.2), '#ffd13d', { at: [0, 1.45, 0], glow: 0.9, beat: 0.4, phase: 0.6 });
}, { turns: true });
