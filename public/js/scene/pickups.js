// What lies in the corridors: dots, power chips, mystery keys, launch pads,
// boost strips, crates and hearts.
import {
  DOWN, GOLD_RUSH, LEFT, MIMIC, NONE, PITCH, RIGHT, UNIT, UP, W,
} from '../../../shared/constants.js';
import { eventOn, tileIndex, wrapDelta } from '../../../shared/actors.js';
import {
  BOOST, CRATE, DOT, HEART, KEY, PAD, POWER,
} from '../../../shared/maze.js';
import * as cast from './cast.js';
import { THREE } from './kit.js';
import { glowMaterial, solidMaterial } from './material.js';

const PAD_SECONDS = 0.45;
const TURN = [0, -Math.PI / 2, Math.PI, Math.PI / 2]; // up, right, down, left

const shining = (from, to) => glowMaterial(/* glsl */`
  void main() {
    float band = 0.7 + 0.3 * sin(vAt.y * 18.0 - uTime * 5.0);
    vec3 tone = mix(vec3(${from}), vec3(${to}), vAt.y);
    gl_FragColor = vec4(tone * pow(1.0 - vAt.y, 2.0) * band * 0.55, 1.0);
  }`, {}, { side: THREE.DoubleSide });

export class Pickups {
  constructor() {
    this.group = new THREE.Group();
    const solid = solidMaterial();
    const many = (geometry, count, material = solid) => {
      const mesh = new THREE.InstancedMesh(geometry, material, count);
      mesh.frustumCulled = false;
      mesh.castShadow = material === solid;
      mesh.count = 0;
      this.group.add(mesh);
      return mesh;
    };
    const halo = new THREE.CylinderGeometry(0.5, 0.36, 1, 20, 1, true).translate(0, 0.5, 0);
    this.sets = {
      dots: many(cast.dot(), 900),
      coins: many(cast.coin(), 900),
      chips: many(cast.powerChip(), 24),
      keys: many(cast.mysteryKey(), 48),
      padBases: many(cast.padBase(), 24),
      padTops: many(cast.padTop(), 24),
      crates: many(cast.crate(), 40),
      hearts: many(cast.heart(), 12),
      shine: many(halo, 72, shining('1.0, 0.72, 0.15', '1.0, 0.95, 0.6')),
      love: many(halo, 12, shining('1.0, 0.15, 0.45', '1.0, 0.7, 0.85')),
      strips: many(new THREE.PlaneGeometry(0.86, 1).rotateX(-Math.PI / 2), 160, glowMaterial(/* glsl */`
        void main() {
          float side = abs(vAt.x - 0.5);
          float along = vAt.y - side * 0.8;
          float arrow = smoothstep(0.42, 0.5, fract(along * 2.0 - uTime * 1.8)) * step(side, 0.4);
          float rail = smoothstep(0.42, 0.47, side);
          vec3 tone = mix(vec3(1.0, 0.25, 0.9), vec3(1.0, 0.8, 0.2), vAt.y);
          gl_FragColor = vec4(tone * (arrow * 0.85 + rail * 0.9 + 0.09), 1.0);
        }`)),
    };
    this.pose = new THREE.Object3D();
    this.pressed = new Map(); // pad tile -> time it was last used
  }

  clear() {
    this.pressed.clear();
  }

  /** Somebody took off from this tile. */
  press(x, y, time) {
    this.pressed.set(tileIndex(x, y), time);
  }

  #put(name, x, y, height, yaw = 0, size = 1, tilt = 0) {
    const mesh = this.sets[name];
    if (mesh.count >= mesh.instanceMatrix.count) return;
    this.pose.position.set(x, height, -y);
    this.pose.rotation.set(tilt, yaw, 0);
    this.pose.scale.setScalar(size);
    this.pose.updateMatrix();
    mesh.setMatrixAt(mesh.count++, this.pose.matrix);
  }

  /** Dots only ever move, which is quicker to write by hand. */
  #speck(x, y, height) {
    const mesh = this.sets.dots;
    if (mesh.count >= mesh.instanceMatrix.count) return;
    const a = mesh.instanceMatrix.array;
    const o = mesh.count++ * 16;
    a.fill(0, o, o + 16);
    a[o] = a[o + 5] = a[o + 10] = a[o + 15] = 1;
    a[o + 12] = x;
    a[o + 13] = height;
    a[o + 14] = -y;
  }

  /** A mystery key, or something that would like to be taken for one. */
  #key(x, y, height, time) {
    this.#put('keys', x, y, height, time * 1.1 + y, 1, 0.12);
    this.#put('shine', x, y, 0.02, 0, 1.25);
  }

  /** `runner` is whoever the arrows on the floor should point away from. */
  update(scene, { time, low, high, runner }) {
    const { maze } = scene;
    const rush = eventOn(scene, GOLD_RUSH);
    for (const mesh of Object.values(this.sets)) mesh.count = 0;
    for (let y = Math.max(0, Math.floor(low)); y <= high; y++) {
      for (let x = 0; x < W; x++) {
        const what = maze.at(x, y);
        if (what & PAD) {
          const since = time - (this.pressed.get(tileIndex(x, y)) ?? -9);
          const dip = since < PAD_SECONDS ? Math.sin((since / PAD_SECONDS) * Math.PI) * 0.14 : 0;
          this.#put('padBases', x, y, 0);
          this.#put('padTops', x, y, -dip);
        } else if (what & BOOST) {
          this.#put('strips', x, y, 0.03, TURN[Pickups.#onward(x, y, runner)]);
        } else if (what <= 1 || scene.isEaten(tileIndex(x, y))) {
          continue;
        } else if (what & DOT) {
          if (rush) this.#put('coins', x, y, 0.32 + 0.05 * Math.sin(time * 5 + x + y), time * 4 + (x + y) * 0.5);
          else this.#speck(x, y, 0.2 + 0.035 * Math.sin(time * 2.6 + x * 0.8 + y * 0.6));
        } else if (what & POWER) {
          this.#put('chips', x, y, 0.34 + 0.07 * Math.sin(time * 2.6 + y), time * 1.3 + x, 1 + 0.05 * Math.sin(time * 6), 0.18);
          this.#put('shine', x, y, 0.02, 0, 1.7);
        } else if (what & KEY) {
          this.#key(x, y, 0.5 + 0.09 * Math.sin(time * 2.9 + x), time);
        } else if (what & CRATE) {
          this.#put('crates', x, y, 0, (x * 7 + y) % 4 * 0.06 - 0.09);
        } else if (what & HEART) {
          this.#put('hearts', x, y, 0.58 + 0.08 * Math.sin(time * 2.3 + x), Math.sin(time * 1.4) * 0.7, 0.95 + 0.07 * Math.sin(time * 5.5));
          this.#put('love', x, y, 0.02, 0, 1.6);
        }
      }
    }
    // Sitting still, a mimic has the glow of the real thing.
    for (const b of scene.bugs) {
      if (b.k === MIMIC && b.z === 0 && b.d === NONE) this.#put('shine', b.x / UNIT, b.y / UNIT, 0.02, 0, 1.25);
    }
    for (const mesh of Object.values(this.sets)) {
      mesh.visible = mesh.count > 0;
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  /** Which way someone coming from there would run over a tile. */
  static #onward(x, y, runner) {
    if (y % PITCH === 0) return runner && wrapDelta(x, runner.x, W) > 0 ? LEFT : RIGHT;
    return runner && runner.row > y ? DOWN : UP;
  }
}
