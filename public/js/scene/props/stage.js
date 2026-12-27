// Main Stage: the last night of the tour, and it is sold out.
import {
  THREE, ball, box, brick, cluster, hoop, lettering, post, prop, relief, rod, span, turned,
} from '../kit.js';

const PI = Math.PI;
const CASE = '#221f2b';
const SILVER = '#cfd6e2';
const PINK = '#ff5fb0';
const CYAN = '#4fe6ff';
const GOLD = '#ffd23a';
const VIOLET = '#a98bff';
const CHROME = { rough: 0.2, metal: 0.95 };
const MATT = { rough: 0.6 };
const LAMP = { glow: 0.9, rough: 0.3 };

const cone = (k, x, y, z, r, color = '#4a4558') => {
  k.add(turned([[0, r], [0.03, r], [0.02, r * 0.82], [-0.05, r * 0.34], [-0.03, r * 0.3], [-0.01, r * 0.1]], 20), color, { at: [x, y, z], turn: [PI / 2, 0, 0], rough: 0.5 });
  k.add(new THREE.TorusGeometry(r, 0.018, 6, 22), SILVER, { at: [x, y, z + 0.02], ...CHROME });
};
export const speaker = prop((k) => {
  k.add(box(0.72, 1.0, 0.5, 0.05), CASE, { at: [0, 0.5, -0.04], ...MATT });
  cone(k, 0, 0.32, 0.215, 0.24);
  cone(k, 0, 0.74, 0.215, 0.14, PINK);
  for (const x of [-0.33, 0.33]) for (const y of [0.04, 0.96]) k.add(box(0.1, 0.1, 0.54, 0.03), SILVER, { at: [x, y, -0.04], ...CHROME });
  // A pair of cones on top too, since that is the side you see.
  k.add(hoop(0.18, 0.022, 20, 6), CYAN, { at: [0, 1.0, -0.04], ...LAMP, beat: 0.5, phase: 0.2 });
});

export const wedge = prop((k) => {
  const side = new THREE.Shape([[-0.32, 0], [0.32, 0], [0.32, 0.2], [-0.12, 0.56], [-0.32, 0.56]].map(([x, y]) => new THREE.Vector2(x, y)));
  k.add(new THREE.ExtrudeGeometry(side, { depth: 0.9, bevelEnabled: false }).translate(0, 0, -0.45).rotateY(-PI / 2), CASE, MATT);
  for (const x of [-0.22, 0.22]) k.add(hoop(0.15, 0.02, 18, 6), SILVER, { at: [x, 0.4, 0.11], turn: [0.69, 0, 0], ...CHROME });
  for (const x of [-0.22, 0.22]) k.add(ball(0.07, 12, 8), '#4a4558', { at: [x, 0.38, 0.1] });
});

export const drums = prop((k) => {
  const drum = (x, y, z, r, h, color, turn = [0, 0, 0]) => {
    k.add(turned([[0, r], [h, r]], 22), color, { at: [x, y, z], turn, ...{ rough: 0.25, metal: 0.3 } });
    k.add(post(r * 0.97, h + 0.012, 22), '#fdf8ee', { at: [x, y, z], turn, rough: 0.6 });
    for (const t of [0.02, h - 0.02]) k.add(hoop(r, 0.014, 22, 5), SILVER, { at: [x - Math.sin(turn[2]) * t, y + t * Math.cos(turn[0]), z + Math.sin(turn[0]) * t], turn, ...CHROME });
  };
  drum(0, 0.3, 0.32, 0.29, 0.3, '#e8336e', [PI / 2 + PI, 0, 0]);
  drum(-0.24, 0.5, 0.02, 0.17, 0.16, '#e8336e');
  drum(0.2, 0.52, 0.02, 0.16, 0.15, '#e8336e');
  drum(0.42, 0, -0.18, 0.2, 0.34, '#e8336e');
  for (const [x, z, y] of [[-0.46, -0.12, 0.86], [0.5, -0.3, 0.95]]) {
    k.add(rod([[x, 0, z], [x, y, z]], 0.013, 0.013, 5, 1), SILVER, CHROME);
    k.add(turned([[0, 0.2], [0.02, 0.15], [0.035, 0.03]], 20), '#e8b64a', { at: [x, y, z], turn: [0.16, 0, 0.1], rough: 0.2, metal: 0.95 });
  }
});

