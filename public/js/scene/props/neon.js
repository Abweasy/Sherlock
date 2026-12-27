// Neon Drive: a city at night, somewhere around 1985. Walls and towers get lit
// windows from the level's own shading; see ../levels.js.
import {
  THREE, ball, box, brick, cluster, hoop, lettering, loft, post, prop, relief, rod, spike, turned,
} from '../kit.js';

const PI = Math.PI;
const NIGHT = '#171030';
const PINK = '#ff3df0';
const CYAN = '#2ff3ff';
const AMBER = '#ffb03a';
const TUBE = { glow: 0.85, rough: 0.3 };
const CHROME = { rough: 0.15, metal: 1 };

/** A box of windows with a lit edge round the roof. */
const block = (w, h, d, trim) => (k, x = 0, z = 0) => {
  k.add(brick(w, h, d), NIGHT, { at: [x, h / 2, z], rough: 0.35 });
  for (const s of [-1, 1]) {
    k.add(brick(w + 0.03, 0.03, 0.03), trim, { at: [x, h, z + (s * d) / 2], ...TUBE });
    k.add(brick(0.03, 0.03, d + 0.03), trim, { at: [x + (s * w) / 2, h, z], ...TUBE });
  }
};

export const towers = prop((k) => {
  block(0.42, 1.25, 0.42, PINK)(k, -0.26, -0.24);
  block(0.46, 0.8, 0.46, CYAN)(k, 0.27, -0.16);
  block(0.5, 0.45, 0.4, AMBER)(k, -0.12, 0.32);
  k.add(rod([[-0.26, 1.25, -0.24], [-0.26, 1.65, -0.24]], 0.015, 0.01, 4, 1), '#8f86b8');
  k.add(ball(0.035, 8, 6), '#ff4b4b', { at: [-0.26, 1.67, -0.24], glow: 0.9, beat: 0.9, phase: 0.1 });
}, { turns: true });

export const highRise = prop((k) => {
  block(0.7, 0.6, 0.7, CYAN)(k);
  k.add(brick(0.5, 0.6, 0.5), NIGHT, { at: [0, 0.9, 0], rough: 0.35 });
  k.add(brick(0.32, 0.5, 0.32), NIGHT, { at: [0, 1.4, 0], rough: 0.35 });
  for (const y of [1.2, 1.65]) k.add(hoop(y === 1.2 ? 0.34 : 0.23, 0.018, 4, 5), PINK, { at: [0, y, 0], turn: [0, PI / 4, 0], ...TUBE });
  k.add(spike(0.05, 0.5, 6), '#8f86b8', { at: [0, 1.65, 0], ...CHROME });
}, { turns: true });

const palmTree = (k, height, spread, at = [0, 0]) => {
  const [x, z] = at;
  k.add(rod([[x, 0, z], [x + 0.05, height * 0.5, z], [x - 0.03, height, z]], 0.075, 0.05, 7, 8), '#6d3fa8', { rough: 0.5, glow: 0.08 });
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * PI * 2 + 0.3;
    const p = (r, y) => [x - 0.03 + Math.cos(a) * r, y, z + Math.sin(a) * r];
    k.add(rod([p(0, height), p(spread * 0.5, height + 0.14), p(spread, height - 0.16)], 0.07, 0.012, 4, 6), i % 2 ? PINK : '#ff7ae8', { glow: 0.5, rough: 0.4 });
  }
};
export const palm = prop((k) => {
  k.add(post(0.3, 0.12, 10), NIGHT);
  k.add(hoop(0.3, 0.022, 20, 5), CYAN, { at: [0, 0.12, 0], ...TUBE });
  palmTree(k, 0.95, 0.55);
}, { turns: true });

export const arcade = prop((k) => {
  k.add(brick(0.62, 0.5, 0.6), '#4a1fa8', { at: [0, 0.25, 0], rough: 0.4 });
  k.add(brick(0.62, 0.55, 0.32), '#4a1fa8', { at: [0, 0.76, -0.14], rough: 0.4 });
  k.add(box(0.62, 0.16, 0.4, 0.03), PINK, { at: [0, 1.08, -0.1], ...TUBE });
  k.add(brick(0.5, 0.42, 0.03), '#0b1030', { at: [0, 0.76, 0.04], turn: [-0.25, 0, 0], rough: 0.1 });
  const invader = ['  #   #  ', ' ####### ', '## ### ##', '#########', '# ##### #', '  ## ##  '];
  k.add(relief(invader, 0.32, 0.02), '#7dff9a', { at: [0, 0.77, 0.06], turn: [PI / 2 - 0.25, 0, 0], ...TUBE });
  k.add(brick(0.56, 0.06, 0.26), '#221246', { at: [0, 0.52, 0.2], turn: [0.2, 0, 0] });
  k.add(rod([[-0.15, 0.53, 0.2], [-0.16, 0.66, 0.2]], 0.018, 0.018, 5, 1), '#cfd3ea', CHROME);
  k.add(ball(0.045, 8, 6), '#ff4b4b', { at: [-0.16, 0.68, 0.2] });
  for (const [x, c] of [[0.06, AMBER], [0.17, CYAN]]) k.add(post(0.035, 0.03, 8), c, { at: [x, 0.55, 0.2], glow: 0.7, beat: 0.7, phase: x });
});

