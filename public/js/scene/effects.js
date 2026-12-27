// Short-lived things: cubes flying about, shock waves, beams, flames, lightning
// and little signs that float up.
import { DX, DY, W } from '../../../shared/constants.js';
import { heart } from './cast.js';
import {
  Kit, THREE, glyph, relief,
} from './kit.js';
import { NOISE, glowMaterial, solidMaterial } from './material.js';

const CUBES = 700;
const GRAVITY = 16;
const TURN = [0, -Math.PI / 2, Math.PI, Math.PI / 2]; // up, right, down, left
const SIGNS = 24; // of a kind
const SIGN_SECONDS = 1.5;
const NOTE = ['  #####', '  #   #', '  #   #', '  #   #', '### ###', '### ###'];

const flat = () => new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);

/** Meshes that are handed out, played once and taken back. */
class Pool {
  constructor(group, size, make) {
    this.free = Array.from({ length: size }, () => {
      const mesh = make();
      mesh.visible = false;
      mesh.frustumCulled = false;
      mesh.renderOrder = 5;
      group.add(mesh);
      return mesh;
    });
    this.live = [];
  }

  play(life, set) {
    const mesh = this.free.pop() ?? this.live.shift()?.mesh;
    if (!mesh) return;
    this.live.push({ mesh, life, age: 0 });
    mesh.visible = true;
    mesh.material.uniforms.uAge.value = 0;
    set(mesh, mesh.material.uniforms);
  }

  step(seconds) {
    this.live = this.live.filter((e) => {
      e.age += seconds;
      e.mesh.material.uniforms.uAge.value = Math.min(1, e.age / e.life);
      if (e.age < e.life) return true;
      e.mesh.visible = false;
      this.free.push(e.mesh);
      return false;
    });
  }
}

export class Effects {
  constructor() {
    this.group = new THREE.Group();
    this.calm = matchMedia('(prefers-reduced-motion: reduce)');
    this.shake = 0;

    this.cubes = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshStandardMaterial({ roughness: 0.4 }),
      CUBES,
    );
    this.cubes.setColorAt(0, new THREE.Color());
    this.cubes.frustumCulled = false;
    this.cubes.castShadow = true;
    this.group.add(this.cubes);
    this.bits = [];
    this.dummy = new THREE.Object3D();
    this.color = new THREE.Color();

