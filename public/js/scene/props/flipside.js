// The Flip Side: the same town, gone wrong. Vines, spores, and fairy lights
// that flicker when something is near.
import {
  THREE, ball, box, brick, cluster, dome, lettering, post, prop, rod, span, turned,
} from '../kit.js';

const PI = Math.PI;
const BARK = '#2d2429';
const VINE = '#54222c';
const ROT = '#3d4c55';
const EMBER = '#ff3a2a';
const SPORE = '#7fe9ff';
const BULBS = ['#ff4b3e', '#ffd21f', '#4dff7c', '#49a6ff', '#ff8fd0'];
const DULL = { rough: 0.9 };
const WET = { rough: 0.3 };

const branch = (k, points, from, to, color = BARK) => k.add(rod(points, from, to, 6, 10), color, DULL);

export const deadTree = prop((k) => {
  branch(k, [[0, 0, 0], [0.05, 0.45, 0.02], [-0.04, 0.85, 0], [0.12, 1.3, -0.04]], 0.13, 0.025);
  branch(k, [[0.02, 0.55, 0], [0.25, 0.8, 0.1], [0.46, 0.92, 0.04], [0.5, 1.16, 0.1]], 0.06, 0.012);
  branch(k, [[-0.02, 0.7, 0], [-0.26, 0.92, -0.08], [-0.34, 1.16, 0.04], [-0.54, 1.24, 0]], 0.055, 0.012);
  branch(k, [[-0.04, 0.4, 0.02], [-0.2, 0.52, 0.22], [-0.18, 0.72, 0.4]], 0.045, 0.012);
  for (const a of [0.4, 1.9, 3.3, 4.7]) branch(k, [[0, 0.12, 0], [Math.cos(a) * 0.24, 0.05, Math.sin(a) * 0.24], [Math.cos(a) * 0.46, 0.01, Math.sin(a) * 0.46]], 0.06, 0.015);
}, { turns: true });

const cap = (k, x, z, h, r, lean = 0) => {
  k.add(rod([[x, 0, z], [x + lean * 0.5, h * 0.6, z], [x + lean, h, z]], r * 0.26, r * 0.2, 7, 5), '#b8d3d6', DULL);
  k.add(dome(r, 18, 8), '#2f6f86', { at: [x + lean, h - r * 0.1, z], size: [1, 0.72, 1], ...WET });
  k.add(turned([[0, r * 0.98], [0.02, r * 0.7], [0.03, r * 0.25]], 18), SPORE, { at: [x + lean, h - r * 0.13, z], glow: 0.8 });
  for (let i = 0; i < 5; i++) {
    const a = i * 1.9 + x * 9;
    const s = r * (0.35 + 0.1 * (i % 3));
    k.add(ball(r * 0.13, 8, 6), SPORE, { at: [x + lean + Math.cos(a) * s, h - r * 0.1 + Math.sqrt(r * r - s * s) * 0.72, z + Math.sin(a) * s], size: [1, 0.5, 1], glow: 0.75, beat: 0.35, phase: (i * 0.21) % 1 });
  }
};
export const glowCaps = prop((k) => {
  cap(k, -0.2, -0.15, 0.66, 0.34, 0.05);
  cap(k, 0.3, 0.05, 0.4, 0.23, 0.03);
  cap(k, -0.08, 0.34, 0.24, 0.16, -0.02);
}, { turns: true });

export const fairyLights = prop((k) => {
  k.pair(rod([[0.44, 0, 0], [0.42, 0.95, 0]], 0.04, 0.03, 6, 2), BARK, DULL);
  const line = [[-0.42, 0.92, 0], [-0.2, 0.7, 0.04], [0, 0.64, 0.02], [0.2, 0.7, -0.02], [0.42, 0.92, 0]];
  k.add(rod(line, 0.012, 0.012, 4, 14), '#1c2329');
  [-0.32, -0.16, 0, 0.16, 0.32].forEach((x, i) => {
    k.add(ball(0.065, 10, 8), BULBS[i], { at: [x, 0.58 + Math.abs(x) ** 2 * 1.5, 0.01], glow: 0.95, beat: 0.75, phase: (0.13 + i * 0.29) % 1 });
  });
});

