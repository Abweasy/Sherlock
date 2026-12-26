// All the bugs, drawn as crowds: one call per species however many there are.
import {
  UNIT, NONE, DROPPER, LURKER, WORM, CRAWLER, HUNTER, DRIFTER, HOP_WAIT, HOP_TICKS,
} from '../../../shared/constants.js';
import { tileAt, wrapDelta } from '../../../shared/actors.js';
import { tunnel, turnTowards, YAW } from './avatar.js';
import { bug } from './cast.js';
import { Kit, THREE, glyph, relief } from './kit.js';
import { glowMaterial, solidMaterial } from './material.js';

const PI = Math.PI;
const CROWD = 40;

class Crowd {
  constructor(group, geometry, material, size = CROWD) {
    this.mesh = new THREE.InstancedMesh(geometry.clone(), material, size);
    this.size = size;
    this.mood = new THREE.InstancedBufferAttribute(new Float32Array(size * 4), 4);
    this.mesh.geometry.setAttribute('aMood', this.mood);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
    group.add(this.mesh);
    this.count = 0;
  }

  add(matrix, phase = 0, fear = 0, heat = 0) {
    if (this.count === this.size) return;
    this.mood.setXYZW(this.count, phase, fear, heat, 0);
    this.mesh.setMatrixAt(this.count++, matrix);
  }

  finish() {
    this.mesh.count = this.count;
    this.mesh.visible = this.count > 0;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mood.needsUpdate = true;
    this.count = 0;
  }
}

