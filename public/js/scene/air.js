// What hangs in the air: specks that drift about, different in every level, and
// the searchlights over the stage.
import { W } from '../../../shared/constants.js';
import { LEVEL_ROWS } from '../../../shared/maze.js';
import { THREE } from './kit.js';
import { LOOKS } from './levels.js';
import { glowMaterial, world } from './material.js';

const MOST = 96;
const TONES = 5;
const MIDDLE = (W - 1) / 2;
const SPACE = [W + 10, 7, 34]; // tiles they are spread over: across, up and along
const FADE = 0.6; // seconds from one level's to the next's
const LAMP_HEIGHT = 12;

export class Air {
  constructor() {
    this.group = new THREE.Group();
    this.calm = matchMedia('(prefers-reduced-motion: reduce)');
    const specks = new THREE.BufferGeometry();
    const many = (n, make) => new THREE.Float32BufferAttribute(Array.from({ length: MOST * n }, make), n);
    specks.setAttribute('position', many(3, Math.random));
    specks.setAttribute('aSeed', many(4, Math.random));
    this.uniforms = {
      uTime: world.uTime,
      uAt: { value: 0 }, // the z they are spread around
      uSpan: { value: new THREE.Vector2() }, // the level they belong to runs from one z to another
      uTones: { value: Array.from({ length: TONES }, () => new THREE.Color()) },
      uTwinkle: { value: 0 },
      uRise: { value: 0 },
      uDrift: { value: 0 },
      uSize: { value: 0 },
      uSquare: { value: 0 },
      uFade: { value: 0 },
      uScale: { value: 1 },
    };
    this.motes = new THREE.Points(specks, new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      transparent: true,
      depthWrite: false,
      vertexShader: /* glsl */`
        attribute vec4 aSeed;
        uniform float uTime, uAt, uTwinkle, uRise, uDrift, uSize, uFade, uScale;
        uniform vec2 uSpan;
        uniform vec3 uTones[${TONES}];
        varying vec4 vTone;
        void main() {
          vec3 space = vec3(${SPACE.map((n) => n.toFixed(1)).join()});
          vec3 p = position * space;
          p.x += ${(MIDDLE - SPACE[0] / 2).toFixed(1)} + sin(uTime * (0.2 + aSeed.y * 0.4) + aSeed.z * 40.0) * uDrift * 2.0;
          p.y = mod(p.y + uTime * uRise * (0.6 + 0.8 * aSeed.x), space.y);
          p.z += cos(uTime * (0.2 + aSeed.x * 0.3) + aSeed.w * 40.0) * uDrift * 2.0;
          p.z = uAt + mod(p.z - uAt, space.z) - space.z * 0.5;
          vec4 seen = viewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * seen;
          float inside = step(p.z, uSpan.x) * step(uSpan.y, p.z) * smoothstep(0.0, 0.7, p.y) * smoothstep(space.y, space.y - 1.5, p.y);
          float glint = mix(1.0, pow(0.5 + 0.5 * sin(uTime * (1.5 + aSeed.y * 3.0) + aSeed.x * 40.0), 3.0), uTwinkle);
          vTone = vec4(uTones[int(aSeed.z * ${TONES}.0)], inside * glint * uFade);
          gl_PointSize = uSize * (0.6 + 0.8 * aSeed.w) * uScale / -seen.z;
        }`,
      fragmentShader: /* glsl */`
        uniform float uSquare;
        varying vec4 vTone;
        void main() {
          float r = length(gl_PointCoord - 0.5) * 2.0;
          float shape = mix(smoothstep(1.0, 0.2, r), 1.0, uSquare);
          gl_FragColor = vec4(vTone.rgb, vTone.a * shape * 0.85);
          if (gl_FragColor.a < 0.01) discard;
          #include <colorspace_fragment>
        }`,
    }));
    this.motes.frustumCulled = false;
    this.motes.renderOrder = 6;

    const cone = new THREE.ConeGeometry(1, 1, 24, 1, true).translate(0, -0.5, 0).rotateX(-Math.PI / 2);
    this.beams = LOOKS.find((look) => look.beams).beams.map((tone) => {
      const mesh = new THREE.Mesh(cone, glowMaterial(/* glsl */`
        uniform vec3 uTone;
        uniform float uPower;
        void main() {
          float soft = pow(abs(dot(normalize(vNormalView), normalize(vToEye))), 2.0);
          float smoke = 0.8 + 0.2 * sin(vSpot.x * 1.7 + vSpot.y * 2.3 + uTime);
          gl_FragColor = vec4(uTone * soft * smoke * (0.06 + 0.5 * vAt.y * vAt.y) * uPower, 1.0);
        }`, { uTone: { value: new THREE.Color(tone) }, uPower: { value: 0 } }));
      mesh.frustumCulled = false;
      mesh.renderOrder = 7;
      this.group.add(mesh);
      return mesh;
    });
    this.group.add(this.motes);
    this.level = -1;
    this.fade = 0;
  }

  /** Follow the camera: `row` is what it looks at, `scale` the pixels to a tile one tile away. */
  update(maze, { row, seconds, time, scale }) {
    const level = maze.levelOf(row);
    if (level !== this.level) {
      this.fade = Math.max(0, this.fade - seconds / FADE);
      if (this.fade === 0) this.#dress(maze, level);
    } else {
      this.fade = Math.min(1, this.fade + seconds / FADE);
    }
    const u = this.uniforms;
    u.uFade.value = this.fade;
    u.uAt.value = -row;
    u.uScale.value = scale;
    this.motes.visible = !this.calm.matches && this.fade > 0;
    this.#sweep(maze, row, time);
  }

  #dress(maze, level) {
    this.level = level;
    const { motes } = LOOKS[maze.levelAt(level * LEVEL_ROWS)];
    const u = this.uniforms;
    u.uSpan.value.set(-level * LEVEL_ROWS + 0.5, -(level + 1) * LEVEL_ROWS + 0.5);
    u.uTones.value.forEach((tone, i) => tone.set(motes.colors[i % motes.colors.length]));
    u.uTwinkle.value = motes.twinkle;
    u.uRise.value = motes.rise;
    u.uDrift.value = motes.drift;
    u.uSize.value = motes.size * 2;
    u.uSquare.value = motes.square ? 1 : 0;
    this.motes.geometry.setDrawRange(0, Math.min(MOST, motes.count));
  }

  /** The searchlights, which the stage's own shading picks up again. */
  #sweep(maze, row, time) {
    const spots = world.uSpots.value;
    const drop = world.uDrop.value;
    this.beams.forEach((beam, i) => {
      const from = { x: i % 2 ? W + 3 : -4, z: -(Math.round(row / 12) * 12 + (i < 2 ? 8 : -5)) };
      const to = {
        x: MIDDLE + 7.5 * Math.sin(time * (0.42 + i * 0.07) + i * 1.9),
        z: -row - 3 + 8 * Math.sin(time * (0.31 + i * 0.05) + i * 2.6),
      };
      const lit = LOOKS[maze.levelAt(Math.max(0, -to.z))].beams && LOOKS[maze.levelAt(Math.max(0, -from.z))].beams;
      const power = lit && !this.calm.matches ? 0.65 + 0.55 * drop : 0;
      const radius = 2.6 + 0.8 * drop;
      spots[i].set(to.x, to.z, radius, power);
      beam.visible = power > 0;
      if (!beam.visible) return;
      beam.position.set(from.x, LAMP_HEIGHT, from.z);
      beam.lookAt(to.x, 0, to.z);
      beam.scale.set(radius, radius, Math.hypot(to.x - from.x, LAMP_HEIGHT, to.z - from.z));
      beam.material.uniforms.uPower.value = power;
    });
  }
}
