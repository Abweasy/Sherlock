import {
  UNIT, W, ALIVE, NONE, LURKER, PULSE_RADIUS, TICK_RATE,
} from '../../shared/constants.js';
import { hash } from '../../shared/rng.js';
import { drawBug, drawPlayer, drawPower, INK, PLAYER_COLORS } from './sprites.js';

const CHUNK = 12; // rows per cached wall image
const ZONE = 72; // rows per colour scheme
const BLEND = 12;
const FONT = '"Pixelify Sans", ui-monospace, monospace';

export const ZONES = [
  { name: 'Motherboard', floor: '#14533f', trace: '#1f6a52', top: '#eadfc3', side: '#a3906a', hi: '#fdf8e8' },
  { name: 'Memory bank', floor: '#6a2136', trace: '#81304a', top: '#d3dcdd', side: '#83949a', hi: '#f7fbfb' },
  { name: 'Graphics card', floor: '#1c3f86', trace: '#2a529f', top: '#f4b78b', side: '#b0683c', hi: '#ffdcc2' },
  { name: 'Power supply', floor: '#3c342e', trace: '#50463e', top: '#f1c53f', side: '#a77d12', hi: '#ffe48c' },
  { name: 'Hard drive', floor: '#0f5a66', trace: '#1c6f7c', top: '#f0a7b4', side: '#a8566a', hi: '#ffd3da' },
];
export const zoneOf = (row) => Math.max(0, Math.floor(row / ZONE));

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

function colorAt(row, key) {
  const zone = zoneOf(row);
  const here = rgb(ZONES[zone % ZONES.length][key]);
  const next = rgb(ZONES[(zone + 1) % ZONES.length][key]);
  const t = Math.max(0, (row - ((zone + 1) * ZONE - BLEND)) / BLEND);
  return `rgb(${here.map((c, i) => Math.round(c + (next[i] - c) * t)).join(' ')})`;
}

/**
 * Draws a "scene": anything with maze, info, players, bugs, glitch, tick,
 * start, me, isEaten(), playerAt() and bugAt(). Both the network predictor and
 * the title-screen demo qualify.
 */
