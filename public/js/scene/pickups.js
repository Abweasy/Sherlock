// What lies in the corridors: dots, power chips, mystery keys, pads and traps.
import {
  GOLD_RUSH, UNIT, W,
} from '../../../shared/constants.js';
import { eventOn, tileIndex } from '../../../shared/actors.js';
import { colorsOf } from '../palette.js';
import * as cast from './cast.js';
import { THREE } from './kit.js';
import { glowMaterial, solidMaterial } from './material.js';

const PAD_SECONDS = 0.45;

export class Pickups {
  constructor() {
    this.group = new THREE.Group();
    const solid = solidMaterial();
    const many = (geometry, count, material = solid, shadow = true) => {
      const mesh = new THREE.InstancedMesh(geometry, material, count);
      mesh.frustumCulled = false;
      mesh.castShadow = shadow;
      this.group.add(mesh);
      return mesh;
    };
    this.dots = many(cast.dot(), 900);
    this.coins = many(cast.coin(), 900);
    this.chips = many(cast.powerChip(), 24);
    this.keys = many(cast.mysteryKey(), 40);
    this.padBases = many(cast.padBase(), 24);
    this.padTops = many(cast.padTop(), 24);
    this.traps = many(cast.trap(), 24);
    this.shine = many(
      new THREE.CylinderGeometry(0.5, 0.36, 1, 20, 1, true).translate(0, 0.5, 0),
      glowMaterial(/* glsl */`
        void main() {
          float band = 0.7 + 0.3 * sin(vAt.y * 18.0 - uTime * 5.0);
          vec3 tone = mix(vec3(1.0, 0.72, 0.15), vec3(1.0, 0.95, 0.6), vAt.y);
          gl_FragColor = vec4(tone * pow(1.0 - vAt.y, 2.0) * band * 0.55, 1.0);
        }`, {}, { side: THREE.DoubleSide }),
      64,
      undefined,
    );
    this.shine.castShadow = false;
    this.rings = many(new THREE.RingGeometry(0.42, 0.5, 28).rotateX(-Math.PI / 2), 24, new THREE.MeshBasicMaterial(), false);
    this.rings.setColorAt(0, new THREE.Color());
    this.color = new THREE.Color();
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

  #put(mesh, n, x, y, height, yaw = 0, size = 1, tilt = 0) {
    if (n >= mesh.instanceMatrix.count) return n;
    this.pose.position.set(x, height, -y);
    this.pose.rotation.set(tilt, yaw, 0);
    this.pose.scale.setScalar(size);
    this.pose.updateMatrix();
    mesh.setMatrixAt(n, this.pose.matrix);
    return n + 1;
  }

  /** Dots only ever move and grow, which is quicker to write by hand. */
  #speck(mesh, n, x, y, height, size) {
    if (n >= mesh.instanceMatrix.count) return n;
    const a = mesh.instanceMatrix.array;
    const o = n * 16;
    a.fill(0, o, o + 16);
    a[o] = a[o + 5] = a[o + 10] = size;
    a[o + 12] = x;
    a[o + 13] = height;
    a[o + 14] = -y;
    a[o + 15] = 1;
    return n + 1;
  }

  update(scene, { time, low, high }) {
    const { maze } = scene;
    const rush = eventOn(scene, GOLD_RUSH);
    let dots = 0;
    let coins = 0;
    let chips = 0;
    let keys = 0;
    let pads = 0;
    let shine = 0;
    for (let y = Math.max(0, Math.floor(low)); y <= high; y++) {
      for (let x = 0; x < W; x++) {
        if (!maze.isOpen(x, y)) continue;
        if (maze.hasPad(x, y)) {
          const since = time - (this.pressed.get(tileIndex(x, y)) ?? -9);
          const dip = since < PAD_SECONDS ? Math.sin((since / PAD_SECONDS) * Math.PI) * 0.14 : 0;
          this.#put(this.padBases, pads, x, y, 0);
          pads = this.#put(this.padTops, pads, x, y, -dip);
          continue;
        }
        if (scene.isEaten(tileIndex(x, y))) continue;
        if (maze.hasDot(x, y)) {
          if (rush) coins = this.#put(this.coins, coins, x, y, 0.32 + 0.05 * Math.sin(time * 5 + x + y), time * 4 + (x + y) * 0.5);
          else dots = this.#speck(this.dots, dots, x, y, 0.2 + 0.035 * Math.sin(time * 3.4 + x * 0.8 + y * 0.6), 1);
        } else if (maze.hasPower(x, y)) {
          chips = this.#put(this.chips, chips, x, y, 0.34 + 0.07 * Math.sin(time * 2.6 + y), time * 1.3 + x, 1 + 0.05 * Math.sin(time * 6), 0.18);
          shine = this.#put(this.shine, shine, x, y, 0.02, 0, 1.7);
        } else if (maze.hasKey(x, y)) {
          keys = this.#put(this.keys, keys, x, y, 0.5 + 0.09 * Math.sin(time * 2.9 + x), time * 1.1 + y, 1, 0.12);
          shine = this.#put(this.shine, shine, x, y, 0.02, 0, 1.25);
        }
      }
    }
    let traps = 0;
    for (const t of scene.traps) {
      this.#put(this.traps, traps, t.x / UNIT, t.y / UNIT, 0, time * 0.6);
      this.rings.setColorAt(traps, this.color.set(colorsOf(scene.info.get(t.by)?.color ?? 0).top));
      traps = this.#put(this.rings, traps, t.x / UNIT, t.y / UNIT, 0.03, 0, 1 + 0.12 * Math.sin(time * 6));
    }
    const done = [
      [this.dots, dots], [this.coins, coins], [this.chips, chips], [this.keys, keys], [this.padBases, pads],
      [this.padTops, pads], [this.shine, shine], [this.traps, traps], [this.rings, traps],
    ];
    for (const [mesh, count] of done) {
      mesh.count = count;
      mesh.visible = count > 0;
      mesh.instanceMatrix.needsUpdate = true;
    }
    this.rings.instanceColor.needsUpdate = true;
  }
}