export const discoBall = prop((k) => {
  k.add(post(0.26, 0.07, 18), CASE, MATT);
  k.add(rod([[0, 0.05, 0], [0, 0.4, 0]], 0.03, 0.03, 6, 1), SILVER, CHROME);
  const facets = new THREE.SphereGeometry(0.36, 16, 11).toNonIndexed();
  facets.computeVertexNormals();
  k.add(facets, '#e6ecf8', { at: [0, 0.74, 0], rough: 0.12, metal: 0.75, glow: 0.09 });
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4;
    const y = 0.8 - i * 0.12;
    const r = Math.sqrt(1 - y * y) * 0.365;
    k.add(brick(0.05, 0.05, 0.05), [PINK, CYAN, GOLD][i % 3], { at: [Math.cos(a) * r, 0.74 + y * 0.365, Math.sin(a) * r], turn: [0, -a, 0], ...LAMP, beat: 0.85, phase: (i * 0.23) % 1 });
  }
}, { turns: true });

export const micStand = prop((k) => {
  k.add(turned([[0, 0.24], [0.03, 0.24], [0.06, 0.06]], 18), CASE, MATT);
  k.add(rod([[0, 0.04, 0], [0, 0.78, 0]], 0.02, 0.018, 6, 1), SILVER, CHROME);
  k.add(rod([[0, 0.78, 0], [0, 0.94, 0.16]], 0.045, 0.06, 10, 1), CASE, MATT);
  k.add(ball(0.1, 14, 10), SILVER, { at: [0, 1.0, 0.22], rough: 0.4, metal: 0.8 });
  k.add(rod([[0, 0.8, 0], [0.12, 0.5, 0.04], [0.2, 0.2, 0.1], [0.4, 0.02, 0.24]], 0.014, 0.014, 5, 10), PINK, MATT);
}, { turns: true });

export const lightSticks = prop((k) => {
  [[-0.28, -0.2, PINK], [0.1, -0.28, CYAN], [0.32, 0.06, GOLD], [-0.06, 0.1, VIOLET], [-0.34, 0.26, CYAN], [0.2, 0.36, PINK]].forEach(([x, z, c], i) => {
    const lean = Math.sin(i * 2.1) * 0.12;
    k.add(rod([[x, 0, z], [x + lean * 0.5, 0.36, z]], 0.035, 0.035, 6, 1), '#fdf8ee', MATT);
    k.add(rod([[x + lean * 0.5, 0.36, z], [x + lean, 0.78, z]], 0.055, 0.055, 8, 1), c, { ...LAMP, beat: 0.45, phase: (i * 0.17) % 1 });
    k.add(ball(0.056, 8, 6), c, { at: [x + lean, 0.78, z], ...LAMP, beat: 0.45, phase: (i * 0.17) % 1 });
  });
}, { turns: true });

export const starSign = prop((k) => {
  const star = ['    #    ', '   ###   ', '   ###   ', '#########', ' ####### ', '  #####  ', '  #####  ', ' ### ### ', ' #     # '];
  k.add(box(0.5, 0.1, 0.3, 0.03), CASE, { at: [0, 0.05, 0], ...MATT });
  k.add(relief(star, 0.94, 0.09, 0.015), '#3a3448', { at: [0, 0.56, -0.06], turn: [PI / 2 - 0.5, 0, 0], ...MATT });
  k.add(relief(star, 0.9, 0.13), GOLD, { at: [0, 0.56, -0.06], turn: [PI / 2 - 0.5, 0, 0], ...LAMP, beat: 0.25, phase: 0.4 });
});

export const turntable = prop((k) => {
  k.add(box(0.98, 0.18, 0.84, 0.05), CASE, { at: [0, 0.1, 0], ...MATT });
  k.add(post(0.34, 0.03, 30), '#0f0d14', { at: [-0.1, 0.19, 0], rough: 0.2 });
  for (const r of [0.3, 0.23, 0.17]) k.add(hoop(r, 0.005, 30, 4), '#4a4558', { at: [-0.1, 0.222, 0] });
  k.add(post(0.11, 0.036, 20), PINK, { at: [-0.1, 0.19, 0], ...LAMP });
  k.add(rod([[0.38, 0.26, -0.26], [0.36, 0.26, 0.1], [0.16, 0.24, 0.18]], 0.02, 0.016, 6, 8), SILVER, CHROME);
  k.add(post(0.07, 0.1, 12), SILVER, { at: [0.38, 0.18, -0.26], ...CHROME });
}, { turns: true });

