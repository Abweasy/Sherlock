// What every level has: tunnel mouths at the sides, and a gate where it begins.
import {
  ball, box, brick, loft, post, prop, relief,
} from '../kit.js';

const PI = Math.PI;
const SATIN = { rough: 0.42, metal: 0.8 };

/** The mouth of a tunnel. */
export const portal = prop((k) => {
  k.add(brick(1.5, 1.14, 0.04), '#0b0912', { at: [0, 0.57, -0.24], rough: 1 });
  k.pair(box(0.42, 1.24, 0.5, 0.08, 2), '#d5dae2', { at: [0.92, 0.6, 0], ...SATIN });
  k.add(box(2.3, 0.4, 0.56, 0.1, 2), '#d5dae2', { at: [0, 1.32, 0], ...SATIN });
  k.pair(box(0.07, 1.1, 0.07, 0.03), '#3fe3ff', { at: [0.72, 0.55, 0.25], glow: 0.85 });
  k.add(box(1.5, 0.07, 0.07, 0.03), '#3fe3ff', { at: [0, 1.11, 0.25], glow: 0.85 });
  k.add(relief(['#  #  ', ' #  # ', '  #  #', ' #  # ', '#  #  '], 0.4, 0.03), '#3fe3ff', { at: [0, 1.52, 0], turn: [0, PI / 2, 0], glow: 0.6, beat: 0.6, phase: 0.3 });
});

/** One of the two posts of a gate. The lamps take the colour of the level. */
export const pylon = (lamp) => prop((k) => {
  k.add(loft([[0, 1.0, 1.0, 0.16], [0.16, 1.0, 1.0, 0.16], [0.24, 0.8, 0.8, 0.14], [0.24, 0.8, 0.8, 0.14]]), '#3b3743', { rough: 0.5 });
  k.add(loft([[0.2, 0.62, 0.62, 0.1], [1.9, 0.44, 0.44, 0.08], [1.96, 0.36, 0.36, 0.06], [1.96, 0.36, 0.36, 0.06]]), '#d5dae2', SATIN);
  for (const y of [0.55, 0.95, 1.35]) k.add(box(0.68 - y * 0.1, 0.12, 0.68 - y * 0.1, 0.04), lamp, { at: [0, y, 0], glow: 0.9, beat: 0.35, phase: y / 3 });
  k.add(post(0.1, 0.12, 12), '#3b3743', { at: [0, 1.94, 0] });
  k.add(ball(0.24, 18, 12), lamp, { at: [0, 2.22, 0], glow: 0.8, rough: 0.15 });
});
