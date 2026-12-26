// A player in the scene: a keycap that chomps, leans, flips and freezes.
import {
  ALIVE, DEAD, UNIT, W,
} from '../../../shared/constants.js';
import { colorsOf } from '../palette.js';
import * as cast from './cast.js';
import { THREE, box } from './kit.js';
import { glowMaterial, solidMaterial } from './material.js';

const PI = Math.PI;
export const YAW = [PI, PI / 2, 0, -PI / 2]; // up, right, down, left
const CHOMP = 1.25; // tiles per bite
const LEAP_HEIGHT = 3.4;
const DROP_SECONDS = 0.5;

/** Things shrink into the tunnels at the sides, and grow out again. */
export function tunnel(x) {
  const over = Math.max(-x, x - (W - 1), 0);
  return { x: x > W - 0.5 ? x - W : x, size: Math.max(0.2, 1 - over * 1.6) };
}

export function turnTowards(from, to, ease) {
  let gap = (to - from) % (PI * 2);
  if (gap > PI) gap -= PI * 2;
  if (gap < -PI) gap += PI * 2;
  return from + gap * ease;
}

let looks = null;
function loadLooks() {
  looks ??= {
    plain: solidMaterial(),
    pale: solidMaterial({ emissive: '#ffffff', emissiveIntensity: 0.5 }),
    icy: solidMaterial({ color: '#9fe0ff', emissive: '#2f7fc4', emissiveIntensity: 0.3 }),
    ice: new THREE.MeshStandardMaterial({
      color: '#b5ecff', transparent: true, opacity: 0.4, roughness: 0.05, metalness: 0.15, depthWrite: false,
    }),
    iceBlock: box(1.24, 1.12, 1.24, 0.1, 2),
    sphere: new THREE.SphereGeometry(0.92, 28, 18),
    flame: new THREE.ConeGeometry(0.17, 1, 12, 1, true).rotateX(-PI / 2).translate(0, 0, -0.5),
    disc: new THREE.PlaneGeometry(2, 2).rotateX(-PI / 2),
    fire: glowMaterial(/* glsl */`
      void main() {
        float flick = 0.7 + 0.3 * sin(uTime * 50.0 + vAt.y * 9.0);
        vec3 color = mix(vec3(1.0, 0.25, 0.05), vec3(1.0, 0.95, 0.5), 1.0 - vAt.y);
        gl_FragColor = vec4(color * (1.0 - vAt.y) * flick * 1.5, 1.0);
      }`, {}, { side: THREE.DoubleSide }),
    shade: new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader: 'varying vec2 vAt; void main() { vAt = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying vec2 vAt; void main() { gl_FragColor = vec4(0.0, 0.0, 0.0, 0.42 * smoothstep(1.0, 0.45, length(vAt - 0.5) * 2.0)); }',
    }),
  };
  return looks;
}