export const guitar = prop((k) => {
  const body = new THREE.Shape();
  body.moveTo(0, -0.34);
  body.bezierCurveTo(0.34, -0.36, 0.38, -0.06, 0.2, 0.02);
  body.bezierCurveTo(0.3, 0.16, 0.24, 0.32, 0.1, 0.22);
  body.lineTo(-0.08, 0.22);
  body.bezierCurveTo(-0.28, 0.4, -0.32, 0.14, -0.2, 0.02);
  body.bezierCurveTo(-0.38, -0.06, -0.34, -0.36, 0, -0.34);
  const tilt = [-0.7, 0, 0.35];
  const at = (x, y, z = 0) => {
    const v = new THREE.Vector3(x, y, z).applyEuler(new THREE.Euler(...tilt));
    return [v.x, v.y + 0.42, v.z];
  };
  k.add(new THREE.ExtrudeGeometry(body, { depth: 0.07, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 2 }), '#e8336e', { at: at(0, 0), turn: tilt, rough: 0.15 });
  k.add(box(0.2, 0.24, 0.02, 0.01), '#fdf8ee', { at: at(0.02, -0.1, 0.1), turn: tilt, ...MATT });
  k.add(box(0.075, 0.74, 0.05, 0.015), '#6b4a2b', { at: at(0, 0.5, 0.06), turn: tilt, ...MATT });
  k.add(box(0.13, 0.18, 0.05, 0.02), CASE, { at: at(0, 0.94, 0.05), turn: tilt, ...MATT });
  for (const x of [-0.02, 0, 0.02]) k.add(brick(0.006, 1.0, 0.006), SILVER, { at: at(x, 0.4, 0.095), turn: tilt, ...CHROME });
  k.pair(rod([[0.2, 0, 0.12], [0.12, 0.3, 0]], 0.02, 0.02, 5, 1), CASE, MATT);
});

export const synth = prop((k) => {
  k.add(box(2.9, 0.16, 0.72, 0.05), CASE, { at: [0, 0.46, 0], ...MATT });
  for (const x of span(18, 0.152)) k.add(brick(0.135, 0.05, 0.36), '#fdf8ee', { at: [x, 0.55, 0.13], rough: 0.25 });
  span(17, 0.152).forEach((x, i) => {
    if (![2, 6].includes(i % 7)) k.add(brick(0.08, 0.06, 0.22), '#17141d', { at: [x, 0.59, 0.05], rough: 0.25 });
  });
  span(9, 0.28).forEach((x, i) => k.add(post(0.045, 0.05, 10), [PINK, CYAN, GOLD][i % 3], { at: [x, 0.54, -0.22], ...LAMP, beat: 0.6, phase: (i * 0.19) % 1 }));
  for (const s of [-1, 1]) for (const lean of [-1, 1]) k.add(rod([[s * 1.1 + lean * 0.3, 0, 0.24], [s * 1.1 - lean * 0.3, 0.42, -0.1]], 0.03, 0.03, 5, 1), SILVER, CHROME);
});