    const tone = () => ({ uAge: { value: 0 }, uTone: { value: new THREE.Color() } });
    this.rings = new Pool(this.group, 10, () => new THREE.Mesh(flat(), glowMaterial(/* glsl */`
      uniform float uAge;
      uniform vec3 uTone;
      void main() {
        float r = length(vAt - 0.5) * 2.0;
        float front = 1.0 - pow(1.0 - uAge, 3.0);
        float band = smoothstep(front - 0.28, front, r) * (1.0 - smoothstep(front, front + 0.015, r));
        float bits = 0.7 + 0.3 * step(0.5, fract(atan(vAt.y - 0.5, vAt.x - 0.5) * 12.0));
        float fill = 0.16 * (1.0 - smoothstep(0.0, front, r)) ;
        gl_FragColor = vec4(uTone * (band * bits * 1.3 + fill) * (1.0 - uAge), 1.0);
      }`, tone(), { depthTest: false })));
    this.pillars = new Pool(this.group, 10, () => new THREE.Mesh(
      new THREE.CylinderGeometry(1, 1, 1, 24, 1, true).translate(0, 0.5, 0),
      glowMaterial(/* glsl */`
        uniform float uAge;
        uniform vec3 uTone;
        void main() {
          float lines = 0.65 + 0.35 * step(0.4, fract(vAt.y * 9.0 - uTime * 4.0));
          gl_FragColor = vec4(uTone * pow(1.0 - vAt.y, 1.6) * lines * (1.0 - uAge) * 1.3, 1.0);
        }`, tone(), { side: THREE.DoubleSide }),
    ));
    this.beams = new Pool(this.group, 12, () => new THREE.Mesh(
      new THREE.CylinderGeometry(1, 1, 1, 12, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.5),
      glowMaterial(/* glsl */`
        uniform float uAge;
        uniform vec3 uTone;
        void main() {
          float core = pow(abs(dot(normalize(vNormalView), normalize(vToEye))), 1.5);
          float fizz = 0.7 + 0.3 * sin(vAt.y * 90.0 - uTime * 60.0);
          vec3 color = mix(uTone, vec3(1.0), core * 0.75) * (0.25 + core * 1.6) * fizz;
          gl_FragColor = vec4(color * (1.0 - uAge * uAge), 1.0);
        }`, tone()),
    ));
    // Three sheets of flame, one over the other, that start at a mouth.
    const sheet = (height, wide) => new THREE.PlaneGeometry(wide, 1).rotateX(-Math.PI / 2).translate(0, height, -0.5);
    const flames = [sheet(0.3, 0.8), sheet(0.62, 1), sheet(1, 0.7)];
    this.breaths = flames.map((geometry) => new Pool(this.group, 3, () => new THREE.Mesh(geometry, glowMaterial(/* glsl */`
      uniform float uAge;
      ${NOISE}
      void main() {
        float along = vAt.y;
        float across = abs(vAt.x - 0.5) * 2.0 / mix(0.16, 1.0, pow(along, 0.6));
        float front = min(1.0, uAge * 4.5);
        float tail = max(0.0, uAge * 1.7 - 0.7);
        vec2 p = vec2(vSpot.x + vSpot.z, vSpot.x - vSpot.z) * 1.1;
        float n = noise(p + uTime * vec2(5.0, 3.0)) * 0.6 + noise(p * 2.3 - uTime * 9.0 + vSpot.y * 5.0) * 0.4;
        float body = smoothstep(1.0, 0.25, across + n * 0.55) * smoothstep(front, front - 0.14, along + n * 0.08) * smoothstep(tail - 0.2, tail + 0.1, along);
        float hot = body * (1.25 - along * 0.6) * (0.5 + n);
        vec3 color = mix(vec3(1.0, 0.12, 0.02), vec3(1.0, 0.75, 0.22), smoothstep(0.25, 0.8, hot));
        gl_FragColor = vec4(color * hot * 1.5, 1.0);
      }`, { uAge: { value: 0 } }))));
    this.bolts = new Pool(this.group, 8, () => new THREE.Mesh(
      new THREE.PlaneGeometry(1.5, 1, 1, 1).rotateX(-Math.PI / 2).translate(0, 0, 0.5),
      glowMaterial(/* glsl */`
        uniform float uAge;
        uniform float uLength;
        uniform vec3 uTone;
        ${NOISE}
        void main() {
          float along = vAt.y * uLength;
          float beat = floor(uTime * 24.0);
          float pin = smoothstep(0.0, 0.5, along) * smoothstep(0.0, 0.5, uLength - along);
          float path = ((noise(vec2(along * 2.2, beat * 3.7)) - 0.5) * 0.55 + (noise(vec2(along * 6.0, beat * 1.9 + 40.0)) - 0.5) * 0.25) * pin;
          float off = abs((vAt.x - 0.5) - path) * 1.5;
          float core = smoothstep(0.055, 0.02, off);
          float halo = 0.045 / (off + 0.05) - 0.06;
          gl_FragColor = vec4((vec3(1.0) * core * 1.4 + uTone * max(0.0, halo)) * (1.0 - uAge * uAge), 1.0);
        }`, { ...tone(), uLength: { value: 1 } }, { depthTest: false }),
    ));
    this.blasts = new Pool(this.group, 5, () => new THREE.Mesh(
      new THREE.SphereGeometry(1, 28, 18),
      glowMaterial(/* glsl */`
        uniform float uAge;
        uniform vec3 uTone;
        ${NOISE}
        void main() {
          float facing = abs(dot(normalize(vNormalView), normalize(vToEye)));
          float n = noise(vAt * vec2(16.0, 9.0) + uTime * 2.0);
          float holes = smoothstep(uAge * 1.3 - 0.25, uAge * 1.3 + 0.1, n);
          vec3 color = mix(uTone, vec3(1.0, 0.95, 0.75), pow(1.0 - uAge, 3.0));
          gl_FragColor = vec4(color * (0.35 + facing * 0.75) * holes * (1.0 - uAge) * 1.6, 1.0);
        }`, tone()),
    ));
    this.pools = [this.rings, this.pillars, this.beams, ...this.breaths, this.bolts, this.blasts];