const letter = (text, color, frame) => prop((k) => {
  k.pair(rod([[0.22, 0, -0.05], [0.22, 0.32, -0.05]], 0.02, 0.02, 5, 1), '#8f86b8', CHROME);
  k.add(box(0.66, 0.78, 0.08, 0.04), NIGHT, { at: [0, 0.66, -0.06], turn: [-0.35, 0, 0], rough: 0.3 });
  k.add(lettering(text, 0.42, 0.04), color, { at: [0, 0.66, 0.0], turn: [PI / 2 - 0.35, 0, 0], ...TUBE });
  for (const s of [-1, 1]) {
    k.add(brick(0.62, 0.025, 0.03), frame, { at: [0, 0.66 + s * 0.33, -0.02 - s * 0.12], ...TUBE, beat: 0.5, phase: 0.3 });
    k.add(brick(0.025, 0.7, 0.03), frame, { at: [s * 0.31, 0.66, -0.015], turn: [-0.35, 0, 0], ...TUBE, beat: 0.5, phase: 0.3 });
  }
});
export const signA = letter('8', CYAN, PINK);
export const signB = letter('?', AMBER, CYAN);

export const hologram = prop((k) => {
  k.add(turned([[0, 0.34], [0.12, 0.34], [0.16, 0.28], [0.16, 0.28]], 6), NIGHT, { rough: 0.3 });
  k.add(hoop(0.3, 0.02, 6, 5), CYAN, { at: [0, 0.16, 0], ...TUBE });
  const tip = [0, 1.05, 0];
  for (let i = 0; i < 4; i++) {
    const p = (j) => [Math.cos((j * PI) / 2) * 0.34, 0.45, Math.sin((j * PI) / 2) * 0.34];
    k.add(rod([p(i), p(i + 1)], 0.018, 0.018, 4, 1), CYAN, TUBE);
    k.add(rod([p(i), tip], 0.018, 0.018, 4, 1), PINK, TUBE);
  }
}, { turns: true });

export const dish = prop((k) => {
  k.add(post(0.16, 0.2, 10), '#2a1f52');
  k.add(turned([[0, 0.05], [0.05, 0.25], [0.18, 0.42], [0.2, 0.44], [0.18, 0.4], [0.06, 0.2], [0.03, 0.02]], 18), '#8f86b8', { at: [0, 0.32, 0], turn: [0.6, 0, 0.3], ...CHROME });
  k.add(ball(0.05, 8, 6), PINK, { at: [-0.08, 0.62, 0.18], ...TUBE, beat: 0.8, phase: 0.4 });
}, { turns: true });

/** A wedge of a sports car, lying along x with its tail lights at -x. */
const wedge = (k) => {
  const line = [[-1.25, 0.34], [-1.2, 0.52], [-0.75, 0.56], [-0.3, 0.8], [0.25, 0.78], [0.75, 0.5], [1.35, 0.34], [1.4, 0.24], [1.3, 0.16], [-1.2, 0.16]];
  const shape = new THREE.Shape(line.map(([x, y]) => new THREE.Vector2(x, y)));
  const hull = new THREE.ExtrudeGeometry(shape, { depth: 0.84, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.08, bevelSegments: 2 }).translate(0, 0, -0.42);
  k.add(hull, '#d5def0', { rough: 0.2, metal: 0.85 });
  k.add(brick(0.5, 0.02, 0.8), '#0b0820', { at: [0.5, 0.665, 0], turn: [0, 0, -0.51], rough: 0.05 });
  k.add(brick(0.42, 0.02, 0.8), '#0b0820', { at: [-0.54, 0.69, 0], turn: [0, 0, 0.49], rough: 0.05 });
  for (const s of [-1, 1]) {
    k.add(brick(0.5, 0.14, 0.02), '#0b0820', { at: [0, 0.68, s * 0.505], rough: 0.05 });
    for (const x of [-0.82, 0.86]) {
      k.add(post(0.2, 0.12, 18), '#15101f', { at: [x, 0.19, s * 0.46], turn: [PI / 2, 0, 0], rough: 0.6 });
      k.add(hoop(0.11, 0.02, 14, 5), CYAN, { at: [x, 0.19, s * 0.525], turn: [PI / 2, 0, 0], ...TUBE });
    }
    k.add(brick(1.1, 0.025, 0.02), PINK, { at: [0, 0.12, s * 0.5], ...TUBE });
    k.add(brick(0.04, 0.06, 0.24), '#fff6c8', { at: [1.4, 0.28, s * 0.28], glow: 0.9 });
  }
  k.add(brick(0.04, 0.08, 0.84), '#ff2038', { at: [-1.27, 0.43, 0], glow: 0.95 });
};
export const car = prop(wedge);

