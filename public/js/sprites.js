// Vector sprites. Everything is drawn around (0, 0) with `s` as its size, and
// lit from above, so each shape gets a darker base showing below it.
import { UP, DOWN, LEFT, HUNTER, DROPPER, LURKER } from '../../shared/constants.js';

export const INK = '#231d16';
export const PLAYER_COLORS = [
  { name: 'red', top: '#ff5a46', side: '#a82a1c' },
  { name: 'blue', top: '#49c4ff', side: '#1a6fa6' },
  { name: 'yellow', top: '#ffd93b', side: '#b08300' },
  { name: 'pink', top: '#ff8fd0', side: '#b03f83' },
  { name: 'lime', top: '#b9f04a', side: '#6a9413' },
  { name: 'violet', top: '#b08bff', side: '#5f3bb8' },
  { name: 'white', top: '#fdfbf4', side: '#a49e8f' },
  { name: 'orange', top: '#ffa03a', side: '#b05a00' },
];
export const BUG_COLORS = ['#e8412f', '#f0a321', '#9a5cf0', '#3fae5a'];

function turn(ctx, face) {
  if (face === LEFT) ctx.scale(-1, 1);
  else if (face === UP) ctx.rotate(-Math.PI / 2);
  else if (face === DOWN) ctx.rotate(Math.PI / 2);
}

/** A keycap with a mouth. `bite` is 0 (shut) to 1 (wide open). */
export function drawPlayer(ctx, s, color, face, bite, { outline = INK, frozen = false } = {}) {
  const h = s / 2;
  const depth = s * 0.16;
  const line = Math.max(1.5, s * 0.07);
  const { top, side } = PLAYER_COLORS[color % PLAYER_COLORS.length];

  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.roundRect(-h, -h, s, s + depth * 0.6, s * 0.24);
  ctx.fillStyle = side;
  ctx.fill();
  ctx.lineWidth = line * 2;
  ctx.strokeStyle = outline;
  ctx.stroke();
  ctx.fill();

  ctx.save();
  ctx.translate(0, -depth * 0.4);
  ctx.beginPath();
  ctx.roundRect(-h, -h, s, s, s * 0.24);
  ctx.fillStyle = frozen ? '#d9f3ff' : top;
  ctx.fill();
  ctx.clip();
  turn(ctx, face);
  const gape = s * (0.05 + 0.33 * bite);
  ctx.beginPath();
  ctx.moveTo(-s * 0.06, s * 0.1);
  ctx.lineTo(h + 2, s * 0.1 - gape);
  ctx.lineTo(h + 2, s * 0.1 + gape);
  ctx.closePath();
  ctx.fillStyle = INK;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(s * 0.02, -s * 0.22, s * 0.13, 0, 7);
  ctx.fillStyle = '#fff';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(s * 0.07, -s * 0.22, s * 0.07, 0, 7);
  ctx.fillStyle = INK;
  ctx.fill();
  ctx.restore();
}

function legs(ctx, s, gait, reach) {
  ctx.lineWidth = Math.max(1.5, s * 0.075);
  ctx.lineCap = 'round';
  ctx.strokeStyle = INK;
  ctx.beginPath();
  for (let i = -1; i <= 1; i++) {
    const swing = Math.sin(gait + i * 2.1) * s * 0.09;
    for (const side of [-1, 1]) {
      ctx.moveTo(i * s * 0.17, side * s * 0.2);
      ctx.lineTo(i * s * 0.26 + swing * side, side * s * reach);
    }
  }
  ctx.stroke();
}

/**
 * Top-down beetles. Each kind has its own silhouette as well as colour.
 * mood: 'asleep' | 'angry' | 'scared' | undefined
 */
