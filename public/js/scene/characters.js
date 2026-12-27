// The eight players. Each is a jaw, a head hinged onto it, a pair of eyes, and
// something at the back that swings along: from above, that is what you see
// most. All of them face +z, and the hinge is at the bottom of the head.
import { colorsOf } from '../palette.js';
import {
  QWERTY, CAPTAIN, NINJA, ASTRONAUT, ROBOT, KAIJU, CAPYBARA, POPSTAR,
} from '../../../shared/characters.js';
import {
  Kit, THREE, ball, box, cloth, glyph, hoop, loft, post, relief, rod, spike, turned,
} from './kit.js';

const PI = Math.PI;
const INK = '#1d1820';
const MOUTH = '#5d1020';
const WHITE = '#fffaf0';
const GOLD = '#f4b93e';
const SHINY = { rough: 0.18 };
const STEEL = { rough: 0.3, metal: 0.85 };
const brick = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const mix = (a, b, t) => new THREE.Color(a).lerp(new THREE.Color(b), t);

export const HINGE = { y: 0.27, z: -0.38 };

const CHIN = [[0, 0.84, 0.84, 0.2], [0.05, 0.97, 0.97, 0.24], [0.2, 0.96, 0.96, 0.23], [0.25, 0.92, 0.92, 0.22], [0.262, 0.84, 0.84, 0.2]];
const SKULL = [[0, 0.86, 0.86, 0.2], [0.02, 0.95, 0.95, 0.23], [0.06, 0.96, 0.96, 0.23], [0.3, 0.85, 0.85, 0.21], [0.36, 0.79, 0.79, 0.2], [0.4, 0.62, 0.62, 0.17], [0.41, 0.3, 0.3, 0.1]];
const DOME = [[0, 0.86, 0.86, 0.3], [0.03, 0.96, 0.96, 0.36], [0.14, 0.98, 0.98, 0.4], [0.28, 0.9, 0.9, 0.4], [0.38, 0.72, 0.72, 0.34], [0.44, 0.44, 0.44, 0.21], [0.455, 0.2, 0.2, 0.1]];

/** The inside of the mouth: what shows below, and what shows above. */
function mouth(k, tongue = '#ff6c80') {
  k.add(loft([[0.24, 0.8, 0.8, 0.17], [0.27, 0.8, 0.8, 0.17], [0.27, 0.8, 0.8, 0.17]]), MOUTH, { rough: 0.7 });
  k.add(ball(1), tongue, { at: [0, 0.27, 0.1], size: [0.2, 0.055, 0.28], rough: 0.3 });
}
const palate = (k) => k.add(loft([[-0.01, 0.8, 0.8, 0.17], [-0.01, 0.8, 0.8, 0.17], [0.03, 0.8, 0.8, 0.17]]), MOUTH, { rough: 0.7 });
const buckTeeth = (k) => k.pair(box(0.15, 0.15, 0.07, 0.03), WHITE, { at: [0.085, -0.05, 0.4], ...SHINY });

