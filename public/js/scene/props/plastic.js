// Plastic Paradise: a dream house, moulded in pink.
import {
  THREE, ball, box, brick, cluster, dome, hoop, loft, post, prop, rod, span, spike, turned,
} from '../kit.js';
import { heart } from '../cast.js';

const PI = Math.PI;
const PINK = '#ff7cc0';
const HOT = '#ff2f92';
const CREAM = '#fff3f7';
const TEAL = '#35c6cf';
const LILAC = '#c9a0ff';
const LEMON = '#ffe066';
const GLOSS = { rough: 0.14 };
const GILT = { rough: 0.2, metal: 0.9 };
const GOLD = '#ffc94d';

export const flamingo = prop((k) => {
  k.add(hoop(0.36, 0.11, 24, 10), CREAM, { at: [0, 0.12, 0], ...GLOSS });
  for (let i = 0; i < 6; i++) k.add(hoop(0.36, 0.115, 4, 10, PI / 6), HOT, { at: [0, 0.12, 0], turn: [0, (i * PI) / 3, 0], ...GLOSS });
  k.add(ball(1, 16, 12), PINK, { at: [0, 0.42, -0.05], size: [0.23, 0.19, 0.3], ...GLOSS });
  k.pair(ball(1, 12, 8), HOT, { at: [0.2, 0.46, -0.08], size: [0.06, 0.13, 0.22], turn: [0.25, 0, 0], ...GLOSS });
  k.add(rod([[0, 0.46, 0.18], [0, 0.72, 0.32], [0, 0.98, 0.2], [0, 1.1, 0.3], [0, 1.02, 0.42]], 0.075, 0.06, 8, 14), PINK, GLOSS);
  k.add(ball(0.095, 12, 10), PINK, { at: [0, 1.05, 0.37], ...GLOSS });
  k.add(rod([[0, 1.03, 0.44], [0, 0.98, 0.54], [0, 0.89, 0.56]], 0.05, 0.02, 6, 6), '#2b2023', GLOSS);
  k.pair(ball(0.022, 6, 5), '#2b2023', { at: [0.075, 1.09, 0.41] });
});

export const lipsticks = prop((k) => {
  const stick = (x, z, color, h) => {
    k.add(post(0.17, 0.26, 20), GOLD, { at: [x, 0, z], ...GILT });
    k.add(post(0.14, 0.14, 20), CREAM, { at: [x, 0.25, z], ...GLOSS });
    k.add(turned([[0, 0.11], [h, 0.11], [h + 0.05, 0.1], [h + 0.16, 0.05], [h + 0.17, 0.01]], 16), color, { at: [x, 0.36, z], turn: [0, 0, 0], ...GLOSS });
  };
  stick(-0.24, -0.12, HOT, 0.24);
  stick(0.22, -0.2, '#d1204f', 0.12);
  k.add(post(0.17, 0.44, 20), GOLD, { at: [0.12, 0.17, 0.3], turn: [0, 0.6, PI / 2], ...GILT });
}, { turns: true });

export const perfume = prop((k) => {
  k.add(box(0.62, 0.5, 0.34, 0.1, 3), LILAC, { at: [0, 0.27, 0], rough: 0.05, metal: 0.3, glow: 0.1 });
  k.add(box(0.4, 0.24, 0.36, 0.04, 2), CREAM, { at: [0, 0.26, 0], ...GLOSS });
  k.add(post(0.1, 0.12, 14), GOLD, { at: [0, 0.52, 0], ...GILT });
  k.add(ball(0.17, 18, 14), HOT, { at: [0, 0.76, 0], rough: 0.05, glow: 0.08 });
});

export const sundae = prop((k) => {
  k.add(turned([[0, 0.24], [0.04, 0.24], [0.07, 0.07], [0.2, 0.06], [0.3, 0.2], [0.56, 0.31], [0.58, 0.31], [0.58, 0.26]], 20), '#dff6ff', { rough: 0.05, metal: 0.4 });
  k.add(ball(0.21, 16, 12), PINK, { at: [-0.13, 0.62, 0.06], rough: 0.5 });
  k.add(ball(0.21, 16, 12), '#fff0c9', { at: [0.14, 0.62, 0.04], rough: 0.5 });
  k.add(ball(0.2, 16, 12), '#8fe0c4', { at: [0, 0.64, -0.14], rough: 0.5 });
  k.add(turned([[0, 0.16], [0.06, 0.15], [0.12, 0.09], [0.16, 0.02]], 14), '#ffffff', { at: [0, 0.78, 0], rough: 0.5 });
  k.add(ball(0.075, 12, 10), '#e3173e', { at: [0, 0.99, 0], ...GLOSS });
  k.add(rod([[0, 1.05, 0], [0.05, 1.16, 0.02]], 0.01, 0.01, 4, 2), '#4f9a34');
  k.add(brick(0.1, 0.36, 0.04), '#d99a4e', { at: [0.2, 0.86, -0.12], turn: [0.1, 0.4, -0.35] });
}, { turns: true });