export function drawBug(ctx, s, kind, face, gait, mood) {
  const shell = mood === 'scared' ? '#dfe9f2' : BUG_COLORS[kind];
  const long = kind === DROPPER ? 0.5 : kind === HUNTER ? 0.44 : 0.4;
  const wide = kind === DROPPER ? 0.24 : kind === LURKER ? 0.36 : kind === HUNTER ? 0.28 : 0.36;

  ctx.save();
  if (mood === 'scared') ctx.translate(Math.sin(gait * 3) * s * 0.03, 0);
  turn(ctx, face);
  legs(ctx, s, mood === 'asleep' ? 0 : gait, mood === 'asleep' ? 0.36 : 0.5);

  // Head and what sticks out of it.
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.arc(s * long * 0.88, 0, s * 0.17, 0, 7);
  ctx.fill();
  ctx.lineWidth = Math.max(1.5, s * 0.07);
  ctx.beginPath();
  if (kind === HUNTER) {
    for (const side of [-1, 1]) {
      ctx.moveTo(s * 0.48, side * s * 0.1);
      ctx.quadraticCurveTo(s * 0.72, side * s * 0.2, s * 0.68, side * s * 0.02);
    }
  } else {
    for (const side of [-1, 1]) {
      ctx.moveTo(s * long, side * s * 0.06);
      ctx.lineTo(s * (long + 0.2), side * s * 0.18);
    }
  }
  ctx.stroke();

  // Shell.
  ctx.beginPath();
  ctx.ellipse(-s * 0.04, 0, s * long, s * wide, 0, 0, 7);
  ctx.fillStyle = shell;
  ctx.fill();
  ctx.lineWidth = Math.max(1.5, s * 0.06);
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.save();
  ctx.clip();
  ctx.fillStyle = INK;
  if (kind === HUNTER) {
    ctx.fillRect(-s * 0.5, -s * 0.03, s * 0.75, s * 0.06);
    ctx.fillRect(-s * 0.18, -s * 0.3, s * 0.08, s * 0.6);
  } else if (kind === DROPPER) {
    for (const x of [-0.36, -0.14, 0.08]) ctx.fillRect(s * x, -s * 0.3, s * 0.1, s * 0.6);
  } else if (kind === LURKER) {
    ctx.fillRect(-s * 0.5, -s * 0.025, s * 0.8, s * 0.05);
  } else {
    ctx.fillRect(-s * 0.5, -s * 0.02, s * 0.8, s * 0.04);
    for (const [x, y] of [[-0.2, -0.18], [-0.2, 0.18], [0.06, -0.17], [0.06, 0.17]]) {
      ctx.beginPath();
      ctx.arc(s * x, s * y, s * 0.075, 0, 7);
      ctx.fill();
    }
  }
  ctx.restore();

  // Eyes last, so they read at small sizes.
  const lit = mood === 'angry' ? '#ff3b1f' : '#fff';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    if (mood === 'asleep') {
      ctx.rect(s * long * 0.8, side * s * 0.1 - s * 0.015, s * 0.13, s * 0.03);
    } else {
      ctx.arc(s * long * 0.95, side * s * 0.1, s * (mood === 'angry' ? 0.085 : 0.065), 0, 7);
    }
    ctx.fillStyle = lit;
    ctx.fill();
  }
  ctx.restore();
}

/** Power node: a little chip with a lightning bolt. */
export function drawPower(ctx, s, time) {
  const k = 1 + Math.sin(time / 180) * 0.08;
  ctx.save();
  ctx.scale(k, k);
  ctx.fillStyle = 'rgba(255, 236, 150, 0.28)';
  ctx.beginPath();
  ctx.arc(0, 0, s * 0.78, 0, 7);
  ctx.fill();
  ctx.fillStyle = '#f4d58a';
  for (const i of [-1, 0, 1]) {
    ctx.fillRect(-s * 0.54, i * s * 0.24 - s * 0.05, s * 1.08, s * 0.1);
    ctx.fillRect(i * s * 0.24 - s * 0.05, -s * 0.54, s * 0.1, s * 1.08);
  }
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.roundRect(-s * 0.4, -s * 0.4, s * 0.8, s * 0.8, s * 0.08);
  ctx.fill();
  ctx.fillStyle = '#ffe14d';
  ctx.beginPath();
  for (const [x, y] of [[0.08, -0.32], [-0.2, 0.06], [-0.01, 0.06], [-0.08, 0.32], [0.2, -0.07], [0.02, -0.07]]) {
    ctx.lineTo(s * x, s * y);
  }
  ctx.fill();
  ctx.restore();
}