const truss = (k, length, y, z = 0) => {
  for (const [dy, dz] of [[-0.12, -0.12], [-0.12, 0.12], [0.12, -0.12], [0.12, 0.12]]) k.add(rod([[-length / 2, y + dy, z + dz], [length / 2, y + dy, z + dz]], 0.028, 0.028, 5, 1), SILVER, CHROME);
  const n = Math.round(length / 0.3);
  for (let i = 0; i < n; i++) {
    const x = -length / 2 + (i * length) / n;
    const up = i % 2 ? 1 : -1;
    k.add(rod([[x, y + up * 0.12, z + 0.12], [x + length / n, y - up * 0.12, z + 0.12]], 0.016, 0.016, 4, 1), SILVER, CHROME);
    k.add(rod([[x, y + 0.12, z + up * 0.12], [x + length / n, y + 0.12, z - up * 0.12]], 0.016, 0.016, 4, 1), SILVER, CHROME);
  }
};
export const lampTruss = prop((k) => {
  truss(k, 3.5, 0.66);
  k.pair(rod([[1.6, 0, 0], [1.6, 0.6, 0]], 0.05, 0.05, 6, 1), SILVER, CHROME);
  [PINK, CYAN, GOLD, VIOLET].forEach((c, i) => {
    const x = (i - 1.5) * 0.8;
    k.add(turned([[0, 0.1], [0.24, 0.14], [0.26, 0.14]], 14), CASE, { at: [x, 0.62, 0.16], turn: [1.9, 0, 0], ...MATT });
    k.add(ball(0.12, 12, 8), c, { at: [x, 0.55, 0.39], size: [1, 1, 0.5], turn: [0.4, 0, 0], ...LAMP, beat: 0.7, phase: i * 0.25 });
  });
});
export const encoreSign = prop((k) => {
  k.add(box(3.3, 0.86, 0.12, 0.05), CASE, { at: [0, 0.58, -0.1], turn: [-0.55, 0, 0], ...MATT });
  k.add(lettering('ENCORE', 2.7, 0.06, 0.006), '#ffffff', { at: [0, 0.61, -0.02], turn: [PI / 2 - 0.55, 0, 0], ...LAMP });
  for (const s of [-1, 1]) span(12, 0.28).forEach((x, i) => k.add(ball(0.04, 6, 4), i % 2 ? PINK : GOLD, { at: [x, 0.61 + s * 0.33, -0.03 - s * 0.2], ...LAMP, beat: 0.85, phase: i % 2 ? 0.2 : 0.45 }));
  k.pair(rod([[1.3, 0, -0.1], [1.3, 0.4, -0.12]], 0.04, 0.04, 5, 1), SILVER, CHROME);
});

/* ---- beside the maze ---- */

