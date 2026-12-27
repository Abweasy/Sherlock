// Small 3D pictures for the page: icons, mirrors, the logo, the podium. They
// are drawn on the maze's own canvas just before the maze is, and copied.
import {
  ALIVE, DOWN, UNIT, W,
} from '../../shared/constants.js';
import { TIMERS } from '../../shared/actors.js';
import { Avatar } from './scene/avatar.js';
import * as cast from './scene/cast.js';
import { portrait } from './scene/characters.js';
import { Effects } from './scene/effects.js';
import { Kit, THREE, glyph, loft, relief } from './scene/kit.js';
import { solidMaterial, world } from './scene/material.js';

const ICON = 144; // pixels
const JOBS_PER_FRAME = 3;
const FIELD = 22;
const LOGO = [['O', 0], ['V', 7], ['E', 2], ['R', 4], ['R', 1], ['U', 5], ['N', 3]];
const STEPS = [[0, 1.55], [-1.75, 1.15], [1.75, 0.85]]; // podium: across, height
const CONFETTI = ['#ff5a46', '#ffd93b', '#49c4ff', '#b9f04a', '#ff8fd0'];
const TEAM_STEP = 0.5; // a team shares one low stage
const TEAM_SEATS = [[], [0], [-0.85, 0.85], [-1.55, 0, 1.55], [-2.1, -0.7, 0.7, 2.1]];

/** Someone with nothing going on. */
const resting = {
  id: 0, st: ALIVE, bub: 0, ...Object.fromEntries(TIMERS.map((timer) => [timer, 0])),
};

export class Studio {
  constructor(view) {
    this.view = view;
    this.scene = new THREE.Scene();
    this.scene.environment = view.environment;
    this.scene.environmentIntensity = 0.6;
    const key = new THREE.DirectionalLight('#fff1d6', 2.7);
    key.position.set(-4, 7, 6);
    this.scene.add(key, new THREE.HemisphereLight('#e6ecff', '#6b5138', 0.9));
    this.camera = new THREE.PerspectiveCamera(FIELD, 1, 0.5, 80);
    this.material = solidMaterial();
    this.jobs = [];
    this.sets = {};

    this.prop = new THREE.Mesh(undefined, this.material);
    this.#set('icon').add(this.prop);

    this.letters = LOGO.map(([letter, color], i) => {
      const mesh = new THREE.Mesh(cast.letterKey(color, letter), this.material);
      mesh.position.x = (i - (LOGO.length - 1) / 2) * 1.06;
      this.#set('logo').add(mesh);
      return mesh;
    });

    this.models = []; // whoever stands in front of each mirror: { avatar, twirl }
    this.#set('mirror');

    this.#set('podium');
    this.stands = STEPS.map(([x, height], i) => {
      const stand = new THREE.Mesh(podiumStep(i + 1, height), this.material);
      stand.position.x = x;
      this.sets.podium.add(stand);
      return stand;
    });
    this.stage = new THREE.Mesh(podiumStep('', TEAM_STEP, 5.4), this.material);
    this.sets.podium.add(this.stage);
    this.party = new Effects();
    this.sets.podium.add(this.party.group);
    this.winners = [];
    this.last = 0;
  }