export const donut = prop((k) => {
  k.add(hoop(0.3, 0.17, 26, 12), '#e0a45c', { at: [0, 0.17, 0], rough: 0.6 });
  k.add(hoop(0.3, 0.165, 26, 12), PINK, { at: [0, 0.205, 0], ...GLOSS });
  [HOT, CREAM, TEAL, LEMON].forEach((c, j) => {
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * PI * 2 + j * 0.27;
      const r = 0.24 + ((i * 3 + j) % 4) * 0.045;
      k.add(brick(0.075, 0.025, 0.025), c, { at: [Math.cos(a) * r, 0.37 - (r - 0.3) ** 2 * 2.2, Math.sin(a) * r], turn: [0, a * 2.3, 0] });
    }
  });
}, { turns: true });

export const parasol = prop((k) => {
  k.add(post(0.28, 0.08, 18), CREAM, GLOSS);
  k.add(rod([[0, 0.05, 0], [0.06, 1.05, 0]], 0.025, 0.025, 6, 1), CREAM, GLOSS);
  for (let i = 0; i < 8; i++) {
    k.add(new THREE.SphereGeometry(0.62, 4, 6, (i * PI) / 4, PI / 4, 0, PI / 2.5), i % 2 ? CREAM : HOT, { at: [0.06, 0.55, 0], size: [1, 0.86, 1], turn: [0, 0, -0.06], ...GLOSS });
  }
  k.add(ball(0.05, 10, 8), GOLD, { at: [0.1, 1.1, 0], ...GILT });
}, { turns: true });

const palmTop = (k, x, y, z, reach, color) => {
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * PI * 2;
    const p = (r, up) => [x + Math.cos(a) * r, y + up, z + Math.sin(a) * r];
    k.add(rod([p(0, 0), p(reach * 0.5, reach * 0.22), p(reach, -reach * 0.3)], reach * 0.16, 0.015, 5, 7), color, { size: 1, ...GLOSS });
  }
};
export const palm = prop((k) => {
  for (let i = 0; i < 5; i++) k.add(turned([[0, 0.085], [0.17, 0.105], [0.19, 0.08]], 12), i % 2 ? CREAM : PINK, { at: [i * 0.012, i * 0.17, 0], ...GLOSS });
  palmTop(k, 0.05, 0.9, 0, 0.55, '#3fcf9a');
  for (const [x, z] of [[0.1, 0.05], [-0.02, 0.08], [0.04, -0.07]]) k.add(ball(0.065, 10, 8), HOT, { at: [x, 0.84, z], ...GLOSS });
}, { turns: true });

export const ring = prop((k) => {
  k.add(box(0.8, 0.22, 0.62, 0.08, 3), CREAM, { at: [0, 0.12, 0], rough: 0.7 });
  k.add(new THREE.TorusGeometry(0.26, 0.045, 10, 28), GOLD, { at: [0, 0.48, 0], ...GILT });
  k.add(new THREE.OctahedronGeometry(0.2), '#ff9ad8', { at: [0, 0.86, 0], size: [1, 0.86, 1], rough: 0.03, metal: 0.3, glow: 0.22 });
});

export const loveNote = prop((k) => {
  k.add(post(0.26, 0.08, 20), CREAM, GLOSS);
  k.add(rod([[0, 0.06, 0], [0.02, 0.45, 0]], 0.03, 0.03, 6, 1), GOLD, GILT);
  k.add(heart(), HOT, { at: [0.02, 0.82, 0], size: 0.95, turn: [-0.35, 0, 0] });
});