export class Swarm {
  constructor() {
    this.group = new THREE.Group();
    const material = solidMaterial({ lively: true });
    const crowd = (kind, variant, size) => new Crowd(this.group, bug(kind, variant), material, size);
    this.crowds = {
      [HUNTER]: crowd(HUNTER), [DROPPER]: crowd(DROPPER, 0, 60), [DRIFTER]: crowd(DRIFTER),
      [LURKER]: crowd(LURKER), asleep: crowd(LURKER, 1), [WORM]: crowd(WORM), part: crowd(WORM, 1, 120), [CRAWLER]: crowd(CRAWLER),
    };
    const mark = new Kit().add(relief(glyph('!'), 0.62, 0.14), '#ffe14d', { turn: [PI / 2 - 0.5, 0, 0], glow: 0.8 });
    this.alerts = new Crowd(this.group, mark.geometry(), material, 12);
    this.targets = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(2, 2).rotateX(-PI / 2),
      glowMaterial(/* glsl */`
        void main() {
          vec2 p = abs(vAt - 0.5) * 2.0;
          float r = length(p);
          float ring = smoothstep(0.62, 0.7, r) * (1.0 - smoothstep(0.84, 0.92, r));
          float cross = step(min(p.x, p.y), 0.09) * step(0.3, r) * step(r, 0.98);
          float dot = 1.0 - smoothstep(0.1, 0.16, r);
          gl_FragColor = vec4(vec3(1.0, 0.12, 0.16) * max(max(ring, cross), dot) * (1.3 + 0.5 * sin(uTime * 18.0)), 1.0);
        }`),
      16,
    );
    this.targets.frustumCulled = false;
    this.targets.renderOrder = 2;
    this.group.add(this.targets);
    this.memory = new Map();
    this.pose = new THREE.Object3D();
    this.pose.rotation.order = 'YXZ';
  }

  clear() {
    this.memory.clear();
  }

  #put(crowd, x, y, height, yaw, size, phase, fear, heat = 0, pitch = 0) {
    this.pose.position.set(x, height, -y);
    this.pose.rotation.set(pitch, yaw, 0);
    this.pose.scale.setScalar(size);
    this.pose.updateMatrix();
    crowd.add(this.pose.matrix, phase, fear, heat);
  }

  /** `fear` turns them blue: they are edible right now. */
  update(scene, { time, seconds, fear, low, high }) {
    const { crowds } = this;
    let targets = 0;
    const seen = new Set();
    for (const b of scene.bugs) {
      const at = scene.bugAt(b);
      const y = at.y / UNIT;
      if (y < low - 6 || y > high + 6) continue;
      seen.add(b.id);
      const { x, size } = tunnel(at.x / UNIT);
      let m = this.memory.get(b.id);
      if (!m) this.memory.set(b.id, (m = { yaw: YAW[at.face], phase: b.id * 0.37, x, y }));
      const step = Math.hypot(x - m.x, y - m.y);
      if (step < 2) m.phase += step * 1.5;
      m.x = x;
      m.y = y;
      let facing = YAW[at.face];
      if (b.k === CRAWLER && b.z !== 0) {
        const to = tileAt(b.w);
        const dx = wrapDelta(at.x, to.x);
        if (dx || to.y !== at.y) facing = Math.atan2(dx, at.y - to.y);
      }
      m.yaw = turnTowards(m.yaw, facing, 1 - Math.exp(-seconds / 0.09));

      switch (b.k) {
        case DROPPER:
          this.#put(crowds[DROPPER], x, y, 0.1 + 0.06 * Math.sin(time * 6 + b.id), m.yaw, size, time * 8 + b.id * 0.3, fear);
          break;
        case LURKER: {
          const awake = b.z > 0 || b.d !== NONE;
          const shiver = b.z > 0 ? Math.sin(time * 90) * 0.045 : 0;
          const heat = b.z > 0 ? 0.35 : 0;
          this.#put(awake ? crowds[LURKER] : crowds.asleep, x + shiver, y, 0, m.yaw, size * (awake ? 1 : 0.94 + 0.03 * Math.sin(time * 2 + b.id)), m.phase * 1.4, fear, heat);
          if (b.z > 0) this.#put(this.alerts, x, y, 1.15 + 0.12 * Math.sin(time * 20), 0, 1, 0, 0);
          break;
        }
        case WORM: {
          this.#put(crowds[WORM], x, y, 0.03 * Math.sin(m.phase * 7), m.yaw, size, m.phase * 1.3, fear);
          let ahead = at;
          at.body?.forEach((part, i) => {
            const spot = tunnel(part.x / UNIT);
            const yaw = Math.atan2(wrapDelta(part.x, ahead.x), part.y - ahead.y);
            const sway = 0.05 * Math.sin(m.phase * 7 - (i + 1) * 1.1);
            this.#put(crowds.part, spot.x, part.y / UNIT, sway + 0.03, yaw, spot.size * (0.95 - i * 0.055), m.phase * 1.3 - i * 0.22, fear);
            ahead = part;
          });
          break;
        }
        case CRAWLER: {
          const crouch = b.z > 0 ? 1 - b.z / HOP_WAIT : 0;
          const height = at.lift > 0 ? 4 * at.lift * (1 - at.lift) * 2.4 : 0;
          const pitch = at.lift > 0 ? (at.lift - 0.5) * 1.1 : -crouch * 0.2;
          this.#put(crowds[CRAWLER], x, y, height, m.yaw, size * (1 - crouch * 0.12), at.lift * 0.5, fear, crouch > 0.75 ? 0.25 : 0, pitch);
          if (b.z !== 0 && targets < 16) {
            const to = tileAt(b.w);
            const left = b.z > 0 ? 1 : -b.z / HOP_TICKS;
            this.pose.position.set(to.x / UNIT, 0.07, -to.y / UNIT);
            this.pose.rotation.set(0, time * 1.5, 0);
            this.pose.scale.setScalar(b.z > 0 ? 0.35 + 0.35 * crouch : 0.45 + 0.35 * left);
            this.pose.updateMatrix();
            this.targets.setMatrixAt(targets++, this.pose.matrix);
          }
          break;
        }
        default:
          this.#put(crowds[b.k], x, y, 0.025 * Math.abs(Math.sin(m.phase * 6)), m.yaw, size, m.phase * 1.3, fear);
      }
    }
    for (const id of this.memory.keys()) if (!seen.has(id)) this.memory.delete(id);
    for (const crowd of Object.values(crowds)) crowd.finish();
    this.alerts.finish();
    this.targets.count = targets;
    this.targets.instanceMatrix.needsUpdate = true;
  }
}
