// Turns a maze into a circuit board: slabs of twelve rows, each a floor, one
// welded mesh of walls and hardware, and a sheet of printed labels.
import {
  CELL_COLS, PITCH, W,
} from '../../../shared/constants.js';
import { hash, mulberry32 } from '../../../shared/rng.js';
import {
  Kit, Stamper, THREE, glyph, relief,
} from './kit.js';
import {
  LIGHTING, LIT, PLACE, solidMaterial, world,
} from './material.js';
import * as parts from './parts.js';

export const CHUNK = 12;
const ZONE = 72; // rows per colour scheme
const BLEND = 12;
const PI = Math.PI;

const {
  chip, capacitors, capacitorsDark, heatSink, heatSinkBlue, coil, coinCell, fanFrame, resistors, leds, ledCool,
  crystal, switches, jumpers, regulators, transformer, dieMirror, buzzer, platters, keySwitches, keySwitchRed,
  tinyParts, screw, vent, longChip, memoryGreen, memoryBlue, longHeatSink, ribbonPort, canRow,
} = parts;

/** `small` parts take one cell of wall and `long` ones two. Repeats are likelier. */
export const ZONES = [
  {
    name: 'Motherboard', floor: '#14533f', top: '#eadfc3', side: '#a3906a', hi: '#fdf8e8', signal: '#7dffc4',
    small: [chip, chip, capacitors, capacitors, coil, coinCell, resistors, leds, crystal, jumpers, switches, tinyParts, heatSink, fanFrame],
    long: [longChip, longChip, memoryGreen, ribbonPort, canRow],
  },
  {
    name: 'Memory bank', floor: '#6a2136', top: '#b9c8d2', side: '#6f8595', hi: '#eaf3f8', signal: '#ff9fb8',
    small: [chip, chip, tinyParts, tinyParts, resistors, ledCool, crystal, capacitorsDark, jumpers, heatSinkBlue, vent],
    long: [memoryGreen, memoryBlue, memoryGreen, memoryBlue, longChip],
  },
  {
    name: 'Graphics card', floor: '#1c3f86', top: '#f4b78b', side: '#b0683c', hi: '#ffdcc2', signal: '#7fd0ff',
    small: [dieMirror, dieMirror, fanFrame, fanFrame, fanFrame, heatSinkBlue, capacitors, ledCool, tinyParts, chip],
    long: [longHeatSink, longHeatSink, canRow, longChip],
  },
  {
    name: 'Power supply', floor: '#3c342e', top: '#f1c53f', side: '#a77d12', hi: '#ffe48c', signal: '#ffb35c',
    small: [transformer, transformer, coil, coil, regulators, capacitorsDark, capacitorsDark, heatSink, buzzer, resistors, fanFrame, screw],
    long: [canRow, canRow, longHeatSink, ribbonPort],
  },
  {
    name: 'Hard drive', floor: '#0f5a66', top: '#f0a7b4', side: '#a8566a', hi: '#ffd3da', signal: '#86fff2',
    small: [platters, platters, platters, screw, screw, crystal, chip, keySwitches, keySwitchRed, buzzer, ledCool, switches],
    long: [ribbonPort, longHeatSink, longChip, memoryBlue],
  },
];
export const zoneOf = (row) => Math.max(0, Math.floor(row / ZONE));
const zoneAt = (row) => ZONES[zoneOf(row) % ZONES.length];

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

/** Zones melt into each other over their last few rows. */
function colorAt(row, key) {
  const next = ZONES[(zoneOf(row) + 1) % ZONES.length];
  const t = Math.max(0, ((row / ZONE) % 1) * ZONE - (ZONE - BLEND)) / BLEND;
  return mix(rgb(zoneAt(row)[key]), rgb(next[key]), row < 0 ? 0 : t);
}

/* ---- walls ---- */

