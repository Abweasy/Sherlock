// A player in the scene: whichever character they are, it chomps, leans, flips,
// freezes, grows, fades from sight and floats about in bubbles.
import {
  ALIVE, BUBBLED, DEAD, GIANT_TICKS, ORBIT_REACH, UNIT, W,
} from '../../../shared/constants.js';
import { colorsOf } from '../palette.js';
import * as cast from './cast.js';
import * as people from './characters.js';
import { THREE, box } from './kit.js';
import { glowMaterial, solidMaterial } from './material.js';

const PI = Math.PI;
export const YAW = [PI, PI / 2, 0, -PI / 2]; // up, right, down, left
const CHOMP = 1.25; // tiles per bite
const LEAP_HEIGHT = 3.4;
const DROP_SECONDS = 0.5;
const GIANT = 2.15; // times the usual size
const FLOAT = 0.95; // how high a bubble hangs
const CURSORS = 3;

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
    // Out of sight: friends can still make you out, rivals hardly.
    faint: solidMaterial({ transparent: true, opacity: 0.38, depthWrite: false }),
    hidden: solidMaterial({ transparent: true, opacity: 0.07, depthWrite: false }),
    ice: new THREE.MeshStandardMaterial({
      color: '#b5ecff', transparent: true, opacity: 0.4, roughness: 0.05, metalness: 0.15, depthWrite: false,
    }),
    iceBlock: box(1.24, 1.12, 1.24, 0.1, 2),
    sphere: new THREE.SphereGeometry(0.92, 32, 22),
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

const shieldMaterial = () => glowMaterial(/* glsl */`
  uniform vec3 uTone;
  uniform float uFade;
  void main() {
    float rim = pow(1.0 - abs(dot(normalize(vNormalView), normalize(vToEye))), 2.0);
    float lines = smoothstep(0.9, 1.0, sin(vAt.y * 60.0 + uTime * 5.0));
    gl_FragColor = vec4(uTone * (rim * 1.3 + 0.07 + lines * 0.16) * uFade, 1.0);
  }`, { uTone: { value: new THREE.Color('#5dff9a') }, uFade: { value: 1 } });

/** A soap bubble. `uLock` is 1 while it cannot be popped yet. */
const soapMaterial = () => glowMaterial(/* glsl */`
  uniform vec3 uTone;
  uniform float uLock;
  void main() {
    vec3 n = normalize(vNormalView);
    float facing = abs(dot(n, normalize(vToEye)));
    float rim = pow(1.0 - facing, 2.4);
    float film = facing * 7.0 + n.x * 2.0 + sin(vSpot.y * 5.0 + uTime * 1.7) * 0.8;
    vec3 rainbow = 0.55 + 0.45 * cos(film + vec3(0.0, 2.1, 4.2));
    float shine = pow(max(0.0, dot(n, normalize(vec3(-0.55, 0.75, 0.5)))), 26.0);
    float pulse = 0.85 + 0.15 * sin(uTime * 6.0);
    vec3 color = mix(uTone, rainbow, 0.55) * (rim * 1.5 + 0.09) * pulse + shine * 0.9;
    color = mix(color, vec3(1.0, 0.25, 0.3) * (rim * 1.7 + 0.12), uLock * 0.6);
    gl_FragColor = vec4(color, 1.0);
  }`, { uTone: { value: new THREE.Color() }, uLock: { value: 0 } });

const auraMaterial = () => glowMaterial(/* glsl */`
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
  }`, { uTone: { value: new THREE.Color() }, uPower: { value: 0 }, uMine: { value: 0 } });

/** Blinks a little before something runs out. */
const running = (left, time) => left > 0 && !(left < 45 && Math.floor(time * 9) % 2);