/** A convertible with the roof down, lying along x. */
export const convertible = prop((k) => {
  k.add(loft([[0.1, 2.7, 1.0, 0.3], [0.16, 2.84, 1.1, 0.34], [0.36, 2.84, 1.1, 0.34], [0.46, 2.66, 1.0, 0.32], [0.48, 2.4, 0.86, 0.28]], 6), PINK, GLOSS);
  k.add(box(1.0, 0.1, 0.8, 0.08, 2), CREAM, { at: [-0.15, 0.46, 0], ...GLOSS });
  for (const x of [-0.42, 0.12]) k.add(box(0.12, 0.34, 0.74, 0.05, 2), CREAM, { at: [x, 0.62, 0], turn: [0, 0, 0.2], ...GLOSS });
  k.add(box(0.03, 0.3, 0.84, 0.015), '#bdf3ff', { at: [0.5, 0.64, 0], turn: [0, 0, 0.5], rough: 0.05, metal: 0.4 });
  k.add(hoop(0.12, 0.02, 14, 6), CREAM, { at: [0.34, 0.66, -0.2], turn: [0, 0, 0.9], ...GLOSS });
  for (const s of [-1, 1]) {
    for (const x of [-0.86, 0.88]) {
      k.add(post(0.25, 0.14, 22), '#2b2730', { at: [x, 0.24, s * 0.42], turn: [s * (PI / 2), 0, 0], rough: 0.6 });
      k.add(post(0.15, 0.03, 16), CREAM, { at: [x, 0.24, s * 0.555], turn: [s * (PI / 2), 0, 0], ...GLOSS });
    }
    k.add(ball(0.09, 12, 8), '#fff6c8', { at: [1.38, 0.32, s * 0.32], glow: 0.6 });
    k.add(box(0.05, 0.1, 0.2, 0.02), '#ff2038', { at: [-1.42, 0.34, s * 0.32], glow: 0.6 });
  }
  k.add(box(0.12, 0.08, 1.0, 0.03), GOLD, { at: [1.4, 0.16, 0], ...GILT });
});

export const sofa = prop((k) => {
  k.add(box(2.5, 0.3, 0.86, 0.12, 2), HOT, { at: [0, 0.22, 0], rough: 0.5 });
  k.add(box(2.5, 0.52, 0.28, 0.13, 2), HOT, { at: [0, 0.5, -0.34], rough: 0.5 });
  k.pair(box(0.3, 0.48, 0.9, 0.14, 2), HOT, { at: [1.24, 0.38, 0], rough: 0.5 });
  k.pair(box(0.9, 0.14, 0.6, 0.06, 2), PINK, { at: [0.52, 0.4, 0.07], rough: 0.6 });
  k.add(box(0.38, 0.32, 0.14, 0.07, 2), LEMON, { at: [-0.76, 0.6, -0.08], turn: [-0.3, 0.3, 0.2], rough: 0.6 });
  k.add(heart(), HOT, { at: [0.74, 0.62, -0.02], size: 0.5, turn: [-0.35, -0.2, 0] });
  for (const x of [-1.1, 1.1]) for (const z of [-0.3, 0.3]) k.add(post(0.05, 0.1, 8), GOLD, { at: [x, 0, z], ...GILT });
});

export const lounger = prop((k) => {
  k.add(box(2.3, 0.1, 0.72, 0.04, 2), CREAM, { at: [-0.4, 0.26, 0], ...GLOSS });
  for (const x of span(6, 0.36)) k.add(box(0.2, 0.05, 0.7, 0.02), TEAL, { at: [x - 0.4, 0.32, 0], rough: 0.5 });
  k.add(box(0.8, 0.1, 0.72, 0.04, 2), CREAM, { at: [-1.36, 0.46, 0], turn: [0, 0, -0.6], ...GLOSS });
  for (const x of [-1.2, 0.5]) for (const z of [-0.28, 0.28]) k.add(post(0.04, 0.24, 8), GOLD, { at: [x, 0, z], ...GILT });
  k.add(hoop(0.28, 0.1, 20, 8), LEMON, { at: [1.28, 0.1, 0], ...GLOSS });
  k.add(ball(0.2, 14, 10), HOT, { at: [1.28, 0.3, 0], ...GLOSS });
}, { turns: true });

/* ---- beside the maze ---- */