export const deadTelly = prop((k) => {
  k.add(box(0.84, 0.6, 0.56, 0.06, 2), '#5b3a2a', { at: [0, 0.38, 0], turn: [-0.12, 0, 0], rough: 0.6 });
  k.add(box(0.56, 0.42, 0.06, 0.05, 2), '#bfe6f2', { at: [-0.09, 0.42, 0.27], turn: [-0.12, 0, 0], glow: 0.7, beat: 0.45, phase: 0.77 });
  for (const [x, y] of [[-0.22, 0.5], [-0.02, 0.38], [0.04, 0.54], [-0.16, 0.34]]) k.add(brick(0.12, 0.02, 0.02), '#26353d', { at: [x, y, 0.31] });
  k.pair(post(0.045, 0.04, 10), '#c9b48a', { at: [0.31, 0.5, 0.27], turn: [PI / 2, 0, 0] });
  k.add(post(0.045, 0.04, 10), '#c9b48a', { at: [0.31, 0.36, 0.28], turn: [PI / 2, 0, 0] });
  k.pair(rod([[0.02, 0.66, -0.08], [0.3, 1.12, -0.16]], 0.014, 0.01, 4, 2), '#9fb0b8', { rough: 0.3, metal: 0.9 });
});

export const streetLamp = prop((k) => {
  k.add(post(0.13, 0.12, 8), '#222a33', DULL);
  k.add(rod([[0, 0, 0], [0.05, 0.6, 0], [0, 1.1, 0], [0.16, 1.3, 0], [0.34, 1.24, 0]], 0.045, 0.03, 7, 14), '#222a33', DULL);
  k.add(turned([[0, 0.14], [0.08, 0.1], [0.12, 0.03]], 12), '#222a33', { at: [0.36, 1.16, 0], ...DULL });
  k.add(ball(0.09, 12, 8), '#ffd98a', { at: [0.36, 1.14, 0], glow: 0.95, beat: 0.8, phase: 0.61 });
}, { turns: true });

export const cocoon = prop((k) => {
  k.add(ball(1, 16, 12), '#4b5b52', { at: [0, 0.36, 0], size: [0.32, 0.38, 0.32], ...WET });
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * PI * 2;
    k.add(rod([[Math.cos(a) * 0.12, 0.76, Math.sin(a) * 0.12], [Math.cos(a) * 0.36, 0.42, Math.sin(a) * 0.36], [Math.cos(a) * 0.32, 0.12, Math.sin(a) * 0.32], [Math.cos(a) * 0.5, 0, Math.sin(a) * 0.5]], 0.05, 0.03, 5, 9), VINE, WET);
  }
  k.add(ball(1, 10, 8), EMBER, { at: [0, 0.7, 0], size: [0.11, 0.08, 0.11], glow: 0.9, beat: 0.4, phase: 0.45 });
}, { turns: true });

export const vines = prop((k) => {
  for (let i = 0; i < 6; i++) {
    const a = i * 1.05;
    const p = (r, y, t) => [Math.cos(a + t) * r, y, Math.sin(a + t) * r];
    k.add(rod([p(0.05, 0.05, 0), p(0.26, 0.26, 0.5), p(0.44, 0.1, 0.9), p(0.54, 0.3 + (i % 3) * 0.12, 1.2)], 0.07, 0.015, 6, 12), VINE, WET);
    if (i % 2) k.add(ball(0.04, 8, 6), EMBER, { at: p(0.54, 0.31 + (i % 3) * 0.12, 1.2), glow: 0.9, beat: 0.4, phase: i * 0.15 });
  }
}, { turns: true });

export const candles = prop((k) => {
  for (const [x, z, h] of [[-0.24, 0.1, 0.42], [0.02, -0.18, 0.62], [0.26, 0.16, 0.3]]) {
    k.add(turned([[0, 0.13], [0.03, 0.12], [0.05, 0.09], [h, 0.085], [h + 0.02, 0.06], [h, 0.03]], 12), '#e9dfc8', { at: [x, 0, z], rough: 0.6 });
    k.add(ball(1, 8, 8), '#ffc85a', { at: [x, h + 0.09, z], size: [0.035, 0.075, 0.035], glow: 0.98, beat: 0.25, phase: h });
  }
}, { turns: true });