export class Avatar {
  constructor(parent) {
    const look = loadLooks();
    this.root = new THREE.Group();
    this.tilt = new THREE.Group(); // turns about the middle of the body
    this.body = new THREE.Group();
    this.jaw = this.#mesh(null);
    this.hinge = new THREE.Group();
    this.hinge.position.set(0, cast.HINGE.y, cast.HINGE.z);
    this.head = this.#mesh(null);
    this.head.position.z = -cast.HINGE.z;
    this.eyes = this.#mesh(cast.eyes('open'));
    this.hat = this.#mesh(null);
    this.hat.position.set(0, 0.385, -0.08);
    this.propeller = this.#mesh(cast.propeller());
    this.propeller.position.y = 0.37;
    this.hat.add(this.propeller);
    this.head.add(this.eyes, this.hat);
    this.hinge.add(this.head);
    this.body.add(this.jaw, this.hinge);
    this.body.position.y = -0.4;
    this.tilt.add(this.body);
    this.root.add(this.tilt);

    this.ice = new THREE.Mesh(look.iceBlock, look.ice);
    this.ice.position.y = 0.5;
    this.ice.renderOrder = 3;
    this.bubble = new THREE.Mesh(look.sphere, glowMaterial(/* glsl */`
      uniform vec3 uTone;
      uniform float uFade;
      void main() {
        float rim = pow(1.0 - abs(dot(normalize(vNormalView), normalize(vToEye))), 2.0);
        float lines = smoothstep(0.9, 1.0, sin(vAt.y * 60.0 + uTime * 5.0));
        gl_FragColor = vec4(uTone * (rim * 1.3 + 0.07 + lines * 0.16) * uFade, 1.0);
      }`, { uTone: { value: new THREE.Color('#5dff9a') }, uFade: { value: 1 } }));
    this.bubble.position.y = 0.48;
    this.bubble.renderOrder = 4;
    this.flames = new THREE.Group();
    for (const x of [-0.24, 0.24]) {
      const flame = new THREE.Mesh(look.flame, look.fire);
      flame.position.set(x, 0.25, -0.42);
      this.flames.add(flame);
    }
    this.body.add(this.flames);
    this.shade = new THREE.Mesh(look.disc, look.shade);
    this.shade.position.y = 0.02;
    this.shade.scale.setScalar(0.72);
    this.aura = new THREE.Mesh(look.disc, glowMaterial(/* glsl */`
      uniform vec3 uTone;
      uniform float uPower;
      uniform float uMine;
      void main() {
        vec2 p = (vAt - 0.5) * 2.0;
        float r = length(p);
        float ring = smoothstep(0.52, 0.58, r) * (1.0 - smoothstep(0.64, 0.7, r));
        float dash = step(0.3, fract((atan(p.y, p.x) / 6.2832 + uTime * 0.12) * 8.0));
        float burst = max(0.0, 1.0 - r) * (0.75 + 0.25 * sin(uTime * 14.0));
        float rays = 0.6 + 0.4 * sin(atan(p.y, p.x) * 10.0 + uTime * 5.0);
        vec3 color = uTone * ring * dash * uMine * 1.4 + vec3(1.0, 0.75, 0.15) * burst * rays * uPower * 1.5;
        gl_FragColor = vec4(color, 1.0);
      }`, { uTone: { value: new THREE.Color() }, uPower: { value: 0 }, uMine: { value: 0 } }));
    this.aura.position.y = 0.05;
    this.aura.scale.setScalar(1.35);
    this.root.add(this.ice, this.bubble, this.aura, this.shade);
    this.parent = parent;
    parent.add(this.root);
    this.yaw = YAW[0];
    this.spin = 0;
    this.phase = 0;
    this.open = 0;
    this.squish = 0;
    this.squishing = 0;
    this.drop = 0;
    this.blinkAt = 1 + Math.random() * 3;
    this.look = '';
    this.last = null;
  }