const FACE = 0.26; // from the middle of a wall tile to where it stops
export const WALL_TOP = 0.565;
const PANEL = 0.185; // how far in from the face the flat top begins
const [FOOT, SIDE, EDGE, RIM, GROOVE, TOP] = [0, 1, 2, 3, 4, 5];
// The moulding, from the floor up and over: distance in, height, colour.
const MOULDING = [
  [[0, 0, FOOT], [0.012, 0.16, SIDE], [0.018, 0.46, SIDE], [0.034, 0.53, EDGE], [0.066, 0.578, EDGE], [0.11, 0.6, RIM], [0.158, 0.6, RIM]],
  [[0.158, 0.6, RIM], [PANEL, WALL_TOP, GROOVE]],
];
const ARC = 5;
const arc = (fn) => Array.from({ length: ARC + 1 }, (_, i) => {
  const a = ((i / ARC) * PI) / 2;
  return fn(Math.cos(a), Math.sin(a));
});
const back = 0.5 - FACE;
// How the edge of a wall runs through a quarter of a tile: [u, v, facing u, facing v],
// and the outline of what is left of the flat top.
const RUNS = {
  across: { path: [[0, FACE, 0, 1], [0.5, FACE, 0, 1]], flat: [[0, 0], [0.5, 0], [0.5, FACE - PANEL], [0, FACE - PANEL]] },
  along: { path: [[FACE, 0, 1, 0], [FACE, 0.5, 1, 0]], flat: [[0, 0], [FACE - PANEL, 0], [FACE - PANEL, 0.5], [0, 0.5]] },
  outer: { path: arc((c, s) => [FACE * c, FACE * s, c, s]), flat: [[0, 0], ...arc((c, s) => [(FACE - PANEL) * c, (FACE - PANEL) * s])] },
  inner: {
    path: arc((c, s) => [0.5 - back * c, 0.5 - back * s, c, s]),
    flat: [[0, 0], [0.5, 0], ...arc((c, s) => [0.5 - (back + PANEL) * s, 0.5 - (back + PANEL) * c]), [0, 0.5]],
  },
  full: { path: [], flat: [[0, 0], [0.5, 0], [0.5, 0.5], [0, 0.5]] },
};

function quarter({ path, flat }, sx, sy) {
  const at = [];
  const normal = [];
  const role = [];
  const index = [];
  const vertex = (u, v, h, nu, nv, up, r) => {
    const length = Math.hypot(nu, nv, up);
    at.push(sx * u, h, -sy * v);
    normal.push((sx * nu) / length, up / length, (-sy * nv) / length);
    role.push(r);
    return role.length - 1;
  };
  const p = (i) => new THREE.Vector3().fromArray(at, i * 3);
  const face = (a, b, c) => {
    const cross = p(b).sub(p(a)).cross(p(c).sub(p(a)));
    if (cross.lengthSq() < 1e-12) return;
    const n = new THREE.Vector3().fromArray(normal, a * 3).add(new THREE.Vector3().fromArray(normal, c * 3));
    if (cross.dot(n) > 0) index.push(a, b, c);
    else index.push(a, c, b);
  };
  for (const strip of MOULDING) {
    // Slope of each piece of the moulding, as [outwards, upwards].
    const slopes = strip.slice(1).map(([o, h], i) => [h - strip[i][1], o - strip[i][0]]);
    const rows = strip.map(([o, h, r], i) => {
      const near = [slopes[i - 1], slopes[i]].filter(Boolean).map(([a, b]) => [a / Math.hypot(a, b), b / Math.hypot(a, b)]);
      const out = near.reduce((sum, s) => sum + s[0], 0);
      const up = near.reduce((sum, s) => sum + s[1], 0);
      return path.map(([u, v, nu, nv]) => vertex(u - nu * o, v - nv * o, h, nu * out, nv * out, up, r));
    });
    for (let i = 1; i < rows.length; i++) {
      for (let j = 1; j < path.length; j++) {
        face(rows[i - 1][j - 1], rows[i - 1][j], rows[i][j]);
        face(rows[i - 1][j - 1], rows[i][j], rows[i][j - 1]);
      }
    }
  }
  const ring = flat.map(([u, v]) => vertex(u, v, WALL_TOP, 0, 0, 1, TOP));
  for (let i = 2; i < ring.length; i++) face(ring[0], ring[i - 1], ring[i]);
  const count = role.length;
  const finish = new Uint8Array(count * 4);
  for (let i = 0; i < count; i++) finish.set([role[i] === TOP ? 150 : 110, 0, 0, 0], i * 4);
  return {
    at: new Float32Array(at), normal: new Float32Array(normal), role, finish, tint: null, index: new Uint16Array(index),
  };
}