export const letterWall = prop((k) => {
  // Whoever is on the other side can only talk in lights.
  k.pair(rod([[1.7, 0, 0], [1.68, 0.95, 0]], 0.06, 0.05, 6, 2), BARK, DULL);
  k.add(rod([[-1.68, 0.92, 0], [-0.8, 0.66, 0.05], [0, 0.6, 0], [0.8, 0.66, -0.05], [1.68, 0.92, 0]], 0.016, 0.016, 4, 20), '#1c2329');
  [...'HELP!'].forEach((c, i) => {
    const x = (i - 2) * 0.62;
    k.add(ball(0.08, 10, 8), BULBS[i], { at: [x, 0.55 + x * x * 0.11, 0], glow: 0.98, beat: 0.85, phase: (0.07 + i * 0.31) % 1 });
    k.add(lettering(c, 0.3, 0.02), '#b9a98a', { at: [x, 0.01, 0.12], ...DULL });
  });
});

export const fallenLog = prop((k) => {
  k.add(rod([[-1.7, 0.24, 0.05], [-0.5, 0.27, -0.06], [0.7, 0.25, 0.04], [1.7, 0.23, -0.03]], 0.26, 0.22, 10, 10), BARK, DULL);
  for (const x of [-1.72, 1.71]) k.add(ball(1, 12, 8), '#6d5a50', { at: [x, 0.235, 0], size: [0.03, 0.2, 0.2], ...DULL });
  cap(k, -0.7, 0.1, 0.66, 0.2, 0.04);
  cap(k, 0.45, -0.05, 0.6, 0.15, -0.03);
  cap(k, 0.9, 0.12, 0.54, 0.11, 0.02);
  branch(k, [[0.1, 0.4, 0], [0.24, 0.72, 0.12], [0.42, 0.86, 0.08]], 0.05, 0.014);
}, { turns: true });

export const fence = prop((k) => {
  span(9, 0.42).forEach((x, i) => k.add(box(0.2, 0.56 + (i % 3) * 0.07, 0.05, 0.02), i % 4 === 2 ? '#2a333a' : ROT, { at: [x, 0.3, 0], turn: [0, 0, ((i * 7) % 5) * 0.06 - 0.12], ...DULL }));
  k.add(box(3.6, 0.07, 0.06, 0.02), '#2a333a', { at: [0, 0.36, -0.04], turn: [0, 0, 0.02], ...DULL });
  k.add(rod([[-1.8, 0.05, 0.1], [-0.9, 0.42, 0.08], [0.1, 0.2, 0.12], [1.1, 0.55, 0.06], [1.8, 0.2, 0.1]], 0.05, 0.03, 6, 20), VINE, WET);
}, { turns: true });

/* ---- beside the maze ---- */

