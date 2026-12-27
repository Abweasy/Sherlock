// Floors, and what is printed on things.
import { mulberry32 } from '../../../shared/rng.js';
import { THREE } from './kit.js';
import {
  LIGHTING, LIT, NOISE, PLACE, world,
} from './material.js';

/* ---- printed labels ---- */

export const LABELS = [
  'MUNCH-8', 'BYTE ME', 'NOM 6502', '64K OK', 'DO NOT EAT', 'MADE OF SAND', 'SN74LS256', 'CTRL-Z ME',
  '404 CHIP', 'WARRANTY VOID', 'IT WORKS*', 'NOT A CHIP', 'TURBO', 'BIOS ROM', '1.21 GW', 'HOT! HOT!',
  'SOUND(ISH)', 'VRAM 2MB', '4.77 MHZ', 'FAN CLUB', '0xBEEF', 'NO STEP', 'UP IS GOOD', 'GLITCH INSIDE',
  'RIP FLOPPY', 'PAT. PENDING', 'NULL ISLAND', 'BIT BUCKET', 'OFF BY ONE', 'KEEP DRY', 'SEGFAULT', 'HELLO WORLD',
];
export const LABEL_COLUMNS = 4;
export const LABEL_ROWS = 8;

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

/** Copper traces, pads and print, as masks to colour in. */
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

/** Something flat, with a picture or a pattern on it. */
function sheetMaterial(uniforms, options, {
  color, rough, metal, glow = '', noise = false,
}) {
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
        vAt = uv;`)
      .replace('#include <project_vertex>', PLACE);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        ${LIGHTING}
        ${noise ? NOISE : ''}
        ${Object.entries(uniforms).map(([u, { value }]) => `uniform ${value.isTexture ? 'sampler2D' : value.isColor ? 'vec3' : 'float'} ${u};`).join('\n')}
        varying vec4 vTint;
        varying vec2 vAt;`)
      .replace('#include <color_fragment>', color)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = ${rough};`)
      .replace('#include <metalnessmap_fragment>', `float metalnessFactor = ${metal};`)
      .replace('#include <emissivemap_fragment>', glow)
      .replace('vec3 outgoingLight = totalDiffuse + totalSpecular + totalEmissiveRadiance;', LIT);
  };
  material.customProgramCacheKey = () => color + glow;
  return material;
}

/** The floor of the Motherboard: `signal` runs along the traces, `run` says how far. */
export function circuitFloor(anisotropy, signal, run) {
  const [marks, flow] = circuitry();
  marks.anisotropy = anisotropy;
  return sheetMaterial({ uMarks: { value: marks }, uFlow: { value: flow }, uSignal: signal, uRun: run }, {}, {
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
  });
}

/** Any other floor, from the shading in levels.js. */
export function patternFloor({
  color = '', rough = '0.6', metal = '0.0', lit = '',
}) {
  return sheetMaterial({}, {}, {
    noise: true,
    color: /* glsl */`
      vec3 at = vSpot;
      vec3 ground = vTint.rgb;
      vec3 lit = vec3(0.0);
      float edge = clamp((1.0 - vTint.a) / 0.4, 0.0, 1.0);
      { ${color} }
      { ${lit} }
      diffuseColor.rgb = ground;`,
    rough,
    metal,
    glow: 'totalEmissiveRadiance += lit;',
  });
}

/** Part names and jokes, printed on chips. */
export const labelMaterial = () => sheetMaterial(
  { uSheet: { value: labelSheet() } },
  { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 },
  { color: 'diffuseColor = vec4(vTint.rgb, texture2D(uSheet, vAt).a * vTint.a);', rough: '0.6', metal: '0.0' },
);

export function sheetGeometry(at, uv, tint, index) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(at.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('aTint', new THREE.Uint8BufferAttribute(tint, 4, true));
  g.setIndex(index);
  return g;
}
