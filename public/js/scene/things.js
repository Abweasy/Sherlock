// What people leave behind them: traps, holograms, black holes, lit crates and
// walls of light.
import {
  DECOY, FUSE, FUSE_TICKS, HOLE, HOLE_REACH, HOLE_TICKS, TRAP, UNIT, W,
} from '../../../shared/constants.js';
import { BANG_REACH } from '../../../shared/things.js';
import { colorsOf } from '../palette.js';
import * as cast from './cast.js';
import * as people from './characters.js';
import { Crowd } from './crowd.js';
import { THREE } from './kit.js';
import { glowMaterial, solidMaterial } from './material.js';

const PI = Math.PI;
const EMBERS = 400; // posts and rails of light
const WALL = [0.1, 0.46]; // how thick and how high

const holo = () => glowMaterial(/* glsl */`
  uniform vec3 uTone;
  void main() {
    vec3 n = normalize(vNormalView);
    float rim = pow(1.0 - abs(dot(n, normalize(vToEye))), 1.5);
    float lines = 0.55 + 0.45 * step(0.4, fract(vSpot.y * 13.0 - uTime * 1.5));
    float flicker = 0.8 + 0.2 * step(0.12, fract(uTime * 3.1 + sin(uTime * 7.0)));
    float day = 0.35 + 0.4 * max(0.0, n.y);
    gl_FragColor = vec4(mix(uTone, vec3(0.45, 0.95, 1.0), 0.45) * (rim * 1.1 + day) * lines * flicker, 1.0);
  }`, { uTone: { value: new THREE.Color() } });

/** Somebody's double, made of light. */
class Hologram {
  constructor(parent) {
    const look = holo();
    this.tone = look.uniforms.uTone.value;
    this.root = new THREE.Group();
    this.head = new THREE.Group();
    this.head.position.set(0, people.HINGE.y, people.HINGE.z);
    this.parts = { jaw: new THREE.Mesh(undefined, look), head: new THREE.Mesh(undefined, look), eyes: new THREE.Mesh(undefined, look) };
    this.parts.head.position.z = this.parts.eyes.position.z = -people.HINGE.z;
    this.head.add(this.parts.head, this.parts.eyes);
    this.root.add(this.parts.jaw, this.head);
    this.root.visible = false;
    parent.add(this.root);
  }

  show({ ch = 0, color = 0, name = '?' }, x, y, time, left) {
    this.parts.jaw.geometry = people.jaw(ch, color);
    this.parts.head.geometry = people.head(ch, color, [...name][0] ?? '?', true);
    this.parts.eyes.geometry = people.eyes(ch, 'open');
    this.tone.set(colorsOf(color).top);
    this.root.visible = true;
    this.root.position.set(x, 0.08 + 0.05 * Math.sin(time * 3), -y);
    this.root.rotation.y = PI + Math.sin(time * 1.7) * 0.9;
    this.root.scale.setScalar(1.05 + (left < 45 ? 0.12 * Math.sin(left * 0.9) : 0));
    this.head.rotation.x = -0.35 - 0.3 * Math.sin(time * 9);
  }
}

/** Light bending round a hole in the floor. `uLeft` runs from 1 to 0. */
const whirl = () => glowMaterial(/* glsl */`
  uniform float uLeft;
  uniform vec3 uTone;
  void main() {
    vec2 p = (vAt - 0.5) * 2.0;
    float r = length(p);
    float open = smoothstep(0.0, 0.12, uLeft) * smoothstep(1.0, 0.9, uLeft);
    float hole = 0.17 * open;
    float spin = atan(p.y, p.x) + uTime * 5.0 - 1.7 / max(r, 0.08);
    float arms = 0.5 + 0.5 * sin(spin * 3.0);
    float disc = smoothstep(hole, hole + 0.03, r) * pow(max(0.0, 1.0 - r), 2.2);
    float rim = smoothstep(hole - 0.02, hole + 0.01, r) * smoothstep(hole + 0.09, hole + 0.02, r);
    vec3 color = mix(uTone, vec3(1.0, 0.75, 0.45), pow(max(0.0, 1.0 - r), 3.0));
    float shade = smoothstep(hole + 0.02, hole - 0.01, r);
    gl_FragColor = vec4((color * disc * (0.35 + arms * 1.1) + vec3(1.0, 0.9, 0.75) * rim * 1.6) * open, shade * open);
  }`, { uLeft: { value: 1 }, uTone: { value: new THREE.Color() } }, {
  // Black in the middle, but light added everywhere else.
  blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, premultipliedAlpha: true,
});

/** The ground that a bang will cover; distances go round corners, so it is a diamond. */
const danger = () => glowMaterial(/* glsl */`
  uniform float uLeft;
  void main() {
    vec2 p = abs(vAt - 0.5) * 2.0;
    float r = p.x + p.y;
    float edge = smoothstep(0.93, 0.96, r) * step(r, 1.0);
    float fill = step(r, 1.0 - uLeft) * 0.35;
    float hatch = step(0.5, fract((vAt.x + vAt.y) * 9.0 - uTime)) * step(r, 1.0) * 0.12;
    gl_FragColor = vec4(vec3(1.0, 0.2, 0.08) * (edge * 1.3 + fill + hatch), 1.0);
  }`, { uLeft: { value: 1 } });

const flat = () => new THREE.PlaneGeometry(2, 2).rotateX(-PI / 2);