const word = (text, color, frame) => prop((k) => {
  k.pair(rod([[1.2, 0, -0.1], [1.2, 0.3, -0.1]], 0.03, 0.03, 5, 1), '#8f86b8', CHROME);
  k.add(box(3.3, 0.86, 0.1, 0.05), NIGHT, { at: [0, 0.68, -0.1], turn: [-0.5, 0, 0], rough: 0.3 });
  k.add(lettering(text, 2.7, 0.05, 0.004), color, { at: [0, 0.7, -0.02], turn: [PI / 2 - 0.5, 0, 0], ...TUBE });
  for (const s of [-1, 1]) k.add(brick(3.2, 0.03, 0.04), frame, { at: [0, 0.7 + s * 0.35, -0.03 - s * 0.19], ...TUBE });
});
export const arcadeSign = word('ARCADE', PINK, CYAN);
export const turboSign = word('TURBO', CYAN, AMBER);

export const longBlock = prop((k) => {
  [[-1.4, 0.5, 0.9, PINK], [-0.72, 0.62, 0.5, CYAN], [0, 0.55, 1.15, AMBER], [0.72, 0.6, 0.65, PINK], [1.42, 0.5, 0.95, CYAN]]
    .forEach(([x, w, h, trim]) => block(w, h, 0.62, trim)(k, x, 0));
}, { turns: true });

/* ---- beside the maze ---- */

/** The sun going down in stripes, leaning back so that you see it from above. */
export const sunset = prop((k) => {
  const tones = ['#fff05a', '#ffd84a', '#ffb83f', '#ff9340', '#ff6b52', '#ff4a74', '#ff3a9a', '#f53fc0'];
  tones.forEach((tone, i) => {
    const top = 1 - i / tones.length;
    const middle = (top - 0.5 / tones.length) * 2 - 1;
    const height = (2.1 * 2) / tones.length;
    const thin = height * (1 - i * 0.085);
    k.add(brick(2.1 * 2 * Math.sqrt(1 - middle * middle), thin, 0.14), tone, { at: [0, 1.9 + middle * 1.55, -middle * 1.4], turn: [-0.75, 0, 0], glow: 0.72, rough: 0.6 });
  });
});
export const skyline = prop((k) => {
  [[-1.5, -0.8, 0.9, 2.6, PINK], [-0.4, -1, 1, 3.6, CYAN], [0.9, -0.9, 1.1, 2.2, AMBER], [1.75, 0.2, 0.7, 1.5, PINK], [-1.2, 0.5, 1.1, 1.3, CYAN], [0.2, 0.6, 1.1, 1.0, PINK]]
    .forEach(([x, z, w, h, trim]) => block(w, h, w, trim)(k, x, z));
  k.add(rod([[-0.4, 3.6, -1], [-0.4, 4.6, -1]], 0.04, 0.02, 5, 1), '#8f86b8');
  k.add(ball(0.09, 10, 8), '#ff4b4b', { at: [-0.4, 4.65, -1], glow: 0.95, beat: 0.9, phase: 0.16 });
});
export const palms = prop((k) => {
  k.add(loft([[0, 4, 1.4, 0.4], [0.24, 4, 1.4, 0.4], [0.3, 3.8, 1.2, 0.36], [0.3, 3.8, 1.2, 0.36]]), NIGHT, { rough: 0.4 });
  for (const s of [-1, 1]) k.add(brick(3.4, 0.05, 0.05), CYAN, { at: [0, 0.28, s * 0.62], ...TUBE });
  palmTree(k, 2.7, 1.35, [-1.1, 0]);
  palmTree(k, 3.4, 1.5, [0.95, 0.1]);
});
export const pyramid = prop((k) => {
  k.add(new THREE.ConeGeometry(1.9, 2, 4).translate(0, 1, 0), '#120a2c', { turn: [0, PI / 4, 0], rough: 0.2 });
  for (let i = 0; i < 4; i++) {
    const p = (j, r, y) => [Math.sin((j * PI) / 2 + PI / 4) * r, y, Math.cos((j * PI) / 2 + PI / 4) * r];
    k.add(rod([p(i, 1.9, 0.03), p(i, 0, 2.03)], 0.035, 0.035, 4, 1), PINK, TUBE);
    for (const t of [0, 0.25, 0.5, 0.75]) k.add(rod([p(i, 1.9 * (1 - t), 0.03 + 2 * t), p(i + 1, 1.9 * (1 - t), 0.03 + 2 * t)], 0.026, 0.026, 4, 1), CYAN, TUBE);
  }
});
export const parkedCar = cluster([[car, 0, 0, 1.45, -0.5]]);