export const wallOfSound = prop((k) => {
  for (const x of [-0.95, 0.95]) {
    for (const y of [0.9, 2.6]) {
      k.add(box(1.7, 1.66, 1.2, 0.08), CASE, { at: [x, y, -0.2], turn: [-0.12, 0, 0], ...MATT });
      k.add(new THREE.TorusGeometry(0.58, 0.045, 8, 32), y > 1 ? PINK : CYAN, { at: [x, y, 0.42], turn: [-0.12, 0, 0], ...LAMP, beat: 0.5, phase: x > 0 ? 0.2 : 0.35 });
      k.add(turned([[0.02, 0.55], [-0.02, 0.46], [-0.18, 0.2], [-0.12, 0.16], [-0.08, 0.04]], 26), '#3a3448', { at: [x, y, 0.42], turn: [PI / 2 - 0.12, 0, 0], rough: 0.5 });
    }
  }
  k.add(box(3.7, 0.12, 1.4, 0.04), SILVER, { at: [0, 0.06, -0.1], ...CHROME });
});
/** The front rows, waving. */
export const crowd = prop((k) => {
  const colours = [PINK, CYAN, GOLD, VIOLET, '#7dff9a'];
  for (let row = 0; row < 5; row++) {
    for (let i = 0; i < 6; i++) {
      const x = (i - 2.5) * 0.72 + (row % 2) * 0.3;
      const z = (row - 2) * 0.86;
      const n = row * 6 + i;
      const lean = Math.sin(n * 2.3) * 0.2;
      k.add(ball(1, 8, 6), '#2f2a3d', { at: [x, 0.5, z], size: [0.2, 0.24, 0.2], ...MATT });
      k.add(ball(1, 8, 5), '#2f2a3d', { at: [x, 0.18, z], size: [0.32, 0.24, 0.24], ...MATT });
      k.add(rod([[x + 0.24, 0.35, z], [x + 0.3 + lean * 0.5, 0.85, z]], 0.07, 0.05, 5, 1), '#2f2a3d', MATT);
      k.add(rod([[x + 0.3 + lean * 0.5, 0.85, z], [x + 0.3 + lean, 1.4, z]], 0.06, 0.06, 6, 1), colours[n % 5], { ...LAMP, beat: 0.4, phase: (n * 0.13) % 1 });
    }
  }
});
export const bigScreen = prop((k) => {
  k.add(box(4, 2.6, 0.3, 0.08), CASE, { at: [0, 2.1, -0.6], turn: [-0.5, 0, 0], ...MATT });
  k.add(brick(3.7, 2.3, 0.04), '#1b1140', { at: [0, 2.17, -0.45], turn: [-0.5, 0, 0], glow: 0.2 });
  const art = ['  ###   ###  ', ' ##### ##### ', '#############', '#############', ' ########### ', '  #########  ', '   #######   ', '    #####    ', '     ###     ', '      #      '];
  k.add(relief(art, 2.1, 0.05), PINK, { at: [0, 2.2, -0.42], turn: [PI / 2 - 0.5, 0, 0], ...LAMP, beat: 0.3, phase: 0.33 });
  for (const s of [-1, 1]) k.add(rod([[s * 1.6, 0, -0.4], [s * 1.6, 1.6, -0.6]], 0.09, 0.09, 6, 1), SILVER, CHROME);
});
export const lampTower = prop((k) => {
  for (const [x, z] of [[-0.4, -0.4], [0.4, -0.4], [-0.4, 0.4], [0.4, 0.4]]) k.add(rod([[x, 0, z], [x, 4, z]], 0.05, 0.05, 6, 1), SILVER, CHROME);
  for (let i = 0; i < 8; i++) {
    const [y, s] = [i * 0.5, i % 2 ? 1 : -1];
    k.add(rod([[s * 0.4, y, 0.4], [-s * 0.4, y + 0.5, 0.4]], 0.03, 0.03, 4, 1), SILVER, CHROME);
    k.add(rod([[0.4, y, s * 0.4], [0.4, y + 0.5, -s * 0.4]], 0.03, 0.03, 4, 1), SILVER, CHROME);
    k.add(rod([[-0.4, y, s * 0.4], [-0.4, y + 0.5, -s * 0.4]], 0.03, 0.03, 4, 1), SILVER, CHROME);
  }
  k.add(box(2.6, 1.2, 0.3, 0.06), CASE, { at: [0, 4.1, 0.1], turn: [0.35, 0, 0], ...MATT });
  for (const x of [-0.85, 0, 0.85]) for (const y of [-0.28, 0.28]) k.add(ball(0.24, 14, 10), y > 0 ? '#fff3cf' : [PINK, CYAN, GOLD][Math.round(x + 1)], { at: [x, 4.1 + y, 0.26 + y * 0.36], size: [1, 1, 0.5], turn: [0.35, 0, 0], ...LAMP, beat: 0.5, phase: Math.abs(x + y) * 0.4 });
  k.add(box(1.5, 0.2, 1.5, 0.05), CASE, { at: [0, 0.1, 0], ...MATT });
});
export const bigDisco = cluster([[discoBall, 0, 0, 3.4]], { turns: true });
export const grand = prop((k) => {
  const lid = new THREE.Shape();
  lid.moveTo(-1.5, 0.9);
  lid.lineTo(1.5, 0.9);
  lid.lineTo(1.5, 0.1);
  lid.bezierCurveTo(1.4, -0.8, 0.5, -0.4, 0.2, -1.2);
  lid.bezierCurveTo(-0.1, -1.9, -1.5, -1.8, -1.5, -0.9);
  lid.lineTo(-1.5, 0.9);
  const slab = (depth) => new THREE.ExtrudeGeometry(lid, { depth, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 2, curveSegments: 14 }).rotateX(PI / 2);
  k.add(slab(0.4), '#17141d', { at: [0, 1.4, 0], rough: 0.08 });
  k.add(slab(0.05), '#17141d', { at: [-0.5, 2.1, -0.1], turn: [0, 0, 0.5], rough: 0.08 });
  k.add(slab(0.03), '#c98a2b', { at: [0, 1.46, 0], size: [0.9, 1, 0.9], rough: 0.3, metal: 0.6 });
  for (const x of span(20, 0.14)) k.add(brick(0.125, 0.06, 0.4), '#fdf8ee', { at: [x, 1.46, 1.1], rough: 0.2 });
  for (const [x, z] of [[-1.3, 0.8], [1.3, 0.8], [-0.7, -1.3]]) k.add(post(0.1, 1.0, 10), '#17141d', { at: [x, 0, z], rough: 0.1 });
  k.add(box(1.1, 0.12, 0.44, 0.04), PINK, { at: [0, 0.6, 1.9], rough: 0.5 });
  for (const x of [-0.45, 0.45]) k.add(post(0.05, 0.56, 8), '#17141d', { at: [x, 0, 1.9] });
});