export const twistedTree = prop((k) => {
  branch(k, [[0, 0, 0], [0.4, 1.1, 0.1], [-0.2, 2.2, 0], [0.4, 3.3, -0.2]], 0.5, 0.12);
  branch(k, [[0.1, 1.5, 0], [1.0, 2.3, 0.3], [1.7, 2.4, 0.2], [2.1, 3.1, 0.4]], 0.24, 0.04);
  branch(k, [[-0.1, 2.0, 0], [-1.0, 2.7, -0.2], [-1.5, 3.4, 0.1], [-2.2, 3.5, 0]], 0.22, 0.04);
  branch(k, [[0.3, 3.0, -0.1], [0.9, 3.7, 0.2], [1.1, 4.4, 0]], 0.13, 0.03);
  for (const a of [0.2, 1.3, 2.5, 3.7, 5.0]) branch(k, [[0, 0.4, 0], [Math.cos(a) * 0.9, 0.2, Math.sin(a) * 0.9], [Math.cos(a + 0.3) * 1.9, 0.03, Math.sin(a + 0.3) * 1.9]], 0.24, 0.04);
  for (const [x, y, z] of [[1.7, 1.95, 0.2], [-1.5, 2.9, 0.1], [1.05, 3.9, 0.05]]) {
    k.add(rod([[x, y + 0.5, z], [x, y + 0.1, z]], 0.012, 0.012, 4, 1), '#1c2329');
    k.add(ball(0.13, 12, 8), EMBER, { at: [x, y, z], glow: 0.95, beat: 0.6, phase: Math.abs(x * 0.37) % 1 });
  }
});
export const crookedHouse = prop((k) => {
  const lean = [0, 0, 0.06];
  k.add(box(2.7, 2.2, 2, 0.04), '#36434c', { at: [0, 1.1, 0], turn: lean, ...DULL });
  for (const y of [0.4, 0.8, 1.2, 1.6, 2]) k.add(brick(2.74, 0.03, 2.04), '#28333b', { at: [-y * 0.06 + 0.06, y, 0], turn: lean, ...DULL });
  for (const s of [-1, 1]) k.add(box(1.75, 0.14, 2.5, 0.03), '#1d252c', { at: [s * 0.72 - 0.15, 2.72, 0], turn: [0, 0, -s * 0.72 + 0.06], ...DULL });
  k.add(new THREE.CylinderGeometry(1.32, 1.32, 1.96, 3, 1).rotateX(PI / 2).rotateZ(0), '#36434c', { at: [-0.12, 2.6, 0], size: [1.06, 0.62, 1], ...DULL });
  k.pair(box(0.5, 0.56, 0.06, 0.02), '#ffb44a', { at: [0.72, 1.55, 1.01], glow: 0.85, beat: 0.35, phase: 0.27 });
  k.add(box(0.6, 1.0, 0.06, 0.02), '#141a1f', { at: [0.05, 0.52, 1.02], ...DULL });
  k.add(box(0.36, 1.0, 0.36, 0.03), '#4a3a38', { at: [0.7, 3.2, -0.4], turn: lean, ...DULL });
  for (const x of [-1.2, 1.25]) k.add(rod([[x, 0, 1.15], [x * 0.8, 1.0, 1.12], [x * 1.05, 1.9, 1.08], [x * 0.5, 2.6, 0.9]], 0.12, 0.04, 6, 16), VINE, WET);
});
/** A way through, if you dare. */
export const rift = prop((k) => {
  k.add(ball(1, 26, 16), EMBER, { at: [0, 1.5, -0.4], size: [1.05, 1.5, 0.12], turn: [-0.6, 0, 0], glow: 0.85, beat: 0.12, phase: 0.31 });
  k.add(ball(1, 22, 14), '#ffd0a0', { at: [0, 1.52, -0.33], size: [0.5, 0.95, 0.12], turn: [-0.6, 0, 0], glow: 0.9 });
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * PI * 2;
    const p = (r, out) => [Math.cos(a) * r * 1.15, 1.5 + Math.sin(a) * r * 1.35, -0.4 - Math.sin(a) * r * 0.9 + out];
    k.add(rod([p(0.8, 0.12), p(1.15, 0.3), p(1.5, 0.05), p(2.0 + (i % 3) * 0.2, 0.25)], 0.17, 0.03, 7, 12), VINE, WET);
  }
  for (const x of [-1.4, 1.4]) k.add(rod([[x * 0.6, 0.5, 0], [x, 0.3, 0.7], [x * 1.3, 0.04, 1.5]], 0.2, 0.05, 7, 10), VINE, WET);
});
export const bigCaps = prop((k) => {
  cap(k, -0.7, -0.5, 2.5, 1.25, 0.2);
  cap(k, 1.2, 0.5, 1.5, 0.8, 0.1);
  cap(k, -0.5, 1.3, 0.8, 0.5, -0.05);
}, { turns: true });
export const junkyard = cluster([[deadTelly, -0.8, -0.4, 2, 0.4], [deadTelly, 0.9, -0.7, 1.6, -0.5], [streetLamp, 0.2, 0.6, 2.2, 0.5], [cocoon, -1.4, 1.3, 1.6], [vines, 1.3, 1.1, 1.8]]);