    const solid = solidMaterial();
    const stand = { turn: [Math.PI / 2 - 0.5, 0, 0], glow: 0.55 };
    this.signs = Object.fromEntries(Object.entries({
      note: new Kit().add(relief(NOTE, 0.5, 0.09), '#ff8fd0', stand).geometry(),
      sleep: new Kit().add(relief(glyph('Z'), 0.42, 0.09), '#bcd8ff', stand).geometry(),
      heart: new Kit().add(heart(), '#ffffff', { size: 0.55, turn: [-0.5, 0, 0], glow: 0.2 }).geometry(),
    }).map(([name, geometry]) => {
      const mesh = new THREE.InstancedMesh(geometry, solid, SIGNS);
      mesh.frustumCulled = false;
      mesh.count = 0;
      this.group.add(mesh);
      return [name, { mesh, list: [] }];
    }));
  }

  clear() {
    this.bits.length = 0;
    this.shake = 0;
    for (const pool of this.pools) pool.step(1e3);
    for (const { list } of Object.values(this.signs)) list.length = 0;
  }

  jolt(amount) {
    if (!this.calm.matches) this.shake = Math.max(this.shake, amount);
  }

  /** Throw cubes about. Positions are in tiles. */
  burst(x, y, color, count = 14, {
    speed = 4, up = 5, size = 0.17, life = 0.8, height = 0.5, home = null,
  } = {}) {
    if (this.calm.matches) count = Math.ceil(count / 3);
    for (let i = 0; i < count && this.bits.length < CUBES; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = speed * (0.35 + Math.random() * 0.65);
      this.bits.push({
        x, y: height, z: -y, vx: Math.cos(a) * v, vy: up * (0.4 + Math.random() * 0.8), vz: Math.sin(a) * v,
        size: size * (0.6 + Math.random() * 0.8), life: life * (0.6 + Math.random() * 0.7), age: 0, home,
        spin: (Math.random() - 0.5) * 14, color: this.color.set(Array.isArray(color) ? color[i % color.length] : color).getHex(),
      });
    }
  }

  /** A single speck that flies to something: `home` returns where that is now. */
  fly(x, y, color, home, delay = 0) {
    if (this.bits.length >= CUBES) return;
    this.bits.push({
      x, y: 0.25, z: -y, vx: 0, vy: 0, vz: 0, size: 0.16, life: 0.45 + delay, age: -delay, home, spin: 6, color: this.color.set(color).getHex(),
    });
  }

  ring(x, y, color, radius = 5, life = 0.55) {
    this.rings.play(life, (mesh, u) => {
      mesh.position.set(x, 0.12, -y);
      mesh.scale.setScalar(radius);
      u.uTone.value.set(color);
    });
  }

  pillar(x, y, color, { radius = 0.6, height = 5, life = 0.7 } = {}) {
    this.pillars.play(life, (mesh, u) => {
      mesh.position.set(x, 0, -y);
      mesh.scale.set(radius, height, radius);
      u.uTone.value.set(color);
    });
  }

  /** A note, a Z or a heart, drifting up from somewhere. */
  sign(x, y, what, height = 1.1) {
    const { list } = this.signs[what];
    if (list.length < SIGNS) list.push({ x, y, height, age: 0, sway: Math.random() * 6 });
  }

  /** Fire from a mouth. `width` is how far it reaches to either side at the end. */
  breathe(x, y, dir, length, width) {
    for (const pool of this.breaths) {
      pool.play(1.05, (mesh) => {
        mesh.position.set(x, 0, -y);
        mesh.rotation.y = TURN[dir];
        mesh.scale.set(width * 2.3, 1, length + 0.8);
      });
    }
    for (let i = 1; i <= length; i += 2) {
      this.burst(x + DX[dir] * i, y + DY[dir] * i, ['#ff7a1c', '#ffd93b', '#5a2a1a'], 5, {
        speed: 1.5 + i * 0.3, up: 5, size: 0.13, life: 0.8,
      });
    }
  }

  /** Lightning from one spot to another. */
  bolt(from, to, color) {
    const dx = to[0] - from[0];
    if (Math.abs(dx) > W / 2) return; // round the sides of the maze: nothing to see
    this.bolts.play(0.5, (mesh, u) => {
      mesh.position.set(from[0], 0.75, -from[1]);
      mesh.lookAt(to[0], 0.75, -to[1]);
      u.uLength.value = Math.max(0.5, Math.hypot(dx, to[1] - from[1]));
      mesh.scale.set(1, 1, u.uLength.value);
      u.uTone.value.set(color);
    });
  }

  /** A fireball. */
  blast(x, y, color, radius) {
    this.blasts.play(0.55, (mesh, u) => {
      mesh.position.set(x, 0.2, -y);
      mesh.scale.setScalar(radius);
      mesh.userData.radius = radius;
      u.uTone.value.set(color);
    });
  }

  ray(x, y, dir, length, color) {
    const reach = length + 0.4;
    this.beams.play(0.42, (mesh, u) => {
      mesh.position.set(x, 0.5, -y);
      mesh.rotation.y = [Math.PI, Math.PI / 2, 0, -Math.PI / 2][dir];
      mesh.scale.set(0.24, 0.24, reach);
      u.uTone.value.set(color);
    });
    const step = Math.max(1, Math.floor(length / 6));
    for (let i = 1; i <= length; i += step) this.burst(x + DX[dir] * i, y + DY[dir] * i, [color, '#ffffff'], 3, { speed: 2, up: 3, size: 0.1, life: 0.5 });
    this.burst(x + DX[dir] * reach, y + DY[dir] * reach, [color, '#ffffff', '#ffd93b'], 14, { speed: 5 });
  }

  /** Paper everywhere, for winners. */
  confetti(x, y, colors, count = 60) {
    this.burst(x, y, colors, count, { speed: 4.5, up: 11, size: 0.13, life: 2.4, height: 1 });
  }

  step(seconds) {
    this.shake *= Math.exp(-seconds * 9);
    for (const pool of this.pools) pool.step(seconds);
    for (const { mesh, life, age } of this.blasts.live) mesh.scale.setScalar(mesh.userData.radius * (1 - 0.75 * (1 - age / life) ** 4));
    this.#floatSigns(seconds);
    const { dummy } = this;
    let n = 0;
    this.bits = this.bits.filter((b) => {
      b.age += seconds;
      if (b.age >= b.life) return false;
      if (b.age < 0) return true;
      if (b.home) {
        const to = b.home();
        const pull = Math.min(1, seconds / Math.max(0.02, b.life - b.age));
        let dx = to.x - b.x;
        if (Math.abs(dx) > W / 2) dx = 0;
        b.x += dx * pull;
        b.z += (-to.y - b.z) * pull;
        b.y = 0.25 + Math.sin((b.age / b.life) * Math.PI) * 0.9;
      } else {
        b.vy -= GRAVITY * seconds;
        b.x += b.vx * seconds;
        b.y += b.vy * seconds;
        b.z += b.vz * seconds;
        if (b.y < b.size / 2 && b.vy < 0) {
          b.y = b.size / 2;
          b.vy *= -0.45;
          b.vx *= 0.7;
          b.vz *= 0.7;
        }
      }
      const fade = Math.min(1, (b.life - b.age) / (b.life * 0.35));
      dummy.position.set(b.x, b.y, b.z);
      dummy.rotation.set(b.age * b.spin, b.age * b.spin * 0.7, 0);
      dummy.scale.setScalar(b.size * fade);
      dummy.updateMatrix();
      this.cubes.setMatrixAt(n, dummy.matrix);
      this.cubes.setColorAt(n, this.color.setHex(b.color));
      n++;
      return true;
    });
    this.cubes.count = n;
    this.cubes.instanceMatrix.needsUpdate = true;
    this.cubes.instanceColor.needsUpdate = true;
  }

  #floatSigns(seconds) {
    const { dummy } = this;
    dummy.rotation.set(0, 0, 0);
    for (const sign of Object.values(this.signs)) {
      let n = 0;
      sign.list = sign.list.filter((s) => {
        s.age += seconds;
        const t = s.age / SIGN_SECONDS;
        if (t >= 1) return false;
        dummy.position.set(s.x + 0.22 * Math.sin(s.sway + t * 5), s.height + t * 1.5, -s.y);
        dummy.rotation.z = 0.25 * Math.sin(s.sway + t * 7);
        dummy.scale.setScalar(Math.min(1, t * 6) * Math.min(1, (1 - t) * 3));
        dummy.updateMatrix();
        sign.mesh.setMatrixAt(n++, dummy.matrix);
        return true;
      });
      sign.mesh.count = n;
      sign.mesh.visible = n > 0;
      sign.mesh.instanceMatrix.needsUpdate = true;
    }
  }
}
