// The glitch: a rising sea of corrupted memory, and the walls coming apart
// just ahead of it.
import { W } from '../../../shared/constants.js';
import { THREE } from './kit.js';
import { world } from './material.js';

const STEP = 0.56; // size of a corrupted cell
const COLUMNS = 92;
const ROWS = 24;
const AHEAD = 5; // rows of cells poking up before the front

const NOISE = /* glsl */`
  float roll(vec3 p) {
    p = fract(p * vec3(0.1031, 0.1137, 0.0973));
    p += dot(p, p.yzx + 33.33);
    return fract((p.x + p.y) * p.z);
  }
  vec3 corrupt(float n) {
    if (n < 0.46) return vec3(0.035, 0.012, 0.06);
    if (n < 0.68) return vec3(1.0, 0.05, 0.52);
    if (n < 0.84) return vec3(0.04, 0.75, 1.0);
    if (n < 0.92) return vec3(0.32, 0.02, 0.75);
    if (n < 0.97) return vec3(1.0, 0.95, 1.0);
    return vec3(0.75, 1.0, 0.1);
  }`;

export class Glitch {
  constructor() {
    this.group = new THREE.Group();
    const cells = new THREE.InstancedBufferGeometry();
    const cube = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
    cells.index = cube.index;
    cells.setAttribute('position', cube.attributes.position);
    cells.setAttribute('normal', cube.attributes.normal);
    const where = new Float32Array(COLUMNS * ROWS * 2);
    for (let i = 0; i < COLUMNS * ROWS; i++) where.set([(i % COLUMNS) - COLUMNS / 2, Math.floor(i / COLUMNS)], i * 2);
    cells.setAttribute('aCell', new THREE.InstancedBufferAttribute(where, 2));
    cells.instanceCount = COLUMNS * ROWS;
    const material = new THREE.ShaderMaterial({
      uniforms: world,
      vertexShader: /* glsl */`
        attribute vec2 aCell;
        uniform float uTime;
        uniform float uGlitch;
        varying vec3 vNormalWorld;
        varying vec3 vPart;
        varying float vHue;
        varying float vHeight;
        ${NOISE}
        void main() {
          // Cells stay put in the world while the front sweeps over them.
          float row = floor(uGlitch / ${STEP.toFixed(3)}) + aCell.y - ${AHEAD.toFixed(1)};
          vec2 cell = vec2(aCell.x + ${((W - 1) / 2 / STEP).toFixed(3)}, row);
          float own = roll(vec3(cell, 7.0));
          float beat = floor(uTime * (3.0 + own * 6.0) + own * 20.0);
          float n = roll(vec3(cell, beat));
          float inside = cell.y * ${STEP.toFixed(3)} - uGlitch; // how far behind the front
          float rise = smoothstep(-2.4 + own * 1.8, 0.7, inside);
          float height = rise * (0.42 + 0.75 * n * n + 0.35 * own + 0.12 * sin(uTime * 3.0 + cell.x * 0.7 + cell.y * 0.4));
          height *= 1.0 + 0.9 * step(0.965, n) * step(inside, 4.0);
          float wide = ${STEP.toFixed(3)} * mix(0.55, 1.0, rise);
          vec3 p = position * vec3(wide, max(height, 0.0), wide);
          p.xz += cell * ${STEP.toFixed(3)};
          p.x += (roll(vec3(cell.y, beat, 3.0)) - 0.5) * 1.1 * step(0.93, roll(vec3(cell.y, beat, 9.0)));
          if (rise <= 0.0) p.y = -5.0;
          vNormalWorld = normal;
          vPart = position;
          vHeight = height;
          vHue = roll(vec3(cell, floor(beat * 0.5) + 11.0));
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: /* glsl */`
        uniform float uTime;
        varying vec3 vNormalWorld;
        varying vec3 vPart;
        varying float vHue;
        varying float vHeight;
        ${NOISE}
        void main() {
          vec3 color = corrupt(vHue);
          float light = vNormalWorld.y > 0.5 ? 1.0 : vNormalWorld.z > 0.5 ? 0.5 : 0.32;
          vec2 edge = abs(vNormalWorld.y > 0.5 ? vPart.xz : vec2(vPart.x + vPart.z, vPart.y - 0.5));
          float rim = smoothstep(0.38, 0.5, max(edge.x, edge.y)) * 0.35;
          color = color * light * (0.75 + 0.7 * vHeight) + vec3(0.9, 0.1, 0.6) * rim * light;
          color *= 0.85 + 0.15 * sin(vPart.y * 40.0 + uTime * 30.0);
          gl_FragColor = vec4(color, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.cells = new THREE.Mesh(cells, material);
    this.cells.frustumCulled = false;
    this.group.add(this.cells);

    // Everything further down is already lost.
    this.lost = new THREE.Mesh(
      new THREE.PlaneGeometry(150, 80).rotateX(-Math.PI / 2).translate(0, 0, 40),
      new THREE.ShaderMaterial({
        uniforms: world,
        vertexShader: /* glsl */`
          varying vec2 vFloor;
          void main() {
            vec4 spot = modelMatrix * vec4(position, 1.0);
            vFloor = spot.xz;
            gl_Position = projectionMatrix * viewMatrix * spot;
          }`,
        fragmentShader: /* glsl */`
          uniform float uTime;
          varying vec2 vFloor;
          ${NOISE}
          void main() {
            vec2 cell = floor(vFloor / vec2(1.12, 0.56));
            float line = roll(vec3(cell.y, floor(uTime * 5.0), 2.0));
            cell.x += floor(line * 9.0) * step(0.8, line);
            float n = roll(vec3(cell, floor(uTime * 2.0 + roll(vec3(cell, 1.0)) * 9.0)));
            vec3 color = corrupt(n) * (0.1 + 0.25 * step(0.9, n));
            color += vec3(0.05, 0.0, 0.05);
            gl_FragColor = vec4(color, 1.0);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      }),
    );
    this.group.add(this.lost);
  }

  /** `z` is where the glitch begins. */
  place(z) {
    this.group.visible = z < 1000;
    this.lost.position.set((W - 1) / 2, 0.62, z + (ROWS - AHEAD - 2) * STEP);
  }
}