export class Avatar {
  constructor(parent) {
    const look = loadLooks();
    this.root = new THREE.Group();
    this.tilt = new THREE.Group(); // turns about the middle of the body
    this.body = new THREE.Group();
    this.jaw = this.#mesh(null);
    this.hinge = new THREE.Group();
    this.hinge.position.set(0, people.HINGE.y, people.HINGE.z);
    this.head = this.#mesh(null);
    this.head.position.z = -people.HINGE.z;
    this.eyes = this.#mesh(null);
    this.hat = this.#mesh(null);
    this.propeller = this.#mesh(cast.propeller());
    this.propeller.position.y = 0.37;
    this.tail = this.#mesh(null);
    this.tail.rotation.order = 'YXZ';
    this.hat.add(this.propeller);
    this.head.add(this.eyes, this.hat);
    this.hinge.add(this.head);
    this.body.add(this.jaw, this.hinge, this.tail);
    this.body.position.y = -0.4;
    this.tilt.add(this.body);
    this.root.add(this.tilt);
    this.flesh = [this.jaw, this.head, this.eyes, this.hat, this.propeller, this.tail];

    this.ice = new THREE.Mesh(look.iceBlock, look.ice);
    this.ice.renderOrder = 3;
    this.shield = new THREE.Mesh(look.sphere, shieldMaterial());
    this.shield.renderOrder = 4;
    this.bubble = new THREE.Mesh(look.sphere, soapMaterial());
    this.bubble.renderOrder = 4;
    this.flames = new THREE.Group();
    for (const x of [-0.24, 0.24]) {
      const flame = new THREE.Mesh(look.flame, look.fire);
      flame.position.set(x, 0.25, -0.42);
      this.flames.add(flame);
    }
    this.body.add(this.flames);
    this.cursors = new THREE.Group();
    for (let i = 0; i < CURSORS; i++) this.cursors.add(this.#mesh(cast.cursor()));
    this.shade = new THREE.Mesh(look.disc, look.shade);
    this.shade.position.y = 0.02;
    this.aura = new THREE.Mesh(look.disc, auraMaterial());
    this.aura.position.y = 0.05;
    this.root.add(this.ice, this.shield, this.bubble, this.cursors, this.aura, this.shade);
    this.parent = parent;
    parent.add(this.root);
    this.yaw = YAW[0];
    this.spin = 0;
    this.phase = 0;
    this.open = 0;
    this.pace = 0; // how fast it is running, smoothly
    this.squish = 0;
    this.squishing = 0;
    this.grown = 1;
    this.float = 0; // 1 when afloat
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

  dress({ color, name, hat, ch = 0 }) {
    const look = `${color}|${name}|${hat}|${ch}`;
    if (look === this.look) return;
    this.look = look;
    this.ch = ch;
    this.build = people.buildOf(ch);
    this.jaw.geometry = people.jaw(ch, color);
    this.head.geometry = people.head(ch, color, [...name][0] ?? '?', !hat);
    this.eyes.geometry = people.eyes(ch, 'open');
    const { pivot, hat: spot } = this.build;
    this.tail.visible = !!pivot;
    if (pivot) {
      this.tail.geometry = people.tail(ch, color);
      this.tail.position.set(...pivot);
    }
    this.hat.position.set(0, spot.y, spot.z);
    this.hat.visible = hat > 0;
    if (hat) this.hat.geometry = cast.hat(hat);
    this.propeller.visible = hat === cast.PROPELLER;
    const tone = colorsOf(color).top;
    this.aura.material.uniforms.uTone.value.set(tone);
    this.bubble.material.uniforms.uTone.value.set(tone);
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

  #finish(look) {
    for (const mesh of this.flesh) {
      mesh.material = look;
      mesh.castShadow = !look.transparent;
    }
  }

  /**
   * `p` is the player and `at` where to draw them; see Trail.at(). `mine` is
   * for people on this device, and `friend` for anyone on their side.
   */
  update(p, at, {
    time, seconds, mine, friend = mine, shadows,
  }) {
    const afloat = p.st === BUBBLED;
    const shown = p.st === ALIVE || afloat;
    this.root.visible = shown;
    if (!shown) {
      this.last = null;
      if (p.st === DEAD) this.drop = DROP_SECONDS;
      return;
    }
    const ease = (rate) => Math.min(1, seconds * rate);
    const { x, size } = tunnel(at.x / UNIT);
    const y = at.y / UNIT;
    const step = this.last ? Math.hypot(x - this.last.x, y - this.last.y) : 0;
    this.last = { x, y };
    if (step < 2 && !afloat) this.phase += step / CHOMP;
    const moving = step > 0.004 && at.lift === 0 && !afloat;
    this.pace += ((moving || at.lift > 0 ? 1 : 0) - this.pace) * ease(7);
    this.float += ((afloat ? 1 : 0) - this.float) * ease(afloat ? 5 : 16);

    // Mouth.
    const power = p.pow > 0;
    const giant = p.big > 0;
    const wide = power || giant ? 0.95 : 0.68;
    let bite = moving ? 0.08 + wide * (0.5 - 0.5 * Math.cos(this.phase * PI * 2)) : 0.05 + 0.03 * Math.sin(time * 3);
    if (at.lift > 0) bite = 0.7;
    if (afloat) bite = 0.16 + 0.12 * Math.sin(time * 2.2 + p.id);
    this.open += (bite - this.open) * ease(24);
    this.hinge.rotation.x = -this.open;

    // Facing, with a lean into turns.
    const before = this.yaw;
    this.yaw = afloat
      ? this.yaw + seconds * 0.5
      : turnTowards(this.yaw, YAW[at.face], 1 - Math.exp(-seconds / 0.075));
    const turning = seconds > 0 && !afloat ? (this.yaw - before) / seconds : 0;
    this.spin += (Math.max(-1, Math.min(1, turning / 14)) - this.spin) * ease(14);
    this.root.rotation.y = this.yaw;

    // Leaps, falls and floating.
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
    const bob = Math.sin(time * 2.4 + p.id * 1.7);
    height += this.float * (FLOAT + 0.1 * bob);
    this.squishing += (-this.squish * 320 - this.squishing * 15) * Math.min(seconds, 0.03);
    this.squish += this.squishing * Math.min(seconds, 0.03);
    const stretch = 1 + this.squish + (at.lift > 0 && at.lift < 0.3 ? 0.18 : 0);
    const full = giant ? GIANT * (p.big > GIANT_TICKS - 12 ? 0.85 + 0.15 * Math.cos(time * 60) : 1) : 1;
    this.grown += (full - this.grown) * ease(9);
    const big = size * this.grown * (power ? 1.2 + 0.04 * Math.sin(time * 16) : 1) * (1 - 0.24 * this.float);
    this.tilt.scale.set(big * (2 - stretch) ** 0.5, big * stretch, big * (2 - stretch) ** 0.5);
    this.tilt.position.y = 0.4 * big * stretch + height;
    this.tilt.rotation.set(
      flip + (p.tur > 0 ? 0.16 : 0) + this.float * 0.28 * bob, 0, this.spin * -0.28 + this.float * 0.3 * Math.sin(time * 1.3 + p.id),
    );
    this.root.position.set(x, 0, -y);
    this.#swing(time);

    this.#mood(p, { time, seconds, afloat, power, giant, friend });
    this.ice.visible = p.frz > 0;
    if (p.frz > 0) {
      this.ice.scale.setScalar(this.grown);
      this.ice.position.y = 0.5 * this.grown;
      this.ice.rotation.y = Math.sin(time * 40) * 0.02 * Math.max(0, 12 - p.frz);
    }
    this.shield.visible = p.shd > 0 && !afloat;
    if (p.shd > 0) {
      this.shield.scale.setScalar(size * this.grown * (1 + 0.03 * Math.sin(time * 5)));
      this.shield.position.y = 0.48 * this.grown + height;
      this.shield.material.uniforms.uFade.value = p.shd < 60 && Math.floor(time * 8) % 2 ? 0.35 : 1;
    }
    this.bubble.visible = this.float > 0.1;
    if (this.bubble.visible) {
      const wobble = 0.045 * Math.sin(time * 5.1 + p.id);
      const swell = 0.6 + 0.42 * this.float;
      this.bubble.scale.set(swell * (1 + wobble), swell * (1 - wobble), swell * (1 + wobble));
      this.bubble.position.y = height + 0.36;
      this.bubble.material.uniforms.uLock.value = p.bub > 0 ? 1 : 0;
    }
    this.flames.visible = p.tur > 0;
    if (p.tur > 0) this.flames.scale.set(1, 1, 0.8 + 0.4 * Math.sin(time * 47) * Math.sin(time * 31));
    this.propeller.rotation.y = time * (moving || at.lift ? 22 : 5);
    this.#circle(p, time);
    this.aura.visible = (mine || power) && !(p.clk > 0 && !friend);
    const { uPower, uMine } = this.aura.material.uniforms;
    uPower.value = power ? 1 : 0;
    uMine.value = mine ? 1 : 0;
    this.aura.rotation.y = -this.yaw;
    this.aura.scale.setScalar((power ? 2 : 1.35) * size * this.grown);
    this.shade.visible = (!shadows || at.lift > 0 || afloat) && !(p.clk > 0 && !friend);
    this.shade.scale.setScalar(0.72 * size * this.grown * (1 - Math.min(0.5, height * 0.12)));
  }

  /** Capes stream, tails wag and clockwork winds down. */
  #swing(time) {
    if (!this.build?.pivot) return;
    const {
      rest = 0, lift = 0, sway = 0, flutter = 0, wag = 0, crank = 0,
    } = this.build.swing;
    const { rotation } = this.tail;
    rotation.x = rest + lift * this.pace + flutter * Math.sin(time * 11) * (0.25 + 0.75 * this.pace) + this.float * 0.2 * Math.sin(time * 1.9);
    rotation.y = -this.spin * sway + wag * Math.sin(this.phase * PI * 2 + time * 1.6);
    rotation.z = crank ? this.phase * crank * PI : -this.spin * sway * 0.4;
  }

  #mood(p, {
    time, seconds, afloat, power, giant, friend,
  }) {
    this.blinkAt -= seconds;
    if (this.blinkAt < -0.12) this.blinkAt = 1.5 + Math.random() * 4;
    const frozen = p.frz > 0;
    let mood = this.blinkAt < 0 ? 'shut' : 'open';
    if (power || giant) mood = 'angry';
    if (frozen || (afloat && p.bub > 0)) mood = 'dizzy';
    this.eyes.geometry = people.eyes(this.ch, mood);
    const flash = p.inv > 0 && Math.floor(time * 11) % 2 === 0;
    const ending = (power && !running(p.pow, time)) || (giant && !running(p.big, time));
    let look = flash || ending ? looks.pale : looks.plain;
    if (frozen) look = looks.icy;
    if (p.clk > 0 && running(p.clk, time)) look = friend ? looks.faint : looks.hidden;
    this.#finish(look);
  }

  #circle(p, time) {
    this.cursors.visible = p.orb > 0 && running(p.orb, time);
    if (!this.cursors.visible) return;
    this.cursors.rotation.y = -this.yaw;
    this.cursors.children.forEach((mesh, i) => {
      const a = time * 4 + (i / CURSORS) * PI * 2;
      const reach = (ORBIT_REACH / UNIT) * 0.86;
      mesh.position.set(Math.cos(a) * reach, 0.62 + 0.08 * Math.sin(time * 6 + i * 2), -Math.sin(a) * reach);
      mesh.rotation.y = a + 0.4;
      mesh.scale.setScalar(1 - 0.18 * Math.max(0, Math.sin(time * 9 + i * 2)));
    });
  }

  /** Where a crown would sit. */
  top() {
    return this.tilt.position.y + (this.hat.visible ? 0.95 : 0.62) * this.tilt.scale.y;
  }

  remove() {
    this.parent.remove(this.root);
    for (const mesh of [this.shield, this.bubble, this.aura]) mesh.material.dispose();
  }
}