  #mesh(geometry) {
    const mesh = new THREE.Mesh(geometry ?? undefined, looks.plain);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }

  dress({ color, name, hat }) {
    const look = `${color}|${name}|${hat}`;
    if (look === this.look) return;
    this.look = look;
    this.jaw.geometry = cast.jaw(color);
    this.head.geometry = cast.head(color, [...name][0] ?? '?', hat ? 1 : 0);
    this.hat.visible = hat > 0;
    if (hat) this.hat.geometry = cast.hat(hat);
    this.propeller.visible = hat === cast.PROPELLER;
    this.aura.material.uniforms.uTone.value.set(colorsOf(color).top);
  }

  /** A knock: negative squashes, positive stretches. */
  bump(amount) {
    this.squish = amount;
    this.squishing = 0;
  }

  /** Fall in from above, for a fresh life. */
  arrive() {
    this.drop = DROP_SECONDS;
  }

  finish(look) {
    for (const mesh of [this.jaw, this.head, this.eyes, this.hat, this.propeller]) mesh.material = look;
  }

  /** `p` is the player and `at` where to draw them; see Trail.at(). */
  update(p, at, { time, seconds, mine, shadows }) {
    const shown = p.st === ALIVE;
    this.root.visible = shown;
    if (!shown) {
      this.last = null;
      if (p.st === DEAD) this.drop = DROP_SECONDS;
      return;
    }
    const { x, size } = tunnel(at.x / UNIT);
    const y = at.y / UNIT;
    const step = this.last ? Math.hypot(x - this.last.x, y - this.last.y) : 0;
    this.last = { x, y };
    if (step < 2) this.phase += step / CHOMP;
    const moving = step > 0.004 && at.lift === 0;

    // Mouth.
    const power = p.pow > 0;
    const wide = power ? 0.95 : 0.68;
    const bite = moving ? 0.08 + wide * (0.5 - 0.5 * Math.cos(this.phase * PI * 2)) : at.lift ? 0.7 : 0.05 + 0.03 * Math.sin(time * 3);
    this.open += (bite - this.open) * Math.min(1, seconds * 24);
    this.hinge.rotation.x = -this.open;

    // Facing, with a lean into turns.
    const before = this.yaw;
    this.yaw = turnTowards(this.yaw, YAW[at.face], 1 - Math.exp(-seconds / 0.055));
    const turning = seconds > 0 ? (this.yaw - before) / seconds : 0;
    this.spin += (Math.max(-1, Math.min(1, turning / 14)) - this.spin) * Math.min(1, seconds * 14);
    this.root.rotation.y = this.yaw;

    // Leaps and falls.
    let height = moving ? Math.abs(Math.sin(this.phase * PI)) * 0.07 : 0;
    let flip = 0;
    if (at.lift > 0) {
      height = 4 * at.lift * (1 - at.lift) * LEAP_HEIGHT;
      flip = PI * 2 * (at.lift * at.lift * (3 - 2 * at.lift));
    }
    if (this.drop > 0) {
      this.drop = Math.max(0, this.drop - seconds);
      height += (this.drop / DROP_SECONDS) ** 2 * 7;
      if (this.drop === 0) this.bump(-0.42);
    }
    this.squishing += (-this.squish * 320 - this.squishing * 15) * Math.min(seconds, 0.03);
    this.squish += this.squishing * Math.min(seconds, 0.03);
    const stretch = 1 + this.squish + (at.lift > 0 && at.lift < 0.3 ? 0.18 : 0);
    const big = size * (power ? 1.2 + 0.04 * Math.sin(time * 16) : 1);
    this.tilt.scale.set(big * (2 - stretch) ** 0.5, big * stretch, big * (2 - stretch) ** 0.5);
    this.tilt.position.y = 0.4 * big * stretch + height;
    this.tilt.rotation.set(flip + (p.tur > 0 ? 0.16 : 0), 0, this.spin * -0.28);
    this.root.position.set(x, 0, -y);
    this.head.position.y = 0;

    // Mood and trappings.
    this.blinkAt -= seconds;
    if (this.blinkAt < -0.12) this.blinkAt = 1.5 + Math.random() * 4;
    const frozen = p.frz > 0;
    const mood = frozen ? 'dizzy' : power ? 'angry' : this.blinkAt < 0 ? 'shut' : 'open';
    this.eyes.geometry = cast.eyes(mood);
    const flash = p.inv > 0 && Math.floor(time * 11) % 2 === 0;
    const ending = power && p.pow < 45 && Math.floor(time * 9) % 2 === 0;
    this.finish(frozen ? looks.icy : flash || ending ? looks.pale : looks.plain);
    this.ice.visible = frozen;
    if (frozen) this.ice.rotation.y = Math.sin(time * 40) * 0.02 * Math.max(0, 12 - p.frz);
    this.bubble.visible = p.shd > 0;
    if (p.shd > 0) {
      this.bubble.scale.setScalar(size * (1 + 0.03 * Math.sin(time * 5)));
      this.bubble.position.y = 0.48 + height;
      this.bubble.material.uniforms.uFade.value = p.shd < 60 && Math.floor(time * 8) % 2 ? 0.35 : 1;
    }
    this.flames.visible = p.tur > 0;
    if (p.tur > 0) this.flames.scale.set(1, 1, 0.8 + 0.4 * Math.sin(time * 47) * Math.sin(time * 31));
    this.propeller.rotation.y = time * (moving || at.lift ? 22 : 5);
    this.aura.visible = mine || power;
    const { uPower, uMine } = this.aura.material.uniforms;
    uPower.value = power ? 1 : 0;
    uMine.value = mine ? 1 : 0;
    this.aura.rotation.y = -this.yaw;
    this.aura.scale.setScalar((power ? 2 : 1.35) * size);
    this.shade.visible = !shadows || at.lift > 0;
    this.shade.scale.setScalar(0.72 * size * (1 - Math.min(0.5, height * 0.12)));
  }

  /** Where a crown would sit. */
  top() {
    return this.tilt.position.y + (this.hat.visible ? 0.95 : 0.62) * this.tilt.scale.y;
  }

  remove() {
    this.parent.remove(this.root);
    for (const mesh of [this.bubble, this.aura]) mesh.material.dispose();
  }
}

export { looks };