let quarters = null;
function loadQuarters() {
  quarters ??= Object.fromEntries(Object.entries(RUNS).map(([name, run]) => [
    name, [[1, 1], [-1, 1], [1, -1], [-1, -1]].map(([sx, sy]) => quarter(run, sx, sy)),
  ]));
  return quarters;
}
const CORNERS = [[1, 1], [-1, 1], [1, -1], [-1, -1]];

const numeral = [];
function digit(n) {
  numeral[n] ??= new Kit().add(relief(glyph(String(n)), 0.46, 0.05), '#6b5a3e', { rough: 0.5 }).model();
  return numeral[n];
}

const slab = (() => {
  let model = null;
  // One side of the casing for one chunk, with grooves where the panels meet.
  return () => {
    if (model) return model;
    const k = new Kit();
    const plate = new THREE.PlaneGeometry(1, CHUNK).rotateX(-PI / 2);
    k.add(plate, '#ffffff', { at: [0, WALL_TOP, 0], size: [40, 1, 1], rough: 0.58 });
    model = k.model();
    return model;
  };
})();

/* ---- printed labels ---- */

const LABELS = [
  'MUNCH-8', 'BYTE ME', 'NOM 6502', '64K OK', 'DO NOT EAT', 'MADE OF SAND', 'SN74LS256', 'CTRL-Z ME',
  '404 CHIP', 'WARRANTY VOID', 'IT WORKS*', 'NOT A CHIP', 'TURBO', 'BIOS ROM', '1.21 GW', 'HOT! HOT!',
  'SOUND(ISH)', 'VRAM 2MB', '4.77 MHZ', 'FAN CLUB', '0xBEEF', 'NO STEP', 'UP IS GOOD', 'GLITCH INSIDE',
  'RIP FLOPPY', 'PAT. PENDING', 'NULL ISLAND', 'BIT BUCKET', 'OFF BY ONE', 'KEEP DRY', 'SEGFAULT', 'HELLO WORLD',
];
const LABEL_COLUMNS = 4;
const LABEL_ROWS = 8;

function labelSheet() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const g = canvas.getContext('2d');
  g.font = 'bold 36px ui-monospace, Menlo, Consolas, monospace';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = '#fff';
  LABELS.forEach((text, i) => {
    g.fillText(text, 128 + 256 * (i % LABEL_COLUMNS), 33 + 64 * Math.floor(i / LABEL_COLUMNS), 240);
  });
  const texture = new THREE.CanvasTexture(canvas);
  texture.anisotropy = 4;
  return texture;
}

/* ---- the floor ---- */

const GRID = 72; // steps across the pattern, which repeats every CHUNK tiles