/* `c` holds the player's own colours; `bare` is true without a hat. */
const MODELS = {
  [QWERTY]: {
    jaw(k, c) {
      k.add(loft(CHIN), mix(c.side, c.top, 0.35), { rough: 0.35 });
      mouth(k);
      k.pair(spike(0.055, 0.13, 6), WHITE, { at: [0.27, 0.26, 0.34], ...SHINY });
    },
    head(k, c, { letter, bare }) {
      k.add(loft([
        ...SKULL.slice(0, 5), [0.392, 0.68, 0.68, 0.18], [0.385, 0.5, 0.5, 0.14], [0.375, 0.26, 0.26, 0.1],
      ], 5), c.top, { rough: 0.3 });
      palate(k);
      buckTeeth(k);
      // The initial goes on the back, where you see it while climbing, and on top.
      const mark = relief(glyph(letter), 0.3, 0.03);
      const ink = mix(c.top, INK, 0.82);
      k.add(mark, ink, { at: [0, 0.19, -0.445], turn: [PI / 2 - 0.22, 0, PI], rough: 0.6 });
      if (bare) k.add(mark, ink, { at: [0, 0.372, -0.14], turn: [0, PI, 0], rough: 0.6 });
    },
    // A power lead, with the plug dragging behind.
    tail(k) {
      k.add(rod([[0, 0, 0.04], [0.02, -0.12, -0.12], [-0.05, -0.24, -0.24], [0.03, -0.25, -0.42]], 0.035, 0.035, 7, 14), '#39333f', { rough: 0.45 });
      k.add(box(0.15, 0.1, 0.16, 0.03), '#39333f', { at: [0.04, -0.24, -0.47], turn: [0, 0.2, 0] });
      k.pair(brick(0.025, 0.035, 0.1), GOLD, { at: [0.045, -0.24, -0.58], ...STEEL });
    },
    pivot: [0, 0.3, -0.46],
    swing: { lift: 0.25, sway: 0.5 },
    hat: [0.385, -0.08],
  },

  [CAPTAIN]: {
    jaw(k, c) {
      k.add(loft(CHIN), '#c98a5e', { rough: 0.5 });
      k.add(loft([[0, 0.86, 0.86, 0.2], [0.02, 0.99, 0.99, 0.24], [0.1, 1.0, 1.0, 0.24], [0.12, 0.95, 0.95, 0.23]]), c.top, { rough: 0.35 });
      k.add(loft([[0.085, 1.0, 1.0, 0.24], [0.095, 1.015, 1.015, 0.245], [0.125, 1.015, 1.015, 0.245], [0.135, 0.98, 0.98, 0.24]]), GOLD, { ...STEEL });
      k.add(box(0.22, 0.1, 0.05, 0.02), GOLD, { at: [0, 0.1, 0.51], ...STEEL });
      k.add(brick(0.025, 0.07, 0.02), '#9c6640', { at: [0, 0.19, 0.478] });
      mouth(k);
    },
    head(k, c, { bare }) {
      k.add(loft(SKULL, 5), c.top, { rough: 0.35 });
      palate(k);
      k.add(box(0.62, 0.07, 0.05, 0.02), WHITE, { at: [0, -0.02, 0.41], ...SHINY });
      k.add(box(0.8, 0.2, 0.1, 0.05, 2), mix(c.side, INK, 0.45), { at: [0, 0.19, 0.415], turn: [-0.16, 0, 0], rough: 0.4 });
      k.pair(box(0.05, 0.2, 0.3, 0.02), mix(c.side, INK, 0.45), { at: [0.446, 0.19, 0.24], turn: [0, 0, 0.12], rough: 0.4 });
      // His sign is the Caps Lock arrow, and he has a wing over each ear.
      const arrow = ['   #   ', '  ###  ', ' ##### ', '#######', '  ###  ', '       ', '  ###  '];
      if (bare) k.add(relief(arrow, 0.42, 0.04), WHITE, { at: [0, 0.402, -0.1], rough: 0.35, glow: 0.12 });
      k.pair(ball(1, 10, 8), WHITE, { at: [0.47, 0.3, -0.12], size: [0.035, 0.17, 0.09], turn: [-0.5, 0, -0.3], rough: 0.3 });
      k.pair(ball(1, 10, 8), WHITE, { at: [0.48, 0.24, -0.22], size: [0.03, 0.11, 0.07], turn: [-0.8, 0, -0.3], rough: 0.3 });
    },
    tail(k, c) {
      k.add(cloth(0.68, 1.06, 0.82, { folds: 3, deep: 0.055 }), mix(c.side, c.top, 0.15), { rough: 0.6 });
      k.add(cloth(1.0, 1.08, 0.09, { folds: 3, deep: 0.055 }), GOLD, { at: [0, -0.75, 0.004], rough: 0.4, metal: 0.4 });
      k.pair(ball(0.06, 10, 8), GOLD, { at: [0.33, 0.01, 0.02], ...STEEL });
    },
    pivot: [0, 0.6, -0.45],
    swing: { rest: 0.42, lift: 0.75, sway: 0.4, flutter: 0.09 },
    hat: [0.4, -0.08],
  },

  [NINJA]: {
    jaw(k, c) {
      const dark = mix(c.side, INK, 0.5);
      k.add(loft(CHIN), dark, { rough: 0.7 });
      k.add(loft([[0.1, 0.985, 0.985, 0.24], [0.17, 0.99, 0.99, 0.24], [0.18, 0.95, 0.95, 0.23]]), c.top, { rough: 0.6 });
      mouth(k);
      // Two short swords, crossed on the back.
      for (const s of [-1, 1]) {
        k.add(rod([[s * 0.34, 0.06, -0.52], [0, 0.42, -0.57]], 0.045, 0.045, 6, 2), '#2a2630', { rough: 0.35 });
        k.add(post(0.09, 0.03, 8), GOLD, { at: [s * -0.015, 0.435, -0.575], turn: [0, 0, s * 0.75], ...STEEL });
        k.add(rod([[s * -0.02, 0.44, -0.575], [s * -0.27, 0.71, -0.6]], 0.04, 0.045, 6, 2), WHITE, { rough: 0.6 });
        for (const t of [0.25, 0.5, 0.75]) k.add(ball(0.05, 6, 5), INK, { at: [s * (-0.02 - 0.25 * t), 0.44 + 0.27 * t, -0.577 - 0.02 * t], size: [1, 0.4, 1], turn: [0, 0, s * 0.75] });
      }
    },
    head(k, c) {
      const dark = mix(c.side, INK, 0.5);
      k.add(loft(DOME, 6), dark, { rough: 0.7 });
      palate(k);
      k.add(box(0.8, 0.2, 0.1, 0.05, 2), '#d9a273', { at: [0, 0.125, 0.44], rough: 0.5 });
      // The headband, with a plate of steel.
      k.add(loft([[0.22, 0.94, 0.94, 0.4], [0.23, 0.97, 0.97, 0.42], [0.32, 0.89, 0.89, 0.4], [0.33, 0.84, 0.84, 0.38]], 6), c.top, { rough: 0.5 });
      k.add(box(0.44, 0.14, 0.05, 0.03, 2), '#dfe5ee', { at: [0, 0.285, 0.455], turn: [-0.34, 0, 0], rough: 0.2, metal: 0.9 });
      const star = ['#   #', ' ### ', ' # # ', ' ### ', '#   #'];
      k.add(relief(star, 0.12, 0.02), INK, { at: [0, 0.295, 0.478], turn: [PI / 2 - 0.34, 0, 0] });
      k.add(ball(1, 10, 8), c.top, { at: [0, 0.275, -0.47], size: [0.1, 0.07, 0.07], rough: 0.5 });
    },
    tail(k, c) {
      k.add(cloth(0.11, 0.17, 0.62, { folds: 0.5, deep: 0.05 }), c.top, { at: [0.05, 0, 0], turn: [0, 0, 0.32], rough: 0.55 });
      k.add(cloth(0.11, 0.17, 0.5, { folds: 0.5, deep: -0.05 }), c.top, { at: [-0.05, 0, 0.01], turn: [0.15, 0, -0.3], rough: 0.55 });
    },
    pivot: [0, 0.52, -0.5],
    swing: { rest: 0.7, lift: 0.75, sway: 0.7, flutter: 0.2 },
    hat: [0.43, -0.06],
  },

  [ASTRONAUT]: {
    jaw(k, c) {
      k.add(loft(CHIN), c.top, { rough: 0.45 });
      k.add(loft([[0.19, 0.99, 0.99, 0.26], [0.2, 1.02, 1.02, 0.27], [0.25, 1.02, 1.02, 0.27], [0.26, 0.96, 0.96, 0.25]]), '#f0eee8', { rough: 0.3, metal: 0.4 });
      k.add(box(0.36, 0.13, 0.05, 0.02), '#f0eee8', { at: [0, 0.11, 0.485], rough: 0.4 });
      for (const [x, lamp] of [[-0.1, '#ff4b4b'], [0, '#ffd21f'], [0.1, '#45d97e']]) {
        k.add(box(0.06, 0.06, 0.03, 0.012), lamp, { at: [x, 0.11, 0.515], glow: 0.5, beat: 0.6, phase: 0.3 + x });
      }
      mouth(k);
      // Air tanks.
      k.add(box(0.64, 0.5, 0.22, 0.08, 2), '#f0eee8', { at: [0, 0.35, -0.56], rough: 0.4 });
      k.add(box(0.66, 0.12, 0.235, 0.05, 2), c.side, { at: [0, 0.44, -0.56], rough: 0.4 });
      k.pair(turned([[-0.2, 0.05], [-0.18, 0.1], [0.14, 0.1], [0.19, 0.05]], 12), '#c9d0da', { at: [0.18, 0.31, -0.68], ...STEEL });
      k.pair(rod([[0.3, 0.5, -0.5], [0.46, 0.46, -0.36], [0.5, 0.28, -0.1]], 0.03, 0.03, 6, 8), '#3b3743', { rough: 0.5 });
    },
    head(k, c, { bare }) {
      k.add(loft([
        [0, 0.88, 0.88, 0.34], [0.03, 0.97, 0.97, 0.4], [0.18, 1.0, 1.0, 0.46], [0.32, 0.9, 0.9, 0.43], [0.43, 0.68, 0.68, 0.33],
        [0.49, 0.4, 0.4, 0.2], [0.505, 0.16, 0.16, 0.08],
      ], 7), c.top, { rough: 0.22 });
      palate(k);
      k.add(ball(1, 24, 16), '#f0eee8', { at: [0, 0.2, 0.3], size: [0.41, 0.235, 0.215], rough: 0.35 });
      k.add(ball(1, 24, 16), '#ffb52e', { at: [0, 0.2, 0.335], size: [0.355, 0.185, 0.215], rough: 0.06, metal: 0.95 });
      k.add(ball(1, 10, 8), WHITE, { at: [-0.2, 0.3, 0.45], size: [0.07, 0.028, 0.03], turn: [0, 0, 0.5], glow: 0.35 });
      k.pair(post(0.13, 0.07, 16), '#f0eee8', { at: [0.455, 0.2, -0.02], turn: [0, 0, -PI / 2], rough: 0.35 });
      k.pair(post(0.07, 0.03, 12), c.side, { at: [0.525, 0.2, -0.02], turn: [0, 0, -PI / 2], rough: 0.35 });
      if (bare) k.add(rod([[0, 0.38, 0.3], [0, 0.49, 0.08], [0, 0.485, -0.12], [0, 0.36, -0.36]], 0.035, 0.035, 6, 12), '#f0eee8', { size: [2.6, 1, 1], rough: 0.35 });
    },
    // An aerial on the pack.
    tail(k) {
      k.add(rod([[0, 0, 0], [0.01, 0.18, -0.02], [0, 0.36, -0.05]], 0.018, 0.012, 5, 5), '#dfe5ee', STEEL);
      k.add(ball(0.05, 10, 8), '#ff4b4b', { at: [0, 0.38, -0.055], glow: 0.7, beat: 0.8, phase: 0.12 });
    },
    pivot: [0.22, 0.6, -0.56],
    swing: { rest: 0.1, lift: 0.4, sway: 0.7, flutter: 0.06 },
    hat: [0.49, -0.03],
  },

  [ROBOT]: {
    jaw(k, c) {
      const plate = { rough: 0.32, metal: 0.8 };
      k.add(loft([[0, 0.8, 0.8, 0.07], [0.04, 0.95, 0.95, 0.09], [0.21, 0.95, 0.95, 0.09], [0.25, 0.9, 0.9, 0.08], [0.262, 0.84, 0.84, 0.07]], 3), '#a9b3c2', plate);
      k.add(loft([[0.06, 0.96, 0.96, 0.09], [0.07, 0.975, 0.975, 0.1], [0.13, 0.975, 0.975, 0.1], [0.14, 0.96, 0.96, 0.09]], 3), c.side, { rough: 0.35 });
      k.add(loft([[0.24, 0.8, 0.8, 0.06], [0.27, 0.8, 0.8, 0.06], [0.27, 0.8, 0.8, 0.06]], 2), '#241d2c', { rough: 0.7 });
      for (let i = 0; i < 5; i++) k.add(box(0.1, 0.08, 0.05, 0.015), '#eef2f8', { at: [(i - 2) * 0.15, 0.285, 0.4], ...plate });
      for (const x of [-1, 1]) for (const z of [-1, 1]) k.add(post(0.035, 0.02, 8), '#5d6675', { at: [x * 0.475, 0.19, z * 0.34], turn: [0, 0, -x * (PI / 2)], ...plate });
    },
    head(k, c, { bare }) {
      k.add(loft([[0, 0.88, 0.88, 0.07], [0.02, 0.96, 0.96, 0.1], [0.32, 0.95, 0.95, 0.1], [0.37, 0.9, 0.9, 0.09], [0.395, 0.8, 0.8, 0.08], [0.395, 0.8, 0.8, 0.08]], 3), c.top, { rough: 0.3, metal: 0.15 });
      k.add(loft([[-0.01, 0.8, 0.8, 0.06], [-0.01, 0.8, 0.8, 0.06], [0.03, 0.8, 0.8, 0.06]], 2), '#241d2c', { rough: 0.7 });
      for (let i = 0; i < 4; i++) k.add(box(0.1, 0.08, 0.05, 0.015), '#eef2f8', { at: [(i - 1.5) * 0.15, -0.035, 0.42], ...STEEL });
      k.add(box(0.8, 0.27, 0.06, 0.05, 2), '#c9d0da', { at: [0, 0.2, 0.465], ...STEEL });
      k.add(box(0.7, 0.2, 0.04, 0.04, 2), '#10141c', { at: [0, 0.2, 0.487], rough: 0.08 });
      k.pair(post(0.15, 0.07, 18), '#4b5362', { at: [0.47, 0.2, 0], turn: [0, 0, -PI / 2], ...STEEL });
      k.pair(hoop(0.09, 0.022, 16, 6), '#5df2ff', { at: [0.545, 0.2, 0], turn: [0, 0, PI / 2], glow: 0.7 });
      // Bolts and a grille on top; vents at the back.
      for (const x of [-1, 1]) for (const z of [-1, 1]) k.add(post(0.045, 0.025, 6), '#dfe5ee', { at: [x * 0.32, 0.39, z * 0.32], ...STEEL });
      for (const y of [0.1, 0.17, 0.24]) k.add(box(0.44, 0.03, 0.02, 0.008), '#1c1a24', { at: [0, y, -0.478] });
      if (bare) {
        k.add(post(0.13, 0.05, 14), '#4b5362', { at: [0, 0.39, -0.06], ...STEEL });
        k.add(rod([[0, 0.42, -0.06], [0, 0.66, -0.08]], 0.02, 0.016, 6, 2), '#dfe5ee', STEEL);
        k.add(ball(0.075, 14, 10), '#ff5a46', { at: [0, 0.7, -0.08], glow: 0.7, beat: 0.6, phase: 0.2 });
      }
    },
    // It runs on clockwork.
    tail(k) {
      k.add(rod([[0, 0, 0.02], [0, 0, -0.17]], 0.035, 0.035, 8, 1), GOLD, STEEL);
      k.pair(new THREE.TorusGeometry(0.1, 0.034, 8, 18), GOLD, { at: [0.115, 0, -0.2], ...STEEL });
      k.add(ball(0.055, 10, 8), GOLD, { at: [0, 0, -0.2], ...STEEL });
    },
    pivot: [0, 0.17, -0.47],
    swing: { crank: 1.6 },
    hat: [0.395, -0.06],
  },

  [KAIJU]: {
    jaw(k, c) {
      const belly = mix(c.top, '#fff3cf', 0.6);
      k.add(loft(CHIN), c.top, { rough: 0.55 });
      k.add(box(0.66, 0.2, 0.34, 0.09, 2), belly, { at: [0, 0.13, 0.4], rough: 0.55 });
      for (const y of [0.07, 0.13, 0.19]) k.add(box(0.5, 0.018, 0.02, 0.008), mix(c.top, '#fff3cf', 0.25), { at: [0, y, 0.572] });
      mouth(k, '#e8537a');
      for (const x of [-0.27, -0.09, 0.09, 0.27]) k.add(spike(0.05, 0.13, 6), WHITE, { at: [x, 0.23, 0.46], ...SHINY });
      k.pair(spike(0.05, 0.12, 6), WHITE, { at: [0.37, 0.25, 0.2], ...SHINY });
      // Feet with claws.
      k.pair(box(0.24, 0.14, 0.34, 0.06, 2), c.top, { at: [0.4, 0.07, 0.3], rough: 0.55 });
      for (const x of [0.33, 0.41, 0.49]) k.pair(spike(0.03, 0.09, 5), WHITE, { at: [x, 0.05, 0.45], turn: [PI / 2 - 0.3, 0, 0], ...SHINY });
    },
    head(k, c, { bare }) {
      const deep = mix(c.side, INK, 0.25);
      k.add(loft(SKULL, 5), c.top, { rough: 0.55 });
      palate(k);
      k.add(box(0.74, 0.26, 0.4, 0.11, 3), c.top, { at: [0, 0.13, 0.4], rough: 0.55 });
      k.pair(ball(0.035, 8, 6), deep, { at: [0.12, 0.235, 0.57] });
      for (const x of [-0.29, -0.15, 0, 0.15, 0.29]) k.add(spike(0.045, 0.12, 6), WHITE, { at: [x, 0.03, 0.54], turn: [PI, 0, 0], ...SHINY });
      k.pair(spike(0.045, 0.12, 6), WHITE, { at: [0.38, 0.03, 0.24], turn: [PI, 0, 0], ...SHINY });
      k.pair(box(0.24, 0.07, 0.14, 0.03, 2), deep, { at: [0.26, 0.45, 0.1], turn: [0.1, 0.2, -0.35], rough: 0.5 });
      for (const [x, z] of [[0.34, -0.2], [0.26, 0.02], [0.38, 0.02]]) k.pair(ball(0.05, 8, 6), deep, { at: [x, 0.33 + (z < 0 ? 0 : 0.03), z], size: [1, 0.35, 1] });
      // A row of plates down the back of the neck, lit from within.
      const plates = [[0.4, 0.02, 0.24, 0.1], [0.37, -0.18, 0.32, 0], [0.24, -0.39, 0.28, -0.9]];
      for (const [y, z, size, lean] of bare ? plates : plates.slice(2)) {
        k.add(spike(1, 1, 4), '#bdf6ff', { at: [0, y - 0.03, z], size: [0.05, size, size * 0.62], turn: [lean, 0, 0], rough: 0.25, glow: 0.4 });
      }
    },
    tail(k, c) {
      const line = [[0, 0, 0.1], [0, -0.1, -0.12], [0, -0.16, -0.36], [0, -0.06, -0.62], [0, 0.08, -0.76]];
      k.add(rod(line, 0.2, 0.035, 9, 14), c.top, { rough: 0.55 });
      for (const [y, z, size, lean] of [[0.02, -0.1, 0.2, -0.5], [-0.05, -0.28, 0.17, -0.25], [-0.02, -0.46, 0.13, 0.1], [0.04, -0.62, 0.1, 0.3]]) {
        k.add(spike(1, 1, 4), '#bdf6ff', { at: [0, y, z], size: [0.04, size, size * 0.6], turn: [lean, 0, 0], rough: 0.25, glow: 0.4 });
      }
    },
    pivot: [0, 0.26, -0.4],
    swing: { lift: 0.12, sway: 0.9, wag: 0.3 },
    hat: [0.4, -0.08],
  },

  [CAPYBARA]: {
    jaw(k, c) {
      k.add(loft(CHIN), '#8a5c36', { rough: 0.8 });
      k.add(box(0.6, 0.18, 0.2, 0.08, 2), '#a5764c', { at: [0, 0.13, 0.44], rough: 0.8 });
      mouth(k);
      // A blanket over the back.
      k.add(loft([[0.02, 1.0, 1.0, 0.25], [0.04, 1.03, 1.03, 0.26], [0.22, 1.02, 1.02, 0.26], [0.25, 0.97, 0.97, 0.25]], 5), c.top, { at: [0, 0, -0.18], size: [1, 1, 0.68], rough: 0.85 });
      k.add(loft([[0.07, 1.035, 1.035, 0.26], [0.075, 1.045, 1.045, 0.265], [0.115, 1.045, 1.045, 0.265], [0.12, 1.035, 1.035, 0.26]], 5), WHITE, { at: [0, 0, -0.18], size: [1, 1, 0.685], rough: 0.85 });
      k.pair(box(0.2, 0.08, 0.2, 0.035, 2), '#6d4626', { at: [0.32, 0.03, 0.42], rough: 0.8 });
    },
    head(k, c, { bare }) {
      k.add(loft([
        [0, 0.86, 0.86, 0.24], [0.03, 0.95, 0.95, 0.28], [0.2, 0.95, 0.95, 0.3], [0.33, 0.86, 0.86, 0.3], [0.4, 0.7, 0.7, 0.26], [0.42, 0.4, 0.4, 0.16],
      ], 6), '#9a6b43', { rough: 0.85 });
      palate(k);
      k.add(box(0.72, 0.31, 0.38, 0.13, 3), '#a5764c', { at: [0, 0.155, 0.38], rough: 0.8 });
      k.add(box(0.4, 0.13, 0.1, 0.05, 2), '#4a2f1d', { at: [0, 0.25, 0.545], rough: 0.4 });
      k.pair(ball(0.035, 8, 6), '#1d110a', { at: [0.09, 0.25, 0.6] });
      buckTeeth(k);
      k.pair(ball(1, 12, 8), '#7d5230', { at: [0.31, 0.42, -0.2], size: [0.1, 0.11, 0.06], turn: [0, 0.4, 0], rough: 0.85 });
      k.pair(ball(1, 10, 6), '#5b3a21', { at: [0.31, 0.43, -0.16], size: [0.06, 0.07, 0.04], turn: [0, 0.4, 0], rough: 0.85 });
      // Fresh from the hot spring: a folded towel, and a yuzu on top of that.
      if (!bare) return;
      k.add(box(0.5, 0.07, 0.5, 0.03, 2), c.top, { at: [0, 0.44, -0.08], turn: [0, 0.08, 0], rough: 0.9 });
      k.add(box(0.48, 0.06, 0.46, 0.028, 2), c.top, { at: [0.01, 0.495, -0.08], turn: [0, -0.04, 0], rough: 0.9 });
      for (const x of [-0.16, 0.18]) k.add(box(0.04, 0.066, 0.468, 0.01), WHITE, { at: [x, 0.496, -0.08], turn: [0, -0.04, 0], rough: 0.9 });
      k.add(ball(1, 18, 12), '#ffab1f', { at: [0, 0.63, -0.06], size: [0.155, 0.13, 0.155], rough: 0.4 });
      k.add(ball(1, 10, 6), '#4f9a34', { at: [0.05, 0.765, -0.06], size: [0.085, 0.014, 0.045], turn: [0, 0.5, 0.3], rough: 0.4 });
      k.add(post(0.015, 0.05, 5), '#5b3a21', { at: [0, 0.75, -0.06] });
    },
    hat: [0.41, -0.08],
  },

  [POPSTAR]: {
    jaw(k, c) {
      k.add(loft(CHIN), '#a5673f', { rough: 0.45 });
      k.add(loft([[0, 0.86, 0.86, 0.2], [0.02, 1.0, 1.0, 0.24], [0.1, 1.01, 1.01, 0.24], [0.13, 0.95, 0.95, 0.23]]), c.side, { rough: 0.25, metal: 0.3 });
      for (let i = 0; i < 26; i++) {
        // Sequins, twinkling.
        const a = (i / 26) * PI * 2;
        const r = 0.5 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a)));
        const s = Math.min(r, 0.6);
        k.add(box(0.045, 0.045, 0.045, 0.01), i % 2 ? '#ffffff' : c.top, { at: [Math.cos(a) * s, 0.05 + (i % 3) * 0.03, Math.sin(a) * s], turn: [0, -a, 0.8], glow: 0.55, beat: 0.8, phase: (i * 0.37) % 1 });
      }
      mouth(k, '#ff5d9e');
      k.add(box(0.46, 0.05, 0.06, 0.025, 2), '#e8336e', { at: [0, 0.26, 0.44], rough: 0.2 });
    },
    head(k, c, { bare }) {
      k.add(loft([[0, 0.84, 0.84, 0.22], [0.02, 0.92, 0.92, 0.26], [0.26, 0.88, 0.88, 0.28], [0.34, 0.7, 0.7, 0.24]], 6), '#a5673f', { rough: 0.45 });
      palate(k);
      k.add(box(0.44, 0.05, 0.06, 0.025, 2), '#e8336e', { at: [0, 0.0, 0.44], rough: 0.2 });
      // Hair: a shell over the crown and the back, with a fringe.
      const hair = { rough: 0.32 };
      k.add(loft([[0.0, 0.9, 0.62, 0.24], [0.03, 1.02, 0.72, 0.3], [0.24, 1.02, 0.74, 0.33], [0.36, 0.86, 0.66, 0.31], [0.44, 0.58, 0.5, 0.24], [0.46, 0.3, 0.26, 0.12]], 7), c.top, { at: [0, 0, -0.16], ...hair });
      k.add(loft([[0.27, 0.94, 0.94, 0.34], [0.3, 0.97, 0.97, 0.36], [0.4, 0.78, 0.78, 0.33], [0.455, 0.44, 0.44, 0.2]], 7), c.top, hair);
      for (const [x, lean] of [[-0.3, 0.3], [-0.1, 0.08], [0.1, -0.12], [0.3, -0.35]]) k.add(ball(1, 12, 8), c.top, { at: [x, 0.31, 0.41], size: [0.125, 0.1, 0.07], turn: [0.2, 0, lean], ...hair });
      k.pair(rod([[0.4, 0.3, 0.33], [0.47, 0.12, 0.38], [0.44, -0.08, 0.4]], 0.075, 0.03, 7, 8), c.top, hair);
      if (bare) {
        k.pair(ball(0.19, 16, 12), c.top, { at: [0.31, 0.5, -0.14], ...hair });
        k.pair(hoop(0.15, 0.035, 16, 6), '#fff3c9', { at: [0.27, 0.4, -0.12], turn: [0, 0, -0.5], rough: 0.25, metal: 0.5 });
      }
      // The headset.
      k.add(post(0.1, 0.05, 14), '#2b2730', { at: [0.485, 0.17, 0.02], turn: [0, 0, -PI / 2], rough: 0.3 });
      k.add(rod([[0.52, 0.16, 0.05], [0.53, 0.06, 0.3], [0.36, -0.02, 0.52], [0.2, -0.02, 0.56]], 0.018, 0.016, 6, 12), '#2b2730', { rough: 0.3 });
      k.add(ball(0.065, 12, 10), '#ff5a9e', { at: [0.17, -0.02, 0.565], rough: 0.9 });
    },
    tail(k, c) {
      k.add(hoop(0.1, 0.045, 14, 8), '#fff3c9', { at: [0, 0, -0.06], turn: [PI / 2, 0, 0], rough: 0.25, metal: 0.5 });
      k.add(rod([[0, 0.02, 0.05], [0, 0.03, -0.14], [0, -0.1, -0.32], [0, -0.36, -0.4], [0, -0.5, -0.34]], 0.1, 0.03, 9, 14), c.top, { size: [1.5, 1, 1], rough: 0.32 });
      k.add(rod([[0, 0.05, 0.02], [0, 0.09, -0.16], [0, -0.04, -0.38], [0, -0.32, -0.47]], 0.035, 0.012, 6, 12), mix(c.top, '#ffffff', 0.55), { size: [1.6, 1, 1], rough: 0.3 });
    },
    pivot: [0, 0.58, -0.44],
    swing: { rest: 0.1, lift: 0.8, sway: 0.9, flutter: 0.05 },
    hat: [0.45, -0.06],
  },
};