/** The front is open, so you can see who is in. */
export const dreamHouse = prop((k) => {
  const wall = { rough: 0.35 };
  for (const [y, color] of [[0, PINK], [1.25, CREAM], [2.5, PINK]]) {
    k.add(box(4, 0.12, 2, 0.04), HOT, { at: [0, y + 0.06, 0], ...GLOSS });
    k.add(brick(3.9, 1.15, 0.08), color, { at: [0, y + 0.66, -0.94], ...wall });
    k.pair(brick(0.08, 1.15, 1.9), color, { at: [1.93, y + 0.66, 0], ...wall });
    k.add(brick(0.07, 1.15, 1.4), color, { at: [y ? 0.4 : -0.4, y + 0.66, -0.2], ...wall });
    k.pair(box(0.5, 0.6, 0.04, 0.02), '#bff4ff', { at: [1.2, y + 0.74, -0.88], glow: 0.35 });
  }
  k.add(box(4.2, 0.12, 2.2, 0.04), HOT, { at: [0, 3.72, -0.05], ...GLOSS });
  k.add(heart(), HOT, { at: [0, 4.4, -0.3], size: 1.5, turn: [-0.4, 0, 0] });
  k.add(box(1.2, 0.26, 0.6, 0.08, 2), LILAC, { at: [1.1, 0.27, 0.1], rough: 0.5 });
  k.add(box(1.1, 0.24, 0.7, 0.08, 2), TEAL, { at: [-1.1, 1.52, 0], rough: 0.5 });
  k.add(box(0.3, 0.12, 0.6, 0.05, 2), CREAM, { at: [-1.5, 1.68, 0], rough: 0.5 });
  k.add(box(0.5, 0.6, 0.3, 0.04), LEMON, { at: [1.4, 1.68, -0.6], ...GLOSS });
  k.add(turned([[0, 0.2], [0.03, 0.2], [0.05, 0.03], [0.4, 0.03], [0.42, 0.34], [0.46, 0.34]], 16), CREAM, { at: [-1.2, 0.12, 0.3], ...GLOSS });
  k.add(box(0.9, 0.5, 0.2, 0.05), LILAC, { at: [-0.9, 2.88, -0.7], ...GLOSS });
  for (const x of span(9, 0.45)) k.add(post(0.035, 0.34, 8), CREAM, { at: [x, 2.6, 0.94], ...GLOSS });
  k.add(box(3.9, 0.06, 0.08, 0.03), GOLD, { at: [0, 2.96, 0.94], ...GILT });
});

export const pool = prop((k) => {
  k.add(loft([[0, 4.2, 3.2, 1.3], [0.32, 4.2, 3.2, 1.3], [0.4, 4.0, 3.0, 1.24], [0.4, 3.7, 2.7, 1.12], [0.3, 3.66, 2.66, 1.1], [0.3, 3.66, 2.66, 1.1]], 10), CREAM, GLOSS);
  k.add(loft([[0.28, 3.64, 2.64, 1.1], [0.33, 3.64, 2.64, 1.1], [0.33, 3.64, 2.64, 1.1]], 10), '#2fd0e8', { rough: 0.04, metal: 0.2, glow: 0.12 });
  for (const [x, z, r] of [[-0.7, 0.3, 0.5], [0.8, -0.4, 0.34], [-0.7, 0.3, 0.8]]) k.add(hoop(r, 0.018, 28, 4), '#d8fbff', { at: [x, 0.335, z], glow: 0.25 });
  k.add(hoop(0.4, 0.15, 24, 10), LEMON, { at: [0.8, 0.44, 0.5], ...GLOSS });
  k.add(rod([[-1.7, 1.9, -1.2], [-1.6, 1.8, -0.7], [-1.1, 1.1, -0.2], [-0.7, 0.45, 0.2]], 0.24, 0.24, 10, 16), HOT, { size: 1, ...GLOSS });
  for (const x of [-1.95, -1.5]) k.add(rod([[x, 0.2, -1.45], [x, 2.3, -1.45]], 0.045, 0.045, 6, 1), CREAM, GLOSS);
  for (const y of [0.6, 1.0, 1.4, 1.8]) k.add(rod([[-1.95, y, -1.45], [-1.5, y, -1.45]], 0.035, 0.035, 6, 1), GOLD, GILT);
});

export const bigSundae = cluster([[sundae, 0, 0, 3.3]], { turns: true });
export const beach = cluster([[parasol, -0.8, -0.4, 2.6], [lounger, 0.7, 1.1, 1.1, 0.2], [palm, 1.3, -1, 2.7], [flamingo, -1.3, 1.4, 1.3, 0.4]]);
export const heartGate = prop((k) => {
  k.add(heart(), HOT, { at: [0, 1.9, 0], size: 3.4, turn: [-0.45, 0, 0] });
  k.add(loft([[0, 2.6, 1.6, 0.6], [0.3, 2.6, 1.6, 0.6], [0.4, 2.3, 1.3, 0.5], [0.4, 2.3, 1.3, 0.5]], 8), CREAM, GLOSS);
  k.pair(spike(0.3, 0.9, 16), GOLD, { at: [1.6, 0, 0.5], ...GILT });
  k.pair(dome(0.2, 14, 8), PINK, { at: [1.6, 0.85, 0.5], ...GLOSS });
});
