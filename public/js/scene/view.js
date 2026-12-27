// Draws a "scene": anything with maze, info, players, bugs, things, embers,
// event, slow, glitch, tick, start, coop, ours, isEaten(), playerAt() and
// bugAt(). Both the network Predictor and the title screen's Demo qualify.
import {
  ALIVE, BLACKOUT, OUT, OVERCLOCK, UNIT, W,
} from '../../../shared/constants.js';
import { dropAt, eventOn } from '../../../shared/actors.js';
import { LEVEL_ROWS } from '../../../shared/maze.js';
import { Air } from './air.js';
import { Avatar } from './avatar.js';
import { Board, CHUNK } from './board.js';
import * as cast from './cast.js';
import { Effects } from './effects.js';
import { Glitch } from './glitch.js';
import { THREE } from './kit.js';
import { LOOKS } from './levels.js';
import {
  glowMaterial, solidMaterial, studioLight, world,
} from './material.js';
import { Pickups } from './pickups.js';
import { Swarm } from './swarm.js';
import { Things } from './things.js';

const MIDDLE = (W - 1) / 2;
const FIELD = 34; // degrees, top to bottom
const HALF = THREE.MathUtils.degToRad(FIELD / 2);
const PITCH = THREE.MathUtils.degToRad(57); // how steeply we look down
const AHEAD = 2.4; // rows the camera looks past whoever it follows
const ROOM = [2.4, 3.2]; // rows it keeps in sight below and above them
const SHARED_ROOM = [0.26, 0.24]; // the same for two on one screen, as parts of the picture: clear of the buttons and scores
const FOLLOW = 0.26; // seconds it takes to catch up, more or less
const SUN = [-9, 17, -5];
const INTRO_SECONDS = 2.4;
const DUSK = 0.7; // seconds for the light to change from one level to the next
const GLOOM = 0.82; // how dark a dark level is

/** From modest to lavish; the view steps down by itself if frames come slowly. */
const QUALITY = [
  { ratio: 1, shadows: 0, columns: 1 },
  { ratio: 1.5, shadows: 1024, columns: 2 },
  { ratio: 2, shadows: 2048, columns: 2 },
];