export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.chunks = new Map();
    this.effects = [];
    this.camera = null; // row at the middle of the screen
    this.shift = 0; // moves the maze sideways, as a fraction of the width
    this.shake = 0;
    this.calm = matchMedia('(prefers-reduced-motion: reduce)');
    this.resize();
  }

  resize() {
    const ratio = Math.min(window.devicePixelRatio || 1, 3);
    const width = Math.round(this.canvas.clientWidth * ratio);
    const height = Math.round(this.canvas.clientHeight * ratio);
    if (width === this.width && height === this.height) return;
    this.width = this.canvas.width = width;
    this.height = this.canvas.height = height;
    this.ratio = ratio;
    this.T = Math.max(8, Math.floor(Math.min(width / (W + 0.4), height / 21) / 2) * 2);
    this.chunks.clear();
  }

  get rows() {
    return this.height / this.T;
  }

  reset() {
    this.chunks.clear();
    this.effects = [];
    this.camera = null;
  }

  /* ---- effects ---- */

  burst(x, y, color, count = 12) {
    if (this.calm.matches) count = Math.ceil(count / 3);
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 2 + Math.random() * 5;
      this.effects.push({
        type: 'bit', x: x / UNIT, y: y / UNIT, color, age: 0, life: 350 + Math.random() * 350,
        vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, size: 0.12 + Math.random() * 0.2,
      });
    }
  }

  ring(x, y, color) {
    this.effects.push({ type: 'ring', x: x / UNIT, y: y / UNIT, color, age: 0, life: 420 });
  }

  label(x, y, text, color = '#fff') {
    this.effects.push({ type: 'label', x: x / UNIT, y: y / UNIT, text, color, age: 0, life: 900 });
  }

  jolt(amount) {
    if (!this.calm.matches) this.shake = Math.max(this.shake, amount);
  }

  /* ---- frame ---- */

  draw(scene, focusRow, now, ms) {
    this.resize();
    const { ctx, T } = this;
    const target = focusRow + this.rows * 0.12;
    const snap = this.camera === null || Math.abs(target - this.camera) > 40;
    this.camera = snap ? target : this.camera + (target - this.camera) * (1 - Math.exp(-ms / 150));
    this.shake *= Math.exp(-ms / 90);
    const wobble = this.shake * T * 0.3;
    this.left = Math.round((this.width - W * T) / 2 + this.shift * this.width + Math.sin(now / 13) * wobble);
    this.lift = Math.round(Math.cos(now / 17) * wobble);

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    this.#walls(scene);
    this.#pickups(scene, now);
    const flash = Math.floor(now / 90) % 2 === 0;
    for (const b of scene.bugs) this.#bug(scene, b, now);
    for (const p of scene.players) if (p.id !== scene.me) this.#player(scene, p, now, flash);
    const me = scene.players.find((p) => p.id === scene.me);
    if (me) this.#player(scene, me, now, flash);
    this.#effects(ms);
    this.#glitch(scene, now);
    this.#pointers(scene);
  }

  #sx(x) {
    return this.left + (x + 0.5) * this.T;
  }

  #sy(y) {
    return this.lift + this.height / 2 - (y - this.camera) * this.T;
  }

  /** Call `paint` at the entity, and again on the far side when it straddles a tunnel. */
  #place({ x, y }, paint) {
    const { ctx } = this;
    const col = x / UNIT;
    const sy = this.#sy(y / UNIT);
    if (sy < -this.T * 2 || sy > this.height + this.T * 2) return;
    for (const c of col > W - 1 ? [col, col - W] : [col]) {
      ctx.save();
      ctx.translate(this.#sx(c), sy);
      paint();
      ctx.restore();
    }
  }

  #walls(scene) {
    const { ctx, T } = this;
    const lowest = Math.floor((this.camera - this.rows / 2 - 1) / CHUNK);
    const highest = Math.floor((this.camera + this.rows / 2 + 1) / CHUNK);
    // Round once, then step in whole pixels, so slabs meet without seams.
    const base = Math.round(this.#sy((lowest + 1) * CHUNK - 0.5));
    for (let c = lowest; c <= highest; c++) {
      const top = base - (c - lowest) * CHUNK * T;
      const shade = ctx.createLinearGradient(0, top, 0, top + CHUNK * T);
      shade.addColorStop(0, colorAt((c + 1) * CHUNK, 'side'));
      shade.addColorStop(1, colorAt(c * CHUNK, 'side'));
      ctx.fillStyle = shade;
      ctx.fillRect(0, top, this.width, CHUNK * T);
      this.#vents(top);
      ctx.drawImage(this.#chunk(scene.maze, c), this.left - T, top);
    }
    for (const c of this.chunks.keys()) if (c < lowest - 1 || c > highest + 1) this.chunks.delete(c);
  }

  /** Cooling slots in the casing on either side of the maze. */
  #vents(top) {
    const { ctx, T } = this;
    const right = this.left + (W + 1) * T;
    const sides = [[0, this.left - T], [right, this.width]];
    for (const [from, to] of sides) {
      if (to - from < T * 3) continue;
      for (const [dy, shade] of [[Math.ceil(T * 0.08), 'rgb(255 255 255 / 0.16)'], [0, 'rgb(0 0 0 / 0.2)']]) {
        ctx.fillStyle = shade;
        ctx.beginPath();
        for (let i = 0; i < CHUNK; i += 1.5) {
          ctx.roundRect(from + T, top + (i + 0.5) * T + dy, to - from - T * 2, T * 0.45, T * 0.22);
        }
        ctx.fill();
      }
    }
  }

  /** Pre-render one slab of maze: floor, traces, then walls with a lit top and dark front. */
  #chunk(maze, index) {
    const cached = this.chunks.get(index);
    if (cached) return cached;
    const { T } = this;
    const image = document.createElement('canvas');
    image.width = (W + 2) * T;
    image.height = CHUNK * T;
    this.chunks.set(index, image);
    const g = image.getContext('2d');
    const y0 = index * CHUNK;
    const fade = (key) => {
      const paint = g.createLinearGradient(0, 0, 0, image.height);
      paint.addColorStop(0, colorAt(y0 + CHUNK, key));
      paint.addColorStop(1, colorAt(y0, key));
      return paint;
    };
    g.fillStyle = fade('floor');
    g.fillRect(0, 0, image.width, image.height);

    // Circuit traces along the corridors.
    g.strokeStyle = fade('trace');
    g.lineWidth = Math.max(1, T * 0.1);
    const px = (x) => (x + 1.5) * T;
    const py = (y) => (CHUNK - (y - y0) - 0.5) * T;
    g.beginPath();
    for (let y = y0 - 1; y <= y0 + CHUNK; y++) {
      for (let x = 0; x < W; x++) {
        if (!maze.isOpen(x, y)) continue;
        for (const o of [-0.22, 0.22]) {
          if (maze.isOpen(x + 1, y)) {
            g.moveTo(px(x), py(y) + o * T);
            g.lineTo(px(x + 1), py(y) + o * T);
          }
          if (maze.isOpen(x, y + 1)) {
            g.moveTo(px(x) + o * T, py(y));
            g.lineTo(px(x) + o * T, py(y + 1));
          }
        }
      }
    }
    g.stroke();

    const walls = this.#wallPath(maze, y0);
    const depth = Math.round(T * 0.3);
    const layer = (paint, dy) => {
      g.save();
      g.translate(0, dy);
      g.fillStyle = paint;
      g.fill(walls);
      g.restore();
    };
    layer('rgb(0 0 0 / 0.28)', depth + Math.round(T * 0.22));
    layer(fade('side'), depth);
    layer(fade('side'), Math.round(depth / 2));
    layer(fade('hi'), 0);
    g.save();
    g.clip(walls);
    layer(fade('top'), Math.max(1, Math.round(T * 0.07)));
    g.restore();
    return image;
  }

  /**
   * Walls are thinner than a full tile so corridors feel roomy. Each wall tile
   * is split into quarters, and each quarter looks at its three neighbours.
   */
  #wallPath(maze, y0) {
    const { T } = this;
    const path = new Path2D();
    const half = T / 2;
    const inset = Math.round(T * 0.26);
    const slim = half - inset;
    const radius = Math.min(slim, T * 0.22);
    const wall = (x, y) => {
      if (x < 0 || x >= W) return !maze.isTunnel(y);
      return !maze.isOpen(x, y);
    };
    for (let y = y0 - 2; y <= y0 + CHUNK + 1; y++) {
      for (let x = -1; x <= W; x++) {
        if (!wall(x, y)) continue;
        const cx = (x + 1.5) * T;
        const cy = (CHUNK - (y - y0) - 0.5) * T;
        for (const h of [-1, 1]) {
          for (const v of [-1, 1]) {
            const beside = wall(x + h, y);
            const above = wall(x, y - v); // v = -1 is up on screen
            const corner = wall(x + h, y - v);
            const box = (w, t) => path.rect(h < 0 ? cx - w : cx, v < 0 ? cy - t : cy, w, t);
            if (beside && above && !corner) {
              box(slim, half);
              path.rect(h < 0 ? cx - half : cx + slim, v < 0 ? cy - slim : cy, inset, slim);
            } else if (!beside && !above) {
              const corners = { '-1-1': [radius, 0, 0, 0], '1-1': [0, radius, 0, 0], 11: [0, 0, radius, 0], '-11': [0, 0, 0, radius] };
              path.roundRect(h < 0 ? cx - slim : cx, v < 0 ? cy - slim : cy, slim, slim, corners[`${h}${v}`]);
            } else {
              box(beside ? half : slim, above ? half : slim);
            }
          }
        }
      }
    }
    return path;
  }

  #pickups(scene, now) {
    const { ctx, T } = this;
    const bottom = Math.max(0, Math.floor(this.camera - this.rows / 2) - 1);
    const top = Math.ceil(this.camera + this.rows / 2) + 1;
    const size = Math.max(3, Math.round(T * 0.2));
    const chips = [];
    ctx.fillStyle = 'rgb(0 0 0 / 0.3)';
    const spots = [];
    for (let y = bottom; y <= top; y++) {
      for (let x = 0; x < W; x++) {
        const power = scene.maze.hasPower(x, y);
        if (!power && !scene.maze.hasDot(x, y)) continue;
        if (scene.isEaten(y * W + x)) continue;
        const px = Math.round(this.#sx(x) - size / 2);
        const py = Math.round(this.#sy(y) - size / 2);
        if (power) chips.push([x, y]);
        else spots.push(px, py);
      }
    }
    const drop = Math.max(1, Math.round(T * 0.06));
    for (let i = 0; i < spots.length; i += 2) ctx.fillRect(spots[i], spots[i + 1] + drop, size, size);
    ctx.fillStyle = '#ffd257';
    for (let i = 0; i < spots.length; i += 2) ctx.fillRect(spots[i], spots[i + 1], size, size);
    for (const [x, y] of chips) {
      this.#place({ x: x * UNIT, y: y * UNIT }, () => drawPower(ctx, T * 1.15, this.calm.matches ? 0 : now));
    }
  }

  #bug(scene, b, now) {
    const { ctx, T } = this;
    const at = scene.bugAt(b);
    const me = scene.players.find((p) => p.id === scene.me);
    let mood;
    if (me && me.pow > 0) mood = me.pow < TICK_RATE * 1.5 && Math.floor(now / 120) % 2 ? undefined : 'scared';
    else if (b.k === LURKER) mood = b.d !== NONE || b.z > 0 ? 'angry' : 'asleep';
    const face = b.k === LURKER && b.z > 0 ? b.w : at.face;
    const gait = b.d === NONE ? 0 : now / 45 + b.id;
    this.#place(at, () => {
      ctx.fillStyle = 'rgb(0 0 0 / 0.25)';
      ctx.beginPath();
      ctx.ellipse(0, T * 0.22, T * 0.55, T * 0.4, 0, 0, 7);
      ctx.fill();
      if (b.k === LURKER && b.z > 0) ctx.translate(Math.sin(now / 12) * T * 0.07, 0);
      drawBug(ctx, T * 1.3, b.k, face, gait, mood);
    });
    if (b.k === LURKER && mood === 'asleep') {
      this.#place(at, () => this.#text('z', T * 0.5, -T * (0.6 + 0.15 * Math.sin(now / 300)), T * 0.7, '#fff'));
    }
  }

  #player(scene, p, now, flash) {
    if (p.st !== ALIVE) return;
    const { ctx, T } = this;
    const at = scene.playerAt(p);
    const mine = p.id === scene.me;
    const info = scene.info.get(p.id);
    const moving = p.d !== NONE && p.frz === 0;
    const bite = moving ? Math.abs(Math.sin(now / 75 + p.id)) : 0.15;
    const ending = p.pow < TICK_RATE * 1.5 && flash;
    this.#place(at, () => {
      if (p.pow > 0 && !ending) {
        ctx.fillStyle = 'rgb(255 225 77 / 0.35)';
        ctx.beginPath();
        ctx.arc(0, 0, T * (1.05 + 0.08 * Math.sin(now / 60)), 0, 7);
        ctx.fill();
      }
      ctx.fillStyle = 'rgb(0 0 0 / 0.25)';
      ctx.beginPath();
      ctx.ellipse(0, T * 0.45, T * 0.6, T * 0.3, 0, 0, 7);
      ctx.fill();
      ctx.globalAlpha = p.inv > 0 && flash ? 0.45 : 1;
      const outline = p.pow > 0 && !ending ? '#ffe14d' : mine ? '#fff' : INK;
      drawPlayer(ctx, T * (p.pow > 0 ? 1.2 : 1.05), info.color, at.face, bite, { outline, frozen: p.frz > 0 });
      if (p.frz > 0) {
        ctx.fillStyle = 'rgb(190 235 255 / 0.55)';
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = Math.max(1, T * 0.06);
        ctx.beginPath();
        ctx.roundRect(-T * 0.72, -T * 0.78, T * 1.44, T * 1.5, T * 0.15);
        ctx.fill();
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      if (!mine) {
        this.#text(info.name, 0, -T * 1.0, Math.max(T * 0.5, 11 * this.ratio), '#fff');
      } else if (scene.tick < scene.start + TICK_RATE * 2 || p.inv > 0) {
        const bob = Math.sin(now / 130) * T * 0.12;
        ctx.fillStyle = '#fff';
        ctx.strokeStyle = INK;
        ctx.lineWidth = Math.max(2, T * 0.12);
        ctx.beginPath();
        ctx.moveTo(0, -T * 0.85 + bob);
        ctx.lineTo(-T * 0.45, -T * 1.5 + bob);
        ctx.lineTo(T * 0.45, -T * 1.5 + bob);
        ctx.closePath();
        ctx.stroke();
        ctx.fill();
      }
    });
  }

  #text(text, x, y, size, color, align = 'center') {
    const { ctx } = this;
    ctx.font = `600 ${Math.round(size)}px ${FONT}`;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(2, size * 0.28);
    ctx.strokeStyle = INK;
    ctx.strokeText(text, x, y);
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
  }

  #effects(ms) {
    const { ctx, T } = this;
    this.effects = this.effects.filter((e) => (e.age += ms) < e.life);
    for (const e of this.effects) {
      const t = e.age / e.life;
      const x = this.#sx(e.x);
      const y = this.#sy(e.y);
      if (e.type === 'bit') {
        e.x += (e.vx * ms) / 1000;
        e.y += (e.vy * ms) / 1000;
        const size = e.size * T * (1 - t);
        ctx.fillStyle = e.color;
        ctx.fillRect(x - size / 2, y - size / 2, size, size);
      } else if (e.type === 'ring') {
        // The pulse reaches in taxicab distance, so its edge is a diamond.
        const r = PULSE_RADIUS * T * (1 - (1 - t) ** 3);
        ctx.globalAlpha = 1 - t;
        ctx.strokeStyle = e.color;
        ctx.lineWidth = T * 0.4;
        ctx.beginPath();
        ctx.moveTo(x, y - r);
        ctx.lineTo(x + r, y);
        ctx.lineTo(x, y + r);
        ctx.lineTo(x - r, y);
        ctx.closePath();
        ctx.stroke();
        ctx.globalAlpha = 1;
      } else {
        ctx.globalAlpha = Math.min(1, (1 - t) * 2);
        this.#text(e.text, x, y - t * T * 1.4, T * 0.8, e.color);
        ctx.globalAlpha = 1;
      }
    }
  }

  /** Corrupted memory: noisy blocks swallowing everything below the line. */
  #glitch(scene, now) {
    const { ctx, T } = this;
    const line = this.#sy(scene.glitch / UNIT);
    if (line > this.height + T) return;
    const calm = this.calm.matches;
    const beat = calm ? 0 : Math.floor(now / 90);

    if (!calm && line < this.height) {
      // Tear the picture just above the line.
      for (let i = 0; i < 3; i++) {
        const h = Math.max(2, Math.round(T * 0.22));
        const y = Math.round(line - (hash(beat, i) % 100) / 100 * T * 3.5);
        const dx = ((hash(beat, i, 7) % 100) / 100 - 0.5) * T * 1.4;
        if (y > 0 && y + h < this.height) ctx.drawImage(this.canvas, 0, y, this.width, h, dx, y, this.width, h);
      }
    }

    const cell = T / 2;
    const first = -Math.ceil(this.left / cell);
    const columns = Math.ceil(this.width / cell) + 1;
    ctx.fillStyle = '#17131f';
    ctx.fillRect(0, line + cell, this.width, this.height - line);
    const colors = ['#17131f', '#17131f', '#17131f', '#ff3f6e', '#17131f', '#36e0c2', '#17131f', '#f7f3e8', '#2f2740', '#2f2740'];
    const depth = Math.min(24, Math.ceil((this.height - line) / cell) + 2);
    for (let i = 0; i < columns; i++) {
      const c = first + i;
      const x = this.left + c * cell;
      const tall = hash(c, beat >> 1) % 3; // ragged upper edge
      for (let r = -tall; r < depth; r++) {
        const pick = hash(c >> (hash(r, beat >> 2) % 3), r, beat >> 1);
        const color = colors[pick % colors.length];
        if (r > 1 && color === '#17131f') continue;
        ctx.fillStyle = color;
        ctx.fillRect(x, line + r * cell, cell + 1, cell + 1);
      }
    }
    ctx.fillStyle = '#ff3f6e';
    ctx.fillRect(0, line - Math.max(1, T * 0.05), this.width, Math.max(2, T * 0.1));
  }

  /** Arrows at the screen edge for rivals who are out of view. */
  #pointers(scene) {
    const { ctx, T } = this;
    const pad = T * 1.1;
    for (const p of scene.players) {
      if (p.id === scene.me || p.st !== ALIVE) continue;
      const at = scene.playerAt(p);
      const y = this.#sy(at.y / UNIT);
      const up = y < -T * 0.4;
      if (!up && y < this.height + T * 0.4) continue;
      const x = this.#sx(at.x / UNIT);
      const edge = up ? pad : this.height - pad;
      const dir = up ? -1 : 1;
      ctx.beginPath();
      ctx.moveTo(x, edge + dir * T * 0.55);
      ctx.lineTo(x - T * 0.5, edge - dir * T * 0.2);
      ctx.lineTo(x + T * 0.5, edge - dir * T * 0.2);
      ctx.closePath();
      ctx.lineWidth = Math.max(2, T * 0.16);
      ctx.strokeStyle = INK;
      ctx.stroke();
      ctx.fillStyle = PLAYER_COLORS[scene.info.get(p.id).color].top;
      ctx.fill();
    }
  }
}