export class Things {
  constructor() {
    this.group = new THREE.Group();
    const lively = solidMaterial({ lively: true });
    this.traps = new Crowd(this.group, cast.trap(), lively, 24);
    this.crates = new Crowd(this.group, cast.crate(), lively, 12);
    this.rings = new THREE.InstancedMesh(new THREE.RingGeometry(0.42, 0.5, 28).rotateX(-PI / 2), new THREE.MeshBasicMaterial(), 24);
    this.rings.setColorAt(0, new THREE.Color());
    this.rings.frustumCulled = false;
    const wall = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
    this.light = new THREE.InstancedMesh(wall, glowMaterial(/* glsl */`
      void main() {
        float top = smoothstep(0.7, 1.0, vAt.y);
        float hum = 0.85 + 0.15 * sin(uTime * 9.0 + vSpot.x * 3.0 + vSpot.z * 3.0);
        gl_FragColor = vec4((vInk * (0.4 + 0.5 * vAt.y) + vec3(1.0) * top * 0.7) * hum, 1.0);
      }`, {}, { side: THREE.DoubleSide }), EMBERS);
    this.light.setColorAt(0, new THREE.Color());
    this.light.frustumCulled = false;
    this.light.renderOrder = 3;
    this.group.add(this.rings, this.light);
    this.doubles = Array.from({ length: 4 }, () => new Hologram(this.group));
    const sheets = (n, material, y, order) => Array.from({ length: n }, () => {
      const mesh = new THREE.Mesh(flat(), material());
      mesh.position.y = y;
      mesh.renderOrder = order;
      mesh.visible = false;
      this.group.add(mesh);
      return mesh;
    });
    this.holes = sheets(4, whirl, 0.64, 2); // floats over the walls, which it bends too
    this.dangers = sheets(6, danger, 0.62, 2);
    this.pose = new THREE.Object3D();
    this.color = new THREE.Color();
  }

  #matrix(x, height, y, yaw = 0, sx = 1, sy = sx, sz = sx) {
    this.pose.position.set(x, height, -y);
    this.pose.rotation.set(0, yaw, 0);
    this.pose.scale.set(sx, sy, sz);
    this.pose.updateMatrix();
    return this.pose.matrix;
  }

  update(scene, { time, low, high }) {
    const colorOf = (id) => colorsOf(scene.info.get(id)?.color ?? 0).top;
    let rings = 0;
    let doubles = 0;
    let holes = 0;
    let dangers = 0;
    for (const t of scene.things) {
      const [x, y] = [t.x / UNIT, t.y / UNIT];
      if (y < low - 5 || y > high + 5) continue;
      if (t.k === TRAP && rings < 24) {
        this.traps.add(this.#matrix(x, 0, y, time * 0.6), 0, 0, 0.5 + 0.5 * Math.sin(time * 7));
        this.rings.setColorAt(rings, this.color.set(colorOf(t.by)));
        this.rings.setMatrixAt(rings++, this.#matrix(x, 0.03, y, 0, 1 + 0.12 * Math.sin(time * 6)));
      } else if (t.k === DECOY && doubles < this.doubles.length) {
        this.doubles[doubles++].show(scene.info.get(t.by) ?? {}, x, y, time, t.t);
      } else if (t.k === HOLE && holes < this.holes.length) {
        const mesh = this.holes[holes++];
        mesh.position.set(x, mesh.position.y, -y);
        mesh.scale.setScalar(HOLE_REACH);
        mesh.material.uniforms.uLeft.value = t.t / HOLE_TICKS;
        mesh.material.uniforms.uTone.value.set('#8f6bff');
      } else if (t.k === FUSE && dangers < this.dangers.length) {
        const left = t.t / FUSE_TICKS;
        const blink = Math.sin(time * (8 + 26 * (1 - left))) > 0 ? 1 : 0;
        this.crates.add(this.#matrix(x, 0, y, 0, 1 + 0.12 * blink * (1.2 - left)), 0, 0, blink * 0.9);
        const mesh = this.dangers[dangers++];
        mesh.position.set(x, mesh.position.y, -y);
        mesh.scale.setScalar(BANG_REACH);
        mesh.material.uniforms.uLeft.value = left;
      }
    }
    this.traps.finish();
    this.crates.finish();
    this.rings.count = rings;
    this.rings.visible = rings > 0;
    this.rings.instanceMatrix.needsUpdate = this.rings.instanceColor.needsUpdate = true;
    this.doubles.forEach((d, i) => (d.root.visible = i < doubles));
    this.holes.forEach((mesh, i) => (mesh.visible = i < holes));
    this.dangers.forEach((mesh, i) => (mesh.visible = i < dangers));
    this.#trails(scene, colorOf, low, high);
  }

  /** A post on every tile of a light trail, and a rail to the next if that is lit too. */
  #trails(scene, colorOf, low, high) {
    const [thick, tall] = WALL;
    let n = 0;
    const put = (x, y, w, d, h, tone) => {
      if (n === EMBERS) return;
      this.light.setColorAt(n, this.color.set(tone));
      this.light.setMatrixAt(n++, this.#matrix(x, 0.02, y, 0, w, h, d));
    };
    for (const [index, { by, until }] of scene.embers) {
      const [x, y] = [index % W, Math.floor(index / W)];
      if (y < low || y > high || until <= scene.tick) continue;
      const height = tall * Math.min(1, (until - scene.tick) / 20);
      const tone = colorOf(by);
      const mine = (i) => scene.embers.get(i)?.by === by && scene.embers.get(i).until > scene.tick;
      put(x, y, thick * 1.6, thick * 1.6, height * 1.12, tone);
      if (x < W - 1 && mine(index + 1)) put(x + 0.5, y, 1, thick, height, tone);
      if (mine(index + W)) put(x, y + 0.5, thick, 1, height, tone);
    }
    this.light.count = n;
    this.light.visible = n > 0;
    this.light.instanceMatrix.needsUpdate = this.light.instanceColor.needsUpdate = true;
  }
}