const ease = (t) => t * t * (3 - 2 * t);
const between = (v, low, high) => Math.max(low, Math.min(high, v));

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
    this.camera = new THREE.PerspectiveCamera(FIELD, 1, 2, 160);
    this.sun = new THREE.DirectionalLight();
    this.sun.castShadow = true;
    this.sun.shadow.normalBias = 0.03;
    this.sun.shadow.bias = -0.0004;
    this.sky = new THREE.HemisphereLight();
    this.scene.add(this.sun, this.sun.target, this.sky);
    this.tone = new THREE.Color();

    this.board = new Board(this.renderer.capabilities.getMaxAnisotropy());
    this.glitch = new Glitch();
    this.pickups = new Pickups();
    this.swarm = new Swarm();
    this.things = new Things();
    this.air = new Air();
    this.effects = new Effects();
    this.onWake = () => {}; // told where a mimic bares its teeth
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
      this.board.group, this.glitch.group, this.pickups.group, this.swarm.group, this.things.group, this.effects.group,
      this.air.group, this.crown, this.record, this.aim,
    );

    const forced = Number(new URLSearchParams(location.search).get('q') || NaN);
    const phone = matchMedia('(pointer: coarse)').matches;
    this.quality = Number.isInteger(forced) && QUALITY[forced] ? forced : phone ? 1 : 2;
    this.adapts = Number.isNaN(forced);
    this.pace = 0;
    this.paced = 0;

    this.best = 0; // row of the player's own record
    this.time = 0;
    this.dark = 0;
    this.zoom = 1;
    this.lit = false; // whether the light has been set for this maze yet
    this.shift = 0; // slides the picture sideways, as a fraction of the width
    this.lift = 0; // and upwards
    this.spot = new THREE.Vector3();
    this.reset();
    this.resize();
  }

  /** Get every shader ready now, so that nothing stutters when it first appears. */
  async warm() {
    const model = new Avatar(this.scene);
    model.dress({ color: 0, name: 'A', hat: 1, ch: 0 });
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
    this.lit = false;
    this.zoom = 1;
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
    const level = QUALITY[this.quality];
    const ratio = Math.min(window.devicePixelRatio || 1, level.ratio);
    const key = `${w}x${h}@${ratio}/${this.quality}`;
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
    if (!this.adapts || this.quality === 0 || ms > 250) return;
    this.pace += ms;
    if (++this.paced < 100) return;
    if (this.pace / this.paced > 24) this.quality--;
    this.pace = this.paced = 0;
  }

  /** The rows in sight, given where the camera looks. */
  #rows(range, pitch) {
    const height = range * Math.sin(pitch);
    const cot = (a) => 1 / Math.tan(a);
    return [height * (cot(pitch) - cot(pitch + HALF)), height * (cot(pitch - HALF) - cot(pitch))];
  }

  /** Point the camera so that everyone in `spots` is in sight. Returns where that is. */
  #aimCamera(spots, seconds, airborne) {
    const [below, above] = this.#rows(this.range, PITCH);
    const [xs, rows] = [spots.map((s) => s.x), spots.map((s) => s.row)];
    const [left, right, low, high] = [Math.min(...xs), Math.max(...xs), Math.min(...rows), Math.max(...rows)];
    const [under, over] = spots.length > 1 ? SHARED_ROOM.map((part) => part * (below + above)) : ROOM;
    const apart = Math.max((high - low + under + over) / (below + above), (right - left + 3) / this.span);
    const zoom = Math.max(apart, 1) * (airborne ? 1.05 : 1);
    if (!this.at) this.zoom = zoom;
    this.zoom += (zoom - this.zoom) * (1 - Math.exp(-seconds / 0.45));

    const upright = this.camera.aspect < 0.85;
    const slack = Math.max(0, MIDDLE + 1.6 - (this.span / 2) * this.zoom);
    const goal = {
      x: MIDDLE + between((left + right) / 2 - MIDDLE, -slack, slack) * (upright ? 1 : 0.12),
      // A little ahead of them, unless that would leave somebody out.
      row: between((low + high) / 2 + AHEAD, high + over - above * this.zoom, low - under + below * this.zoom),
    };
    if (!this.at || Math.abs(goal.row - this.at.row) > 45) this.at = goal;
    const follow = 1 - Math.exp(-seconds / FOLLOW);
    this.at.x += (goal.x - this.at.x) * follow;
    this.at.row += (goal.row - this.at.row) * follow;
  }

  #placeCamera(seconds) {
    const { time } = this;
    this.intro = Math.max(0, this.intro - seconds);
    const sweep = ease(this.intro / INTRO_SECONDS);
    const range = this.range * this.zoom * (1 + sweep * 0.8);
    const pitch = PITCH + sweep * 0.42;
    const row = this.at.row + sweep * 9;
    const { shake } = this.effects;
    const wobble = [Math.sin(time * 61), Math.cos(time * 47), Math.sin(time * 53 + 1)].map((v) => v * shake * 0.2);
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
    // The sun moves in whole steps, so that shadows do not shimmer.
    const step = 2;
    const cx = Math.round(this.at.x / step) * step;
    const cz = Math.round((-row - (above - below) / 2) / step) * step;
    this.sun.target.position.set(cx, 0, cz);
    this.sun.position.set(cx + SUN[0] * 1.7, SUN[1] * 1.7, cz + SUN[2] * 1.7);
    this.sun.target.updateMatrixWorld();
    return row;
  }

  /** Every level has a light of its own, and one passes into the next. */
  #light({ maze }, row, seconds) {
    const { light } = LOOKS[maze.levelAt(row + 3)];
    const part = this.lit ? 1 - Math.exp(-seconds / DUSK) : 1;
    this.lit = true;
    const { sun, sky, scene } = this;
    const near = (from, to) => from + (to - from) * part;
    sun.color.lerp(this.tone.set(light.sun), part);
    sun.intensity = near(sun.intensity, light.power);
    sky.color.lerp(this.tone.set(light.sky), part);
    sky.groundColor.lerp(this.tone.set(light.earth), part);
    sky.intensity = near(sky.intensity, light.fill);
    scene.environmentIntensity = near(scene.environmentIntensity, light.shine);
  }

  /** What every material needs to know. Returns whether anyone needs a lamp. */
  #tellMaterials(scene, front, row, seconds) {
    const { time } = this;
    world.uTime.value = time;
    world.uGlitch.value = front;
    const blackout = eventOn(scene, BLACKOUT);
    this.dark += ((blackout ? 1 : 0) - this.dark) * (1 - Math.exp(-seconds / 0.2));
    const flicker = blackout && scene.tick - scene.event.from < 26 && Math.floor(time * 17) % 2 ? 0.35 : 1;
    world.uDark.value = this.dark < 0.01 ? 0 : this.dark * flicker;
    const drop = dropAt(scene, row * UNIT) ? 1 : 0;
    world.uDrop.value += (drop - world.uDrop.value) * (1 - Math.exp(-seconds / 0.12));

    const { maze } = scene;
    const gloomy = [this.low, this.high].map((y) => maze.levelOf(y)).find((n) => maze.rulesAt(n * LEVEL_ROWS).dark);
    if (gloomy === undefined) world.uGloom.value.z = 0;
    else world.uGloom.value.set(0.5 - gloomy * LEVEL_ROWS, 0.5 - (gloomy + 1) * LEVEL_ROWS, GLOOM);
    return world.uDark.value > 0 || gloomy !== undefined;
  }

  /** `spots` are what to keep in sight, each { x, row }. The first matters most. */
  draw(scene, spots, ms) {
    this.#keepPace(ms);
    this.resize();
    if (!this.width) return;
    const seconds = Math.min(ms, 100) / 1000;
    this.time += seconds;
    const { time } = this;
    const { ours } = scene;

    this.#aimCamera(spots, seconds, ours.some((p) => p.air > 0));
    const row = this.#placeCamera(seconds);
    this.#light(scene, row, seconds);
    const front = -scene.glitch / UNIT;
    if (this.#tellMaterials(scene, front, row, seconds)) this.#lamps(scene);

    const { columns } = this;
    this.board.show(scene.maze, this.low, Math.min(this.high, this.low + CHUNK * 7), { columns, now: !this.board.chunks.size });
    this.board.animate(time, seconds, eventOn(scene, OVERCLOCK));
    this.glitch.place(front);
    const context = {
      time,
      seconds,
      low: Math.max(this.low, scene.glitch / UNIT - 2),
      high: this.high,
      shadows: this.shadows,
      runner: spots[0],
      // Bugs turn blue for as long as somebody here can bite them.
      scared: ours.some((p) => p.pow > 0 && !(p.pow < 45 && Math.floor(time * 7) % 2)),
      sign: (x, y, what) => (what === 'wake' ? this.onWake(x, y) : this.effects.sign(x, y, what)),
    };
    this.pickups.update(scene, context);
    this.swarm.update(scene, context);
    this.things.update(scene, context);
    this.#people(scene, context);
    this.effects.step(seconds);
    this.air.update(scene.maze, {
      row, seconds, time, scale: (this.height * this.renderer.getPixelRatio()) / (2 * Math.tan(HALF)),
    });
    this.record.visible = this.best > 10 && this.best > this.low && this.best < this.high && this.best > -front;
    this.record.position.z = -this.best;

    this.renderer.setViewport(0, 0, this.width, this.height);
    this.renderer.setScissorTest(false);
    this.renderer.clear();
    this.renderer.render(this.scene, this.camera);
  }

  /** Everybody carries a lamp in the dark, and friends' lamps shine for you as well. */
  #lamps(scene) {
    const lamps = world.uLamps.value;
    lamps.forEach((lamp, i) => {
      const p = scene.players[i];
      if (!p || p.st === OUT || !(p.x || p.y)) {
        lamp.z = 0;
        return;
      }
      const at = scene.playerAt(p);
      const friend = scene.coop || !scene.ours.length || scene.ours.includes(p);
      const reach = p.st !== ALIVE ? 1.8 : friend ? 4.6 : 2;
      lamp.set(at.x / UNIT, -at.y / UNIT, reach + 0.12 * Math.sin(this.time * 9 + i));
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
      const mine = scene.ours.includes(p);
      avatar.update(p, scene.playerAt(p), { ...context, mine, friend: mine || scene.coop });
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
    const best = leader && running > 1 && !scene.coop ? this.avatars.get(leader.id) : null;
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