/* ---- eyes ---- */

function round(k, mood, { at, size = 1, white = WHITE, lid = '#f3e6d2', slit = 1 }) {
  const near = (x, y, z) => [at[0] + x * size, at[1] + y * size, at[2] + z * size];
  if (mood === 'shut') {
    k.pair(ball(0.165 * size, 16, 12), lid, { at, ...SHINY });
    k.pair(hoop(0.1 * size, 0.018 * size, 12, 5, PI), INK, { at: near(0, 0.01, 0.1), turn: [0.9, 0, 0] });
    return;
  }
  k.pair(ball(0.17 * size, 16, 12), white, { at, rough: 0.12 });
  if (mood === 'dizzy') {
    for (const turn of [PI / 4, -PI / 4]) k.pair(brick(0.2 * size, 0.03, 0.045 * size), INK, { at: near(0, 0.145, 0.07), turn: [0.6, turn, 0] });
    return;
  }
  k.pair(ball(0.09 * size, 12, 10), INK, { at: near(-0.02, 0.055, 0.112), size: [slit, 1, 1], rough: 0.05 });
  k.pair(ball(0.03 * size, 8, 6), '#ffffff', { at: near(-0.045, 0.13, 0.162), glow: 0.3 });
  if (mood === 'angry') k.pair(box(0.3 * size, 0.07 * size, 0.1 * size, 0.03 * size), INK, { at: near(-0.01, 0.17, 0.05), turn: [0.3, 0.25, 0.42], rough: 0.5 });
}