/** Copper traces, pads and print, as masks that any zone can colour in. */
function circuitry() {
  const size = 1024;
  const step = size / GRID;
  const sheet = () => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const g = canvas.getContext('2d');
    g.fillStyle = '#000';
    g.fillRect(0, 0, size, size);
    g.lineJoin = g.lineCap = 'round';
    return [canvas, g];
  };
  const [marks, g] = sheet();
  const [flow, f] = sheet();
  g.globalCompositeOperation = 'lighter';
  f.lineCap = 'butt';
  /** Paint at every offset, so that the pattern repeats without a seam. */
  const everywhere = (ctx, paint) => {
    for (const dx of [-size, 0, size]) {
      for (const dy of [-size, 0, size]) {
        ctx.save();
        ctx.translate(dx, dy);
        paint();
        ctx.restore();
      }
    }
  };
  const random = mulberry32(256);
  const pick = (n) => Math.floor(random() * n);
  const used = new Uint8Array(GRID * GRID);
  const wrap = (n) => ((n % GRID) + GRID) % GRID;
  const cell = (x, y) => wrap(y) * GRID + wrap(x);
  const WAYS = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];

  const vias = [];
  for (let n = 0; n < 150; n++) {
    let way = pick(4) * 2;
    let x = pick(GRID);
    let y = pick(GRID);
    if (used[cell(x, y)]) continue;
    const points = [[x, y]];
    walk: for (let leg = 2 + pick(4); leg > 0; leg--) {
      for (let i = 3 + pick(way % 2 ? 5 : 13); i > 0; i--) {
        const [dx, dy] = WAYS[way];
        if (used[cell(x + dx, y + dy)] || (dx && dy && used[cell(x + dx, y)] && used[cell(x, y + dy)])) break walk;
        x += dx;
        y += dy;
        points.push([x, y]);
      }
      way = (way + (random() < 0.5 ? 1 : 7)) % 8;
    }
    if (points.length < 7) continue;
    for (const [px, py] of points) {
      used[cell(px, py)] = 1;
      used[cell(px + 1, py)] = 1;
      used[cell(px, py + 1)] = 1;
    }
    everywhere(g, () => {
      g.strokeStyle = '#f00';
      g.lineWidth = n % 5 ? 5 : 9;
      g.beginPath();
      for (const [px, py] of points) g.lineTo(px * step, py * step);
      g.stroke();
    });
    const offset = random();
    everywhere(f, () => {
      f.lineWidth = 12;
      for (let i = 1; i < points.length; i++) {
        const v = Math.floor((((i / 40 + offset) % 1) + 1) * 255) % 256;
        f.strokeStyle = `rgb(${v} ${v} ${v})`;
        f.beginPath();
        f.moveTo(points[i - 1][0] * step, points[i - 1][1] * step);
        f.lineTo(points[i][0] * step, points[i][1] * step);
        f.stroke();
      }
    });
    vias.push(points[0], points.at(-1));
  }
  for (const [x, y] of vias) {
    everywhere(g, () => {
      g.strokeStyle = '#0f0';
      g.lineWidth = 5;
      g.beginPath();
      g.arc(x * step, y * step, 6.5, 0, 7);
      g.stroke();
    });
  }
  // Rows of solder pads with a printed outline and a part number.
  g.font = 'bold 15px ui-monospace, Menlo, Consolas, monospace';
  for (let n = 0; n < 26; n++) {
    const x = pick(GRID - 10) * step;
    const y = pick(GRID - 10) * step;
    const count = 2 + pick(5);
    g.fillStyle = '#0f0';
    for (let i = 0; i < count; i++) {
      g.fillRect(x + i * 15, y, 8, 14);
      g.fillRect(x + i * 15, y + 34, 8, 14);
    }
    g.strokeStyle = g.fillStyle = '#00b';
    g.lineWidth = 2.5;
    g.strokeRect(x - 8, y - 8, count * 15 + 9, 64);
    g.fillText(`${'RCUQDL'[pick(6)]}${1 + pick(99)}`, x - 6, y + 74);
  }
  g.font = 'bold 30px ui-monospace, Menlo, Consolas, monospace';
  g.fillStyle = '#00a';
  g.fillText('OVERRUN REV 2.56', 90, 300);
  g.fillText('▲ THIS WAY UP', 640, 860);

  const texture = (canvas, crisp) => {
    const t = new THREE.CanvasTexture(canvas);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = THREE.NoColorSpace;
    if (crisp) {
      t.minFilter = t.magFilter = THREE.NearestFilter;
      t.generateMipmaps = false;
    } else {
      t.anisotropy = 8;
    }
    return t;
  };
  return [texture(marks, false), texture(flow, true)];
}

