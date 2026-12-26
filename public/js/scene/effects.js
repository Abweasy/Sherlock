// Short-lived things: cubes flying about, shock waves, beams of light.
import { DX, DY, W } from '../../../shared/constants.js';
import { THREE } from './kit.js';
import { glowMaterial } from './material.js';

const CUBES = 700;
const GRAVITY = 16;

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
        gl_FragColor = vec4(uTone * (band * bits * 1.8 + fill) * (1.0 - uAge), 1.0);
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
    this.beams = new Pool(this.group, 6, () => new THREE.Mesh(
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
  }

  clear() {
    this.bits.length = 0;
    this.shake = 0;
    for (const pool of [this.rings, this.pillars, this.beams]) pool.step(1e3);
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
    for (const pool of [this.rings, this.pillars, this.beams]) pool.step(seconds);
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
}