/** Shapes on a flat face: a mask, a screen, a pair of glasses. */
const drawn = (shapes, { at, tilt = 0, size = 0.2, thick = 0.03, color, glow = 0.6, back = null }) => (k, mood) => {
  if (back) back(k);
  k.pair(relief(shapes[mood], size, thick), color, { at, turn: [PI / 2 + tilt, 0, 0], glow, rough: 0.15 });
};

const EYES_OF = {
  [QWERTY]: (k, mood) => round(k, mood, { at: [0.2, 0.43, 0.2] }),
  [CAPTAIN]: drawn({
    open: ['###   ', '##### ', ' #####', '  ### '],
    angry: ['##    ', '####  ', ' #####', '  ####'],
    dizzy: ['#   #', ' # # ', '  #  ', ' # # ', '#   #'],
    shut: ['      ', '      ', '######', '      '],
  }, { at: [0.19, 0.2, 0.462], tilt: -0.16, size: 0.24, color: '#ffffff', glow: 0.45 }),
  [NINJA]: (k, mood) => {
    round(k, mood, { at: [0.18, 0.125, 0.43], size: 0.64, lid: '#c98f62' });
    if (mood === 'open') k.pair(box(0.24, 0.05, 0.06, 0.02), INK, { at: [0.18, 0.205, 0.51], turn: [0, 0, 0.22], rough: 0.6 });
  },
  [ASTRONAUT]: (k, mood) => round(k, mood, { at: [0.145, 0.24, 0.475], size: 0.62, lid: '#f5a623' }),
  [ROBOT]: drawn({
    open: ['###', '###', '###'],
    angry: ['#   ', '### ', '####', ' ###'],
    dizzy: ['# #', ' # ', '# #'],
    shut: ['   ', '###', '   '],
  }, { at: [0.17, 0.2, 0.51], size: 0.15, color: '#5df2ff', glow: 0.95 }),
  [KAIJU]: (k, mood) => round(k, mood, { at: [0.24, 0.38, 0.21], size: 0.78, white: '#ffe14d', lid: '#d8b94a', slit: 0.42 }),
  [CAPYBARA]: (k, mood) => {
    // Nothing much bothers a capybara.
    const at = [0.36, 0.33, 0.2];
    if (mood === 'dizzy') {
      round(k, mood, { at: [0.33, 0.35, 0.18], size: 0.6 });
      return;
    }
    k.pair(ball(0.075, 12, 10), INK, { at, rough: 0.05 });
    k.pair(ball(0.02, 6, 5), '#ffffff', { at: [0.375, 0.375, 0.262], glow: 0.4 });
    const droop = { shut: 0.01, open: 0.03, angry: 0.038 }[mood];
    k.pair(ball(0.086, 12, 8), '#8a5c36', { at: [0.36, 0.33 + droop, 0.19], size: [1, 0.75, 1], turn: [0.15, 0, mood === 'angry' ? 0.45 : 0], rough: 0.8 });
  },
  [POPSTAR]: drawn({
    open: ['   #   ', '  ###  ', '#######', ' ##### ', ' ##### ', '##   ##'],
    angry: ['    ## ', '   ##  ', '  #### ', '   ##  ', '  ##   ', '  #    '],
    dizzy: ['##   ##', ' ## ## ', '  ###  ', '  ###  ', ' ## ## ', '##   ##'],
    shut: ['       ', ' ## ## ', '#######', '#######', ' ##### ', '  ###  ', '   #   '],
  }, {
    at: [0.21, 0.18, 0.5], size: 0.24, color: '#ff8fd0', glow: 0.5, thick: 0.04,
    back(k) {
      k.pair(box(0.33, 0.24, 0.05, 0.09, 3), '#2b2730', { at: [0.21, 0.18, 0.475], rough: 0.08 });
      k.add(box(0.12, 0.035, 0.04, 0.015), '#fff3c9', { at: [0, 0.22, 0.48], ...STEEL });
    },
  }),
};
export const MOODS = ['open', 'angry', 'dizzy', 'shut'];

