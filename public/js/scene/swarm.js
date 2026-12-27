// All the bugs, drawn as crowds: one call per species however many there are.
import {
  UNIT, NONE, DROPPER, LURKER, WORM, CRAWLER, HUNTER, DRIFTER, MIMIC, HOP_WAIT, HOP_TICKS,
} from '../../../shared/constants.js';
import {
  dancing, distance, holeAround, tileAt, wrapDelta,
} from '../../../shared/actors.js';
import { tunnel, turnTowards, YAW } from './avatar.js';
import { bug } from './cast.js';
import { Crowd } from './crowd.js';
import { Kit, THREE, glyph, relief } from './kit.js';
import { glowMaterial, solidMaterial } from './material.js';

const PI = Math.PI;

export class Swarm {
  constructor() {
    this.group = new THREE.Group();
    const material = solidMaterial({ lively: true });
    const crowd = (kind, variant, size) => new Crowd(this.group, bug(kind, variant), material, size);
    this.crowds = {
      [HUNTER]: crowd(HUNTER), [DROPPER]: crowd(DROPPER, 0, 60), [DRIFTER]: crowd(DRIFTER),
      [LURKER]: crowd(LURKER), asleep: crowd(LURKER, 1), [WORM]: crowd(WORM), part: crowd(WORM, 1, 120), [CRAWLER]: crowd(CRAWLER),
      [MIMIC]: crowd(MIMIC), sitting: crowd(MIMIC, 1),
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

  /**
   * `scared` turns them all blue, which means that they can be eaten right now;
   * dancers are too. `sign(x, y, what)` floats a little symbol up from one.
   */
  update(scene, {
    time, seconds, scared, low, high, sign,
  }) {
    const { crowds } = this;
    let targets = 0;
    const seen = new Set();
    for (const b of scene.bugs) {
      const at = scene.bugAt(b);
      const y = at.y / UNIT;
      if (y < low - 6 || y > high + 6) continue;
      seen.add(b.id);
      const spot = tunnel(at.x / UNIT);
      const { x } = spot;
      let { size } = spot;
      let m = this.memory.get(b.id);
      if (!m) this.memory.set(b.id, (m = { yaw: YAW[at.face], phase: b.id * 0.37, x, y, sign: 0 }));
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
      // On the way into a black hole everything spins, and shrinks.
      const hole = holeAround(scene, b);
      if (hole) {
        facing = m.yaw + seconds * 14;
        size *= Math.min(1, 0.15 + distance(b, hole) / (2.4 * UNIT));
        m.yaw = facing;
      }
      m.yaw = turnTowards(m.yaw, facing, 1 - Math.exp(-seconds / 0.12));

      const dance = scene.tick > scene.start && dancing(scene, b);
      const asleep = b.nap > 0;
      const fear = scared || dance ? 1 : 0;
      if ((dance || asleep) && (m.sign -= seconds) < 0) {
        m.sign = 0.5 + Math.random() * 0.8;
        sign(x, y, dance ? 'note' : 'sleep');
      }
      if (dance && b.k !== WORM && b.k !== CRAWLER) {
        // Everybody hops to the same beat.
        const beat = time * 1.87 * PI;
        const crowd = b.k === MIMIC && b.z === 0 ? crowds.sitting : crowds[b.k];
        this.#put(crowd, x, y, Math.abs(Math.sin(beat)) * 0.32, m.yaw + Math.sin(beat) * 0.7, size * (1 + 0.1 * Math.cos(beat * 2)), beat * 0.3, fear, 0, Math.sin(beat * 0.5) * 0.15);
        continue;
      }
      if (asleep && b.k !== WORM) {
        const crowd = b.k === LURKER ? crowds.asleep : b.k === MIMIC && b.z === 0 ? crowds.sitting : crowds[b.k];
        this.#put(crowd, x, y, 0, m.yaw, size * (0.94 + 0.03 * Math.sin(time * 1.8 + b.id)), 0, fear, 0, 0.1);
        continue;
      }

      switch (b.k) {
        case MIMIC: {
          if (b.z === 0 && b.d === NONE) {
            this.#put(crowds.sitting, x, y, 0.18 + 0.09 * Math.sin(time * 2.9 + x), time * 1.1 + y, size, 0, fear, 0, 0.12);
            break;
          }
          const roar = b.z > 0 ? 1 : 0;
          if (roar && !m.awake) sign(x, y, 'wake');
          m.awake = roar;
          this.#put(
            crowds[MIMIC], x + roar * Math.sin(time * 80) * 0.04, y, roar * 0.25 + 0.05 * Math.abs(Math.sin(m.phase * 6)), m.yaw,
            size * (1 + roar * 0.12), m.phase * 1.5, fear, roar * 0.3, -roar * 0.25,
          );
          if (roar) this.#put(this.alerts, x, y, 1.3 + 0.12 * Math.sin(time * 20), 0, 1, 0, 0);
          break;
        }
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