  #set(name) {
    if (!this.sets[name]) {
      this.sets[name] = new THREE.Group();
      this.scene.add(this.sets[name]);
    }
    return this.sets[name];
  }

  warm() {
    return this.view.renderer.compileAsync(this.scene, this.camera);
  }

  /** Photograph one set. `width` and `height` are how much of it must fit. */
  #shoot(name, canvas, { pitch, yaw = 0, look = [0, 0, 0], width, height }, pixels) {
    const { renderer } = this.view;
    const { domElement } = renderer;
    const ratio = renderer.getPixelRatio();
    let w = pixels ?? canvas.clientWidth * ratio;
    let h = pixels ?? canvas.clientHeight * ratio;
    const fit = Math.min(1, domElement.width / w, domElement.height / h);
    w = Math.floor(w * fit);
    h = Math.floor(h * fit);
    if (!w || !h) return;
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;

    const tan = Math.tan(THREE.MathUtils.degToRad(FIELD / 2));
    const distance = Math.max(height, (width * h) / w) / 2 / tan;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.camera.position.set(
      look[0] + Math.sin(yaw) * Math.cos(pitch) * distance,
      look[1] + Math.sin(pitch) * distance,
      look[2] + Math.cos(yaw) * Math.cos(pitch) * distance,
    );
    this.camera.lookAt(...look);
    for (const key of Object.keys(this.sets)) this.sets[key].visible = key === name;

    // No glitch and no darkness in here. The maze sets these again itself.
    world.uGlitch.value = 1e4;
    world.uDark.value = 0;
    world.uGloom.value.z = 0;
    renderer.setViewport(0, 0, w / ratio, h / ratio);
    renderer.setScissor(0, 0, w / ratio, h / ratio);
    renderer.setScissorTest(true);
    renderer.clear();
    renderer.render(this.scene, this.camera);
    renderer.setScissorTest(false);
    const g = canvas.getContext('2d');
    g.clearRect(0, 0, w, h);
    g.drawImage(domElement, 0, domElement.height - h, w, h, 0, 0, w, h);
  }

  /** Draw a model as a still picture, in the next frame or two. */
  icon(canvas, geometry, { pitch = 0.8, yaw = 0.35, size = 1.3, look = 0.15 } = {}) {
    this.jobs = this.jobs.filter((job) => job.canvas !== canvas);
    this.jobs.push({ canvas, geometry, shot: { pitch, yaw, look: [0, look, 0], width: size, height: size } });
  }

  /** Turn whoever is in front of a mirror round once, to show off something new. */
  spin(n = 0) {
    if (this.models[n]) this.models[n].twirl = 1;
  }

  /** Put the first three on the podium, or a whole team on its stage. */
  seat(standings, team = false) {
    for (const { avatar } of this.winners) avatar.remove();
    this.party.clear();
    const all = standings.slice(0, team ? 4 : 3);
    this.team = team;
    this.winners = all.map((s, i) => {
      const avatar = new Avatar(this.sets.podium);
      avatar.dress(s);
      const [x, height] = team ? [TEAM_SEATS[all.length][i], TEAM_STEP] : STEPS[i];
      return {
        avatar, x, height, hop: Math.random(),
      };
    });
    this.stage.visible = team;
    this.stands.forEach((stand, i) => (stand.visible = !team && i < this.winners.length));
    this.nextParty = 0.3;
  }

  /**
   * Once per frame, before the maze is drawn. `logo` and `podium` are canvases,
   * and `mirrors` a list of { canvas, look }.
   */
  work({ logo, mirrors = [], podium }) {
    const time = performance.now() / 1000;
    const seconds = Math.min(0.1, time - this.last);
    this.last = time;
    world.uTime.value = time;
    for (const { canvas, geometry, shot } of this.jobs.splice(0, JOBS_PER_FRAME)) {
      this.prop.geometry = geometry;
      this.#shoot('icon', canvas, shot, ICON);
    }
    if (logo) this.#logo(logo, time);
    mirrors.forEach(({ canvas, look }, i) => this.#mirror(i, canvas, look, time, seconds));
    if (podium) this.#podium(podium, time, seconds);
  }

  #logo(canvas, time) {
    // Somebody is typing the name, over and over.
    const at = (time * 5) % (LOGO.length + 9);
    this.letters.forEach((key, i) => {
      const press = Math.max(0, 1 - Math.abs(at - i - 0.5) * 1.3);
      key.position.y = -press * 0.28 + 0.03 * Math.sin(time * 2 + i * 0.8);
      key.rotation.z = 0.02 * Math.sin(time * 1.4 + i);
    });
    this.#shoot('logo', canvas, { pitch: 1.05, look: [0, 0.3, -0.02], width: 7.9, height: 1.7 });
  }

  #pose(avatar, at, height, time, seconds, { yaw = 0, lift = 0 } = {}) {
    avatar.update(resting, { x: ((W - 1) / 2) * UNIT, y: 0, face: DOWN, lift }, {
      time, seconds, mine: false, shadows: false,
    });
    avatar.root.position.set(at, height, 0);
    avatar.root.rotation.y += yaw;
  }

  #mirror(n, canvas, look, time, seconds) {
    const model = (this.models[n] ??= { avatar: new Avatar(this.sets.mirror), twirl: 0 });
    model.avatar.dress(look);
    model.twirl = Math.max(0, model.twirl - seconds * 1.6);
    const turn = model.twirl ** 2 * Math.PI * 2;
    this.#pose(model.avatar, 0, 0, time, seconds, { yaw: Math.sin(time * 0.9 + n * 2) * 0.55 + turn });
    this.models.forEach(({ avatar }, i) => (avatar.root.visible = i === n));
    this.#shoot('mirror', canvas, { pitch: 0.42, look: [0, 0.66, 0], width: 1.75, height: 1.8 });
  }

  #podium(canvas, time, seconds) {
    this.winners.forEach((w, i) => {
      // Winners cannot keep still, and in a team they all are.
      const lively = this.team || !i;
      w.hop = (w.hop + seconds / (lively ? 1.5 : 2.6)) % 1;
      const jump = Math.max(0, 1 - Math.abs(w.hop - 0.2) * 5);
      this.#pose(w.avatar, w.x, w.height, time, seconds, { yaw: Math.sin(time * 1.3 + i) * 0.35 });
      w.avatar.root.position.y += Math.sin((jump * Math.PI) / 2) * (lively ? 0.5 : 0.16);
    });
    this.nextParty -= seconds;
    if (this.nextParty < 0) {
      this.nextParty = 1.7;
      for (const x of [-2.6, 2.6]) this.party.burst(x, -0.6, CONFETTI, 26, { speed: 1.6, up: 10, size: 0.11, life: 2, height: 0.2 });
    }
    this.party.step(seconds);
    this.#shoot('podium', canvas, {
      pitch: 0.2, look: [0, this.team ? 1.05 : 1.5, 0], width: 5.6, height: this.team ? 2.5 : 3.35,
    });
  }
}