/* ---- finished parts ---- */

const memo = (make) => {
  const kept = new Map();
  return (...args) => {
    const key = args.join();
    if (!kept.has(key)) {
      const k = new Kit();
      make(k, ...args);
      kept.set(key, k.geometry());
    }
    return kept.get(key);
  };
};

export const jaw = memo((k, ch, color) => MODELS[ch].jaw(k, colorsOf(color)));
export const head = memo((k, ch, color, letter, bare) => MODELS[ch].head(k, colorsOf(color), { letter, bare }));
export const tail = memo((k, ch, color) => MODELS[ch].tail(k, colorsOf(color)));
export const eyes = memo((k, ch, mood) => EYES_OF[ch](k, mood));

/** How to put them together: where the tail hangs and how it swings, and where a hat sits. */
export const buildOf = (ch) => {
  const { pivot = null, swing = {}, hat: [y, z] } = MODELS[ch];
  return { pivot, swing, hat: { y, z } };
};

/** All of somebody in one piece, mouth ajar, for a still picture. */
export const portrait = memo((k, ch, color) => {
  const { pivot, swing } = buildOf(ch);
  const top = new Kit();
  for (const part of [head(ch, color, '', true), eyes(ch, 'open')]) top.add(part, '#ffffff', { at: [0, 0, -HINGE.z] });
  k.add(jaw(ch, color), '#ffffff');
  k.add(top.geometry(), '#ffffff', { at: [0, HINGE.y, HINGE.z], turn: [-0.42, 0, 0] });
  if (pivot) k.add(tail(ch, color), '#ffffff', { at: pivot, turn: [(swing.rest ?? 0) + (swing.lift ?? 0) * 0.5, 0, 0] });
});