function sheetMaterial(uniforms, options, vertex, fragment) {
  const material = new THREE.MeshStandardMaterial(options);
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, world, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec4 aTint;
        varying vec4 vTint;
        varying vec2 vAt;
        varying vec3 vSpot;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vTint = vec4(pow(aTint.rgb, vec3(2.2)), aTint.a);
        ${vertex}`)
      .replace('#include <project_vertex>', PLACE);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        ${LIGHTING}
        ${Object.entries(uniforms).map(([u, { value }]) => `uniform ${value.isTexture ? 'sampler2D' : value.isColor ? 'vec3' : 'float'} ${u};`).join('\n')}
        varying vec4 vTint;
        varying vec2 vAt;`)
      .replace('#include <color_fragment>', fragment.color)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = ${fragment.rough};`)
      .replace('#include <metalnessmap_fragment>', `float metalnessFactor = ${fragment.metal};`)
      .replace('#include <emissivemap_fragment>', fragment.glow ?? '')
      .replace('vec3 outgoingLight = totalDiffuse + totalSpecular + totalEmissiveRadiance;', LIT);
  };
  material.customProgramCacheKey = () => fragment.color;
  return material;
}

/* ---- the board ---- */

export class Board {
  constructor(anisotropy = 4) {
    const [marks, flow] = circuitry();
    marks.anisotropy = anisotropy;
    this.group = new THREE.Group();
    this.chunks = new Map();
    this.columns = 0; // of big props on either side
    this.stamper = new Stamper(60000, 60000);
    this.walls = solidMaterial();
    this.signal = { value: new THREE.Color(ZONES[0].signal) };
    this.flow = { value: 0 };
    this.floor = sheetMaterial(
      { uMarks: { value: marks }, uFlow: { value: flow }, uSignal: this.signal, uRun: this.flow },
      {},
      'vAt = uv;',
      {
        color: /* glsl */`
          vec3 mark = texture2D(uMarks, vAt).rgb;
          vec3 ground = mix(vTint.rgb, vTint.rgb * 1.75 + 0.006, mark.r);
          ground = mix(ground, vec3(0.40, 0.27, 0.09) * vTint.a, mark.g);
          diffuseColor.rgb = mix(ground, vec3(0.62, 0.66, 0.62) * vTint.a, mark.b * 0.5);`,
        rough: 'mix(0.62, 0.36, max(mark.r, mark.g))',
        metal: 'mark.g * 0.85',
        glow: /* glsl */`
          float along = fract(texture2D(uFlow, vAt).r - uRun);
          totalEmissiveRadiance += uSignal * smoothstep(0.9, 1.0, along) * mark.r * 0.9;`,
      },
    );
    this.labels = sheetMaterial(
      { uSheet: { value: labelSheet() } },
      { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 },
      'vAt = uv;',
      {
        color: 'diffuseColor = vec4(vTint.rgb, texture2D(uSheet, vAt).a * vTint.a);',
        rough: '0.6',
        metal: '0.0',
      },
    );
    this.blades = new THREE.InstancedMesh(new THREE.BufferGeometry(), this.walls, 48);
    this.blades.frustumCulled = false;
    this.group.add(this.blades);
    this.matrix = new THREE.Matrix4();
    this.spin = new THREE.Matrix4();
  }

  clear() {
    for (const chunk of this.chunks.values()) this.#drop(chunk);
    this.chunks.clear();
  }

  #drop({ meshes }) {
    for (const mesh of meshes) {
      this.group.remove(mesh);
      mesh.geometry.dispose();
    }
  }

  /**
   * Keep the slabs between two rows built. One new slab per frame is plenty
   * while climbing; `now` builds everything in sight at once.
   */
  show(maze, low, high, { columns, now = false }) {
    if (columns !== this.columns || maze !== this.maze) {
      this.clear();
      this.columns = columns;
      this.maze = maze;
      now = true;
    }
    const first = Math.max(-3, Math.floor(low / CHUNK));
    const last = Math.floor(high / CHUNK);
    for (const [i, chunk] of this.chunks) {
      if (i >= first - 1 && i <= last + 2) continue;
      this.#drop(chunk);
      this.chunks.delete(i);
    }
    for (let i = first; i <= last + 1; i++) {
      if (this.chunks.has(i) || (now && i > last)) continue;
      this.chunks.set(i, this.#build(maze, i));
      if (!now && i > first) break;
    }
  }

  /** `racing` when the computer is overclocked. */
  animate(time, seconds, row, racing) {
    this.signal.value.set(racing ? '#ffd9a0' : zoneAt(row).signal);
    this.flow.value = (this.flow.value + seconds * (racing ? 1.1 : 0.22)) % 1;
    if (!this.blades.geometry.index) this.blades.geometry = this.#model(parts.fanBlades);
    let n = 0;
    for (const { fans } of this.chunks.values()) {
      for (const [x, y, z, size, speed] of fans) {
        if (n === 48) break;
        this.matrix.makeTranslation(x, y, z);
        this.matrix.multiply(this.spin.makeRotationY(-time * speed)).scale({ x: size, y: size, z: size });
        this.blades.setMatrixAt(n++, this.matrix);
      }
    }
    this.blades.count = n;
    this.blades.instanceMatrix.needsUpdate = true;
  }

  #model(part) {
    const s = new Stamper(4000, 4000);
    s.stamp(part(), 0, 0, 0);
    return s.geometry();
  }

  #build(maze, index) {
    const y0 = index * CHUNK;
    if (y0 >= 0) maze.ensure(y0 + CHUNK + 1);
    const open = (x, y) => (x < 0 || x >= W
      ? x >= -1 && x <= W && y >= 0 && maze.isTunnel(y)
      : y >= 0 && maze.isOpen(x, y));
    this.stamper.clear();
    this.fans = [];
    this.prints = [];
    this.#walls(open, y0);
    this.#casing(maze, y0);
    if (y0 >= 0) this.#hardware(maze, y0);

    const solid = new THREE.Mesh(this.stamper.geometry(), this.walls);
    solid.castShadow = solid.receiveShadow = true;
    const floor = new THREE.Mesh(this.#ground(open, y0), this.floor);
    floor.receiveShadow = true;
    const meshes = [solid, floor];
    if (this.prints.length) {
      const labels = new THREE.Mesh(this.#printed(), this.labels);
      labels.renderOrder = 1;
      meshes.push(labels);
    }
    for (const mesh of meshes) {
      mesh.matrixAutoUpdate = false;
      this.group.add(mesh);
    }
    return { meshes, fans: this.fans };
  }

  #walls(open, y0) {
    const shapes = loadQuarters();
    for (let y = y0; y < y0 + CHUNK; y++) {
      const [top, side, hi] = ['top', 'side', 'hi'].map((key) => colorAt(y, key));
      const colors = [];
      colors[FOOT] = mix(side, [0, 0, 0], 0.45);
      colors[SIDE] = mix(side, top, 0.45);
      colors[EDGE] = mix(top, hi, 0.6);
      colors[RIM] = mix(top, hi, 0.75);
      colors[GROOVE] = side;
      colors[TOP] = top;
      for (let x = -2; x <= W + 1; x++) {
        if (open(x, y)) continue;
        CORNERS.forEach(([sx, sy], corner) => {
          const h = !open(x + sx, y);
          const v = !open(x, y + sy);
          const kind = h && v ? (open(x + sx, y + sy) ? 'inner' : 'full') : h ? 'across' : v ? 'along' : 'outer';
          const shape = shapes[kind][corner];
          this.stamper.stamp(shape, x, 0, -y, 0, 1, (i, tint, o) => {
            const c = colors[shape.role[i]];
            tint[o] = c[0];
            tint[o + 1] = c[1];
            tint[o + 2] = c[2];
            tint[o + 3] = 0;
          });
        });
      }
    }
  }

  /** The computer's case, stretching away on both sides of the maze. */
  #casing(maze, y0) {
    const middle = -(y0 + CHUNK / 2 - 0.5);
    const plate = slab();
    const near = colorAt(y0, 'top');
    const far = colorAt(y0 + CHUNK, 'top');
    const shade = (i, tint, o) => {
      const c = plate.at[i * 3 + 2] > 0 ? near : far;
      const dim = 0.86;
      tint.set([c[0] * dim, c[1] * dim, c[2] * dim, 0], o);
    };
    for (const x of [-22.5, W + 21.5]) this.stamper.stamp(plate, x, 0, middle, 0, 1, shade);

    const seed = maze.seed;
    for (let y = Math.max(y0, 1); y < y0 + CHUNK; y++) {
      if (maze.isTunnel(y)) {
        this.stamper.stamp(parts.portal(), -1.02, 0, -y, PI / 2);
        this.stamper.stamp(parts.portal(), W + 0.02, 0, -y, -PI / 2);
      } else if (y % 10 === 0) {
        [...String(y)].forEach((n, i, all) => {
          this.stamper.stamp(digit(n), -1.62 + (i - (all.length - 1) / 2) * 0.42, WALL_TOP, -y);
          this.stamper.stamp(digit(n), W + 0.62 + (i - (all.length - 1) / 2) * 0.42, WALL_TOP, -y);
        });
      }
    }

    const big = [
      parts.floppies, parts.discs, parts.bigFan, parts.speaker, parts.processor, parts.bigCans, parts.bigSink,
      parts.mouse, parts.arrowKeys, parts.bigFan, parts.processor,
    ];
    for (const side of [-1, 1]) {
      for (let column = 0; column < this.columns; column++) {
        const x = (side < 0 ? -2.6 : W + 1.6) + side * (2.6 + column * 5.4);
        const roll = hash(seed, side + 2, column, index9(y0));
        if (roll % 5 === 0) {
          this.stamper.stamp(parts.cables(), x, WALL_TOP, middle);
          continue;
        }
        for (const half of [0, 1]) {
          const pick = hash(roll, half);
          const make = big[pick % big.length];
          const z = -(y0 + 2.5 + half * 6);
          const turn = [parts.bigFan, parts.processor, parts.bigSink, parts.arrowKeys].includes(make) ? 0 : ((pick >>> 8) % 100) / 160 - 0.3;
          this.stamper.stamp(make(), x, WALL_TOP, z, turn);
          if (make === parts.bigFan) this.fans.push([x, WALL_TOP + 0.52, z, 3.7, 5]);
          if (make === parts.processor) this.#print(pick >>> 5, x, WALL_TOP + 0.415, z, 2.1, '#5b626d', 0);
        }
      }
    }
  }

  /** Decorate the walls: long parts where two cells join, small ones elsewhere. */
  #hardware(maze, y0) {
    const { seed } = maze;
    const same = (c, r, c2, r2) => c2 < CELL_COLS && maze.pieceAt(c, r) === maze.pieceAt(c2, r2);
    const wish = (c, r) => (c < 0 || c >= CELL_COLS || r < 0 ? 0 : hash(seed, c, r, 77) % 5); // 1 right, 2 up
    const takenFromLeft = (c, r) => wish(c - 1, r) === 1 && same(c - 1, r, c, r);
    const takenFromBelow = (c, r) => wish(c, r - 1) === 2 && same(c, r - 1, c, r) && !takenFromLeft(c, r);
    const free = (c, r) => ![1, 2].includes(wish(c, r));

    for (let r = y0 / PITCH; r < (y0 + CHUNK) / PITCH; r++) {
      const zone = zoneAt(r * PITCH + 2);
      for (let c = 0; c < CELL_COLS; c++) {
        const x = c * PITCH + 1.5;
        const z = -(r * PITCH + 1.5);
        const roll = hash(seed, c, r, 5);
        const [a, b] = [roll % 97, (roll >>> 9) % 101];
        const right = wish(c, r) === 1 && same(c, r, c + 1, r) && free(c + 1, r);
        const up = wish(c, r) === 2 && same(c, r, c, r + 1) && free(c, r + 1) && !takenFromLeft(c, r + 1);
        if (right || up) {
          const make = zone.long[a % zone.long.length];
          const [px, pz] = right ? [x + 1.5, z] : [x, z - 1.5];
          this.stamper.stamp(make(), px, WALL_TOP, pz, right ? 0 : PI / 2);
          if (make === longChip) this.#print(b, px, WALL_TOP + 0.296, pz, 1.9, '#b9b3c4', right ? 0 : PI / 2);
          continue;
        }
        if (free(c, r) && (takenFromLeft(c, r) || takenFromBelow(c, r))) continue;
        if (a % 9 === 0) {
          if (b % 2) this.#print(a + b, x, WALL_TOP + 0.004, z, 1.25, '#6b5a3e', 0);
          else this.stamper.stamp(vent(), x, WALL_TOP, z);
          continue;
        }
        const make = zone.small[a % zone.small.length];
        const upright = make === chip || make === fanFrame || make === coinCell;
        this.stamper.stamp(make(), x, WALL_TOP, z, upright ? 0 : (b % 4) * (PI / 2));
        if (make === chip) this.#print(b, x, WALL_TOP + 0.176, z, 0.72, '#b9b3c4', 0);
        if (make === fanFrame) this.fans.push([x, WALL_TOP + 0.01, z, 1, 9 + (b % 5)]);
      }
    }
  }

  #print(n, x, y, z, width, color, yaw) {
    this.prints.push([n % LABELS.length, x, y, z, width, rgb(color), yaw]);
  }

  #printed() {
    const at = [];
    const uv = [];
    const tint = [];
    const index = [];
    this.prints.forEach(([n, x, y, z, width, color, yaw], i) => {
      const u = (n % LABEL_COLUMNS) / LABEL_COLUMNS;
      const v = 1 - (Math.floor(n / LABEL_COLUMNS) + 1) / LABEL_ROWS;
      for (const [cx, cy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const px = (cx * width) / 2;
        const pz = (-cy * width) / 8;
        at.push(x + px * Math.cos(yaw) + pz * Math.sin(yaw), y, z - px * Math.sin(yaw) + pz * Math.cos(yaw));
        uv.push(u + (cx > 0 ? 1 / LABEL_COLUMNS : 0), v + (cy > 0 ? 1 / LABEL_ROWS : 0));
        tint.push(...color, 235);
      }
      index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
    });
    return sheetGeometry(at, uv, tint, index);
  }

  /** The circuit board, darker where it meets a wall. */
  #ground(open, y0) {
    const at = [];
    const uv = [];
    const tint = [];
    const index = [];
    const left = -3;
    const columns = (W + 4) * 2 + 1;
    const solid = (x, y) => (open(Math.round(x), Math.round(y)) ? 0 : 1);
    for (let j = 0; j <= CHUNK * 2; j++) {
      const y = y0 - 0.5 + j / 2;
      const color = colorAt(Math.max(0, y), 'floor');
      for (let i = 0; i < columns; i++) {
        const x = left + i / 2;
        const walls = solid(x - 0.35, y - 0.35) + solid(x + 0.35, y - 0.35) + solid(x - 0.35, y + 0.35) + solid(x + 0.35, y + 0.35);
        const light = 1 - walls * 0.14;
        at.push(x, 0, -y);
        uv.push(x / CHUNK, y / CHUNK);
        tint.push(color[0] * light, color[1] * light, color[2] * light, 255 * light);
        if (i && j) {
          const k = j * columns + i;
          index.push(k - columns - 1, k - columns, k, k - columns - 1, k, k - 1);
        }
      }
    }
    return sheetGeometry(at, uv, tint, index);
  }
}

const index9 = (y0) => y0 / CHUNK + 9;

function sheetGeometry(at, uv, tint, index) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(at.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('aTint', new THREE.Uint8BufferAttribute(tint, 4, true));
  g.setIndex(index);
  return g;
}