/** A block with its place on the front, or a stage without one. */
function podiumStep(place, height, width = 1.6) {
  const k = new Kit();
  const top = ['#ffc933', '#d5dde6', '#e09a5a'][place - 1] ?? '#ffc933';
  const inner = width - 0.1;
  k.add(loft([[0, width, 1.4, 0.16], [height - 0.08, width, 1.4, 0.16], [height, inner, 1.3, 0.14], [height, inner, 1.3, 0.14]]), top, { rough: 0.3, metal: 0.25 });
  if (place) k.add(relief(glyph(String(place)), 0.5, 0.06), '#3b2f1c', { at: [0, height - 0.42, 0.69], turn: [Math.PI / 2, 0, 0], rough: 0.5 });
  return k.geometry();
}

/** Every picture the guide needs, by name. */
export const PICTURES = {
  player: (ch, color = 0) => [portrait(ch, color), {
    yaw: 0.45, pitch: 0.4, size: 1.5, look: 0.42,
  }],
  dot: () => [cast.dot(), { size: 0.62, look: 0 }],
  power: () => [cast.powerChip(), { size: 1.15, look: 0 }],
  mystery: () => [cast.mysteryKey(), { size: 1.15, look: 0, pitch: 0.6 }],
  pad: () => [cast.padTop(), { size: 1.2 }],
  item: (n) => [cast.itemKey(n), { size: 1.3, yaw: 0.12, pitch: 0.95, look: 0.27 }],
  bug: (kind) => [cast.bug(kind, 0), {
    size: 1.5, yaw: 0.6, pitch: 0.7, look: 0.25,
  }],
  crate: () => [cast.crate(), { size: 1.2, look: 0.38 }],
  heart: () => [cast.heart(), {
    size: 1.05, look: 0, pitch: 0.25, yaw: 0.3,
  }],
};

