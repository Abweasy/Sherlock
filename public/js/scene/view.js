// Draws a "scene": anything with maze, info, players, bugs, traps, event,
// glitch, tick, start, me, isEaten(), playerAt() and bugAt(). Both the network
// Predictor and the title screen's Demo qualify.
import {
  ALIVE, BLACKOUT, OUT, OVERCLOCK, UNIT, W,
} from '../../../shared/constants.js';
import { eventOn } from '../../../shared/actors.js';
import { Avatar } from './avatar.js';
import { Board, CHUNK } from './board.js';
import * as cast from './cast.js';
import { Effects } from './effects.js';
import { Glitch } from './glitch.js';
import { THREE } from './kit.js';
import {
  glowMaterial, solidMaterial, studioLight, world,
} from './material.js';
import { Pickups } from './pickups.js';
import { Swarm } from './swarm.js';

const MIDDLE = (W - 1) / 2;
const FIELD = 34; // degrees, top to bottom
const HALF = THREE.MathUtils.degToRad(FIELD / 2);
const PITCH = THREE.MathUtils.degToRad(57); // how steeply we look down
const AHEAD = 2.4; // rows the camera looks past whoever it follows
const SUN = [-9, 17, -5];
const INTRO_SECONDS = 2;

/** From modest to lavish; the view steps down by itself if frames come slowly. */
const LEVELS = [
  { ratio: 1, shadows: 0, columns: 1 },
  { ratio: 1.5, shadows: 1024, columns: 2 },
  { ratio: 2, shadows: 2048, columns: 2 },
];

const ease = (t) => t * t * (3 - 2 * t);

export class View {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({
      canvas, antialias: true, alpha: true, powerPreference: 'high-performance',
    });
    this.renderer.setClearColor('#000000', 0);
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.autoClear = false;
    this.environment = studioLight(this.renderer);

    this.scene = new THREE.Scene();
    this.scene.environment = this.environment;
    this.scene.environmentIntensity = 0.5;
    this.camera = new THREE.PerspectiveCamera(FIELD, 1, 2, 160);
    this.sun = new THREE.DirectionalLight('#fff0d4', 2.9);
    this.sun.castShadow = true;
    this.sun.shadow.normalBias = 0.03;
    this.sun.shadow.bias = -0.0004;
    this.scene.add(this.sun, this.sun.target, new THREE.HemisphereLight('#dfe9ff', '#57402c', 0.7));

    this.board = new Board(this.renderer.capabilities.getMaxAnisotropy());
    this.glitch = new Glitch();
    this.pickups = new Pickups();
    this.swarm = new Swarm();
    this.effects = new Effects();
    this.avatars = new Map();
    this.crown = new THREE.Mesh(cast.crown(), solidMaterial());
    this.crown.castShadow = true;
    this.record = new THREE.Mesh(
      new THREE.PlaneGeometry(W + 1, 0.2).rotateX(-Math.PI / 2),
      glowMaterial(/* glsl */`
        void main() {
          float dash = step(0.45, fract(vAt.x * 24.0 - uTime * 0.6));
          gl_FragColor = vec4(vec3(1.0, 0.8, 0.2) * dash * 1.2, 1.0);
        }`),
    );
    this.record.position.set(MIDDLE, 0.04, 0);
    // Where a player who is out is about to drop a bug.
    this.aim = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2),
      glowMaterial(/* glsl */`
        uniform vec3 uTone;
        void main() {
          vec2 p = abs(vAt - 0.5) * 2.0;
          float edge = max(p.x, p.y);
          float corner = step(0.45, min(p.x, p.y)) * step(0.72, edge) * step(edge, 0.92);
          float dot = 1.0 - smoothstep(0.1, 0.16, length(p));
          gl_FragColor = vec4(uTone * (corner + dot) * (1.4 + 0.5 * sin(uTime * 9.0)), 1.0);
        }`, { uTone: { value: new THREE.Color() } }),
    );
    this.aim.visible = false;
    this.scene.add(
      this.board.group, this.glitch.group, this.pickups.group, this.swarm.group, this.effects.group, this.crown,
      this.record, this.aim,
    );

    const forced = Number(new URLSearchParams(location.search).get('q') || NaN);
    const phone = matchMedia('(pointer: coarse)').matches;
    this.level = Number.isInteger(forced) && LEVELS[forced] ? forced : phone ? 1 : 2;
    this.adapts = Number.isNaN(forced);
    this.pace = 0;
    this.paced = 0;

    this.best = 0; // row of the player's own record
    this.time = 0;
    this.dark = 0;
    this.zoom = 1;
    this.shift = 0; // slides the picture sideways, as a fraction of the width
    this.lift = 0; // and upwards
    this.spot = new THREE.Vector3();
    this.reset();
    this.resize();
  }

  /** Get every shader ready now, so that nothing stutters when it first appears. */
  async warm() {
    const model = new Avatar(this.scene);
    model.dress({ color: 0, name: 'A', hat: 1 });
    await this.renderer.compileAsync(this.scene, this.camera);
    model.remove();
  }

  /** Mark a tile, or nothing. */
  aimAt(tile, color = '#ffffff') {
    this.aim.visible = !!tile;
    if (!tile) return;
    this.aim.position.set(tile[0], 0.08, -tile[1]);
    this.aim.material.uniforms.uTone.value.set(color);
  }

  /** Forget the last maze. */
  reset({ intro = false } = {}) {
    this.at = null; // where the camera is looking: { x, row }
    this.aim.visible = false;
    this.intro = intro ? INTRO_SECONDS : 0;
    for (const avatar of this.avatars.values()) avatar.remove();
    this.avatars.clear();
    this.board.clear();
    this.pickups.clear();
    this.swarm.clear();
    this.effects.clear();
  }

  resize() {
    const { clientWidth: w, clientHeight: h } = this.canvas;
    const level = LEVELS[this.level];
    const ratio = Math.min(window.devicePixelRatio || 1, level.ratio);
    const key = `${w}x${h}@${ratio}/${this.level}`;
    if (!w || !h || key === this.size) return;
    this.size = key;
    this.width = w;
    this.height = h;
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    // Far enough back to take in the maze: all of it on a wide screen, most of
    // it on a phone held upright.
    const perUnit = 2 * Math.tan(HALF) * this.camera.aspect;
    this.span = this.camera.aspect < 0.85 ? 15 : W + 3;
    this.range = Math.max(27, this.span / perUnit);
    this.columns = this.range * perUnit > W + 6 ? level.columns : 0;
    const shadows = level.shadows > 0;
    this.renderer.shadowMap.enabled = shadows;
    this.sun.castShadow = shadows;
    if (shadows) {
      const reach = Math.max(17, this.range * 0.56);
      const { shadow } = this.sun;
      shadow.mapSize.set(level.shadows, level.shadows);
      shadow.map?.dispose();
      shadow.map = null;
      Object.assign(shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: 70 });
      shadow.camera.updateProjectionMatrix();
    }
    this.shadows = shadows;
  }

  /** Drop to a cheaper level when the machine cannot keep up. */
  #keepPace(ms) {
    if (!this.adapts || this.level === 0 || ms > 250) return;
    this.pace += ms;
    if (++this.paced < 100) return;
    if (this.pace / this.paced > 24) this.level--;
    this.pace = this.paced = 0;
  }

  /** The rows in sight, given where the camera looks. */
  #rows(range, pitch) {
    const height = range * Math.sin(pitch);
    const cot = (a) => 1 / Math.tan(a);
    return [height * (cot(pitch) - cot(pitch + HALF)), height * (cot(pitch - HALF) - cot(pitch))];
  }

  /** `focus` is what to follow: { x, row }. */
  draw(scene, focus, ms) {
    this.#keepPace(ms);
    this.resize();
    if (!this.width) return;
    const seconds = Math.min(ms, 100) / 1000;
    this.time += seconds;
    const { time } = this;

    // Camera.
    const own = scene.players.find((p) => p.id === scene.me);
    const half = this.span / 2;
    const slack = Math.max(0, MIDDLE + 1.6 - half);
    const goal = {
      x: MIDDLE + Math.max(-slack, Math.min(slack, focus.x - MIDDLE)) * (this.camera.aspect < 0.85 ? 1 : 0.12),
      row: focus.row + AHEAD,
    };
    if (!this.at || Math.abs(goal.row - this.at.row) > 45) this.at = goal;
    const follow = 1 - Math.exp(-seconds / 0.15);
    this.at.x += (goal.x - this.at.x) * follow;
    this.at.row += (goal.row - this.at.row) * follow;
    this.zoom += ((own?.air > 0 ? 1.09 : 1) - this.zoom) * (1 - Math.exp(-seconds / 0.2));
    this.intro = Math.max(0, this.intro - seconds);
    const sweep = ease(this.intro / INTRO_SECONDS);
    const range = this.range * this.zoom * (1 + sweep * 0.8);
    const pitch = PITCH + sweep * 0.42;
    const row = this.at.row + sweep * 9;
    const { shake } = this.effects;
    const wobble = [Math.sin(time * 77), Math.cos(time * 59), Math.sin(time * 67 + 1)].map((v) => v * shake * 0.35);
    this.camera.position.set(this.at.x + wobble[0], range * Math.sin(pitch) + wobble[1], -row + range * Math.cos(pitch) + wobble[2]);
    this.camera.lookAt(this.at.x + wobble[0] * 0.6, 0, -row + wobble[2] * 0.6);
    if (this.shift || this.lift) {
      this.camera.setViewOffset(this.width, this.height, -this.shift * this.width, this.lift * this.height, this.width, this.height);
    } else {
      this.camera.clearViewOffset();
    }
    this.camera.updateMatrixWorld();
    const [below, above] = this.#rows(range, pitch);
    this.low = row - below - 1.5 - Math.max(0, this.lift) * (below + above);
    this.high = row + above + 1.5;

    // Light. The sun moves in whole steps, so that shadows do not shimmer.
    const step = 2;
    const cx = Math.round(this.at.x / step) * step;
    const cz = Math.round((-row - (above - below) / 2) / step) * step;
    this.sun.target.position.set(cx, 0, cz);
    this.sun.position.set(cx + SUN[0] * 1.7, SUN[1] * 1.7, cz + SUN[2] * 1.7);
    this.sun.target.updateMatrixWorld();

    // What every material needs to know.
    const front = -scene.glitch / UNIT;
    world.uTime.value = time;
    world.uGlitch.value = front;
    const blackout = eventOn(scene, BLACKOUT);
    this.dark += ((blackout ? 1 : 0) - this.dark) * (1 - Math.exp(-seconds / 0.16));
    const flicker = blackout && scene.tick - scene.event.from < 26 && Math.floor(time * 17) % 2 ? 0.35 : 1;
    world.uDark.value = this.dark < 0.01 ? 0 : this.dark * flicker;
    if (world.uDark.value > 0) this.#lamps(scene);

    const { columns } = this;
    this.board.show(scene.maze, this.low, Math.min(this.high, this.low + CHUNK * 7), { columns, now: !this.board.chunks.size });
    this.board.animate(time, seconds, row, eventOn(scene, OVERCLOCK));
    this.glitch.place(front);
    const context = {
      time, seconds, low: Math.max(this.low, scene.glitch / UNIT - 2), high: this.high, shadows: this.shadows,
    };
    this.pickups.update(scene, context);
    const scared = own?.pow > 0 && !(own.pow < 45 && Math.floor(time * 9) % 2) ? 1 : 0;
    this.swarm.update(scene, { ...context, fear: scared });
    this.#people(scene, context);
    this.effects.step(seconds);
    this.record.visible = this.best > 10 && this.best > this.low && this.best < this.high && this.best > front;
    this.record.position.z = -this.best;

    this.renderer.setViewport(0, 0, this.width, this.height);
    this.renderer.setScissorTest(false);
    this.renderer.clear();
    this.renderer.render(this.scene, this.camera);
  }

  #lamps(scene) {
    const lamps = world.uLamps.value;
    lamps.forEach((lamp, i) => {
      const p = scene.players[i];
      if (!p || p.st !== ALIVE) {
        lamp.z = 0;
        return;
      }
      const at = scene.playerAt(p);
      const mine = p.id === scene.me || !scene.me;
      lamp.set(at.x / UNIT, -at.y / UNIT, (mine ? 4.2 : 1.9) + 0.12 * Math.sin(this.time * 9 + i));
    });
  }

  #people(scene, context) {
    let leader = null;
    let running = 0;
    for (const p of scene.players) {
      let avatar = this.avatars.get(p.id);
      if (!avatar) this.avatars.set(p.id, (avatar = new Avatar(this.scene)));
      const info = scene.info.get(p.id);
      if (info) avatar.dress(info);
      avatar.update(p, scene.playerAt(p), { ...context, mine: p.id === scene.me });
      if (p.st !== OUT) running++;
      if (p.st === ALIVE && p.y > (leader?.y ?? 0)) leader = p;
      if (p.st === ALIVE && p.tur > 0 && Math.random() < context.seconds * 50) {
        this.effects.burst(avatar.root.position.x, -avatar.root.position.z, ['#ffd93b', '#ff7a1c'], 1, { speed: 1, up: 2, size: 0.14, life: 0.4, height: 0.3 });
      }
    }
    for (const [id, avatar] of this.avatars) {
      if (scene.players.some((p) => p.id === id)) continue;
      avatar.remove();
      this.avatars.delete(id);
    }
    const best = leader && running > 1 ? this.avatars.get(leader.id) : null;
    this.crown.visible = !!best;
    if (best) {
      this.crown.position.copy(best.root.position);
      this.crown.position.y = best.top() + 0.28 + 0.05 * Math.sin(this.time * 4);
      this.crown.rotation.y = this.time * 1.6;
    }
  }

  /** Where something appears on the page, in CSS pixels. */
  project(x, row, height = 0) {
    const v = this.spot.set(x, height, -row).project(this.camera);
    return {
      x: (v.x * 0.5 + 0.5) * this.width,
      y: (0.5 - v.y * 0.5) * this.height,
      seen: v.z < 1 && Math.abs(v.x) < 1.02 && Math.abs(v.y) < 1.02,
    };
  }

  /** The tile under a point on the page. */
  pick(px, py) {
    const v = this.spot.set((px / this.width) * 2 - 1, 1 - (py / this.height) * 2, 0.5).unproject(this.camera);
    const from = this.camera.position;
    const t = from.y / (from.y - v.y);
    return [Math.round(from.x + (v.x - from.x) * t), Math.round(-(from.z + (v.z - from.z) * t))];
  }
}
