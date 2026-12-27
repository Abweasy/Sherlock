// Turns what happens in the maze into sights, sounds and words.
import { tileAt } from '../../shared/actors.js';
import {
  CAPTAIN, NINJA, ASTRONAUT, ROBOT, KAIJU, CAPYBARA, POPSTAR, CHARACTERS,
} from '../../shared/characters.js';
import {
  UNIT, DX, DY, ALIVE, DRIFTER, FUSE,
} from '../../shared/constants.js';
import {
  DEL, SHIFT, TAB, UNDO, INS, BREAK, ALL, PAUSE, CAPS, CTRL, ALT, HOME, LINK, MOUSE, ITEMS,
} from '../../shared/items.js';
import { SLAM_REACH } from '../../shared/moves.js';
import {
  app, isMine, isShared, playing,
} from './app.js';
import { play } from './audio.js';
import { colorOf, nameOf } from './hud.js';
import { BUG_COLORS, ITEM_COLORS, MOVE_COLORS } from './palette.js';
import { tunnel } from './scene/avatar.js';

export const EMOTES = ['Ha ha!', 'Help!', 'This way!', 'Nice one!'];
const BUG_NAMES = ['A hunter', 'A dropper', 'A lurker', 'A drifter', 'A centipede', 'A cricket', 'A mimic'];
const USE_SOUNDS = {
  [SHIFT]: 'turbo', [UNDO]: 'shield', [BREAK]: 'trapSet', [PAUSE]: 'slow', [CAPS]: 'grow', [CTRL]: 'trail', [ALT]: 'decoy',
  [HOME]: 'assemble', [MOUSE]: 'click',
};
const MOVE_SOUNDS = ['pulse', 'slam', 'vanish', 'hole', 'laser', 'breath', 'vibes', 'dance'];
/** What was done to whoever got stunned: "Ada froze Turing". */
const STUNS = {
  pulse: ' froze ',
  flat: ' flattened ',
  trap: ' trapped ',
  laser: ' zapped ',
  fire: ' toasted ',
  vibes: ' soothed ',
  dance: ' out-danced ',
  trail: ' fried ',
  bang: ' blasted ',
  chain: ' zapped ',
};
const EARSHOT = 18; // tiles
const DISCO = ['#ff5fb0', '#4fe6ff', '#ffd23a', '#a98bff'];
const DUST = ['#9a8f84', '#6d635a', '#c9bfb0'];

const buzz = (ms) => navigator.vibrate?.(ms);
const isTeam = () => playing() && app.scene.coop;

export class Events {
  constructor({
    view, hud, overlay, popups,
  }) {
    Object.assign(this, {
      view, hud, overlay, popups,
    });
    this.dustUntil = 0; // bugs squashed until then crumble instead
    this.lit = new Set(); // crates we have heard being lit
    view.onWake = (x, y) => this.sound('roar', x, y);
  }

  show([kind, ...args]) {
    this.quiet = !playing(); // the title screen has effects but no words or sounds
    this.fx = this.view.effects;
    if (Object.hasOwn(HAPPENED, kind)) HAPPENED[kind].call(this, ...args);
  }

  /** Once per frame, for things that make a sound without being announced. */
  listen(scene) {
    for (const { id, k, x, y } of scene.things) {
      if (k !== FUSE || this.lit.has(id)) continue;
      this.lit.add(id);
      this.sound('fuse', x / UNIT, y / UNIT);
    }
  }

  clear() {
    this.lit.clear();
  }

  /** Where a player is being drawn, in tiles. */
  find(id) {
    const p = app.scene.players.find((q) => q.id === id);
    if (!p) return { x: 0, y: -99 };
    const at = app.scene.playerAt(p);
    return { x: tunnel(at.x / UNIT).x, y: at.y / UNIT };
  }

  /** Quieter the further away it is. */
  sound(name, x, y, extra = 0) {
    if (this.quiet || !playing()) return;
    const [ex, ey] = this.ear ?? [x, y];
    const far = Math.hypot(ex - x, ey - y);
    play(name, Math.max(0.12, Math.min(1, 1.15 - far / EARSHOT)), extra);
  }

  words(x, y, text, color, big) {
    if (!this.quiet) this.overlay.label(x * UNIT, y * UNIT, text, color, big);
  }

  news(...parts) {
    if (!this.quiet) this.hud.feed(...parts);
  }

  /** Big words, for one of the people on this device. */
  tell(id, text, options) {
    if (this.quiet || !isMine(id)) return;
    const to = isShared() ? `${nameOf(id)}: ${text[0].toLowerCase()}${text.slice(1)}` : text;
    this.hud.say(to, { note: true, ...options });
  }

  bump(id, amount) {
    this.view.avatars.get(id)?.bump(amount);
  }

  /** The screen shakes when it happens to somebody here, and less for others nearby. */
  jolt(id, amount) {
    this.fx.jolt(isMine(id) ? amount : amount * 0.3);
    if (isMine(id) && !this.quiet) buzz(40);
  }
}

/** How each character's move looks. */
const MOVES = {
  [CAPTAIN](id, x, y) {
    this.fx.ring(x, y, MOVE_COLORS[CAPTAIN], 2.2, 0.4);
    this.fx.burst(x, y, [MOVE_COLORS[CAPTAIN], '#ffffff'], 18, { speed: 3, up: 8 });
  },
  [NINJA](id, x, y) {
    this.fx.burst(x, y, ['#1d1820', '#5a4f70', MOVE_COLORS[NINJA]], 34, {
      speed: 2.4, up: 3, size: 0.3, life: 0.9, height: 0.3,
    });
    this.fx.ring(x, y, MOVE_COLORS[NINJA], 2, 0.5);
  },
  [ASTRONAUT](id, x, y) {
    this.fx.ring(x, y, MOVE_COLORS[ASTRONAUT], 5.5, 0.8);
    this.jolt(id, 0.8);
  },
  [ROBOT](id, x, y, f, lengths) {
    lengths.forEach((length, dir) => {
      if (length) this.fx.ray(x + DX[dir] * 0.4, y + DY[dir] * 0.4, dir, length, MOVE_COLORS[ROBOT]);
    });
    this.fx.ring(x, y, MOVE_COLORS[ROBOT], 1.8, 0.35);
    this.jolt(id, 0.8);
  },
  [KAIJU](id, x, y, f, length) {
    this.fx.breathe(x + DX[f] * 0.35, y + DY[f] * 0.35, f, length, 1.7);
    this.jolt(id, 1);
  },
  [CAPYBARA](id, x, y) {
    this.fx.ring(x, y, MOVE_COLORS[CAPYBARA], 7.5, 1.1);
    this.fx.ring(x, y, '#ffffff', 4, 0.8);
    for (let i = 0; i < 7; i++) this.fx.sign(x + Math.cos(i * 0.9) * (1 + (i % 3)), y + Math.sin(i * 0.9) * (1 + (i % 3)), 'heart');
  },
  [POPSTAR](id, x, y) {
    this.fx.ring(x, y, MOVE_COLORS[POPSTAR], 7.5, 1.1);
    this.fx.ring(x, y, '#4fe6ff', 4, 0.7);
    this.fx.burst(x, y, DISCO, 60, { speed: 6, up: 9, size: 0.12, life: 1.3 });
    for (let i = 0; i < 6; i++) this.fx.sign(x + Math.cos(i) * 1.6, y + Math.sin(i) * 1.6, 'note');
  },
};

const HAPPENED = {
  power(id) {
    const team = app.scene.coop ? app.scene.players.filter((p) => p.st === ALIVE).map((p) => p.id) : [id];
    for (const who of team) {
      const { x, y } = this.find(who);
      this.fx.pillar(x, y, '#ffc21f', { radius: 0.8 });
      this.fx.burst(x, y, ['#ffd23f', '#ffffff'], 16, { speed: 4, up: 7 });
      this.bump(who, 0.4);
    }
    const { x, y } = this.find(id);
    this.fx.ring(x, y, '#ffd23f', 3.2);
    this.sound('power', x, y);
    if (!this.quiet && team.some(isMine)) this.hud.say('Bite back!', { note: true, ms: 1200, tone: '#ffd93b' });
  },
  squash(id, ux, uy, points, kind) {
    const { x } = tunnel(ux / UNIT);
    const y = uy / UNIT;
    if (performance.now() < this.dustUntil) {
      this.fx.burst(x, y, [...DUST, BUG_COLORS[kind]], 34, { speed: 1.1, up: 6, size: 0.1, life: 1.2 });
    } else {
      this.fx.burst(x, y, [BUG_COLORS[kind], '#2a1f1a', BUG_COLORS[kind]], 22, { speed: 4.5, up: 6, size: 0.16 });
      this.fx.ring(x, y, BUG_COLORS[kind], 1.7, 0.4);
    }
    this.words(x, y, `+${points}`, colorOf(id).top, points > 300);
    this.sound('squash', x, y);
    if (isMine(id) && !this.quiet) buzz(20);
  },
  move(id, ch, ux, uy, f, detail) {
    const [x, y] = [ux / UNIT, uy / UNIT];
    if (MOVES[ch]) {
      MOVES[ch].call(this, id, x, y, f, detail);
    } else {
      const { top } = colorOf(id);
      this.fx.ring(x, y, top, 5.6, 0.7);
      this.fx.ring(x, y, '#ffffff', 4, 0.45);
      this.fx.pillar(x, y, top, { radius: 0.9, height: 7 });
      this.fx.burst(x, y, [top, '#ffffff'], 26, { speed: 8, up: 4 });
      this.jolt(id, 1);
    }
    this.bump(id, -0.35);
    this.sound(MOVE_SOUNDS[ch], x, y);
    if (!isMine(id)) this.words(x, y, `${CHARACTERS[ch].move}!`, MOVE_COLORS[ch]);
  },
  stun(victim, by, cause) {
    const at = this.find(victim);
    this.fx.burst(at.x, at.y, ['#ffffff', '#9fe6ff', '#5cc4ff'], 18, { speed: 3.5, up: 5, size: 0.13 });
    this.fx.ring(at.x, at.y, '#8fe0ff', 1.8);
    if (cause === 'flat') this.bump(victim, -0.75);
    this.sound(cause === 'trap' ? 'trap' : 'freeze', at.x, at.y);
    const words = by ? STUNS[cause] : ' caught ';
    this.news(by || 'A crate', words, victim);
    if (isMine(victim)) {
      this.jolt(victim, 0.7);
      this.tell(victim, `${by ? nameOf(by) : 'A crate'}${words}you`, { tone: '#9fe6ff' });
    } else if (by && isMine(by)) {
      this.words(at.x, at.y, 'Frozen!', '#9fe6ff');
    }
  },
  hurt(id, cause, by, ux, uy, lives) {
    const { x } = tunnel(ux / UNIT);
    const y = uy / UNIT;
    const { top, side } = colorOf(id);
    const mine = isMine(id) && !this.quiet;
    const team = app.scene.coop;
    this.fx.burst(x, y, [top, side, '#fffaf0', top], mine ? 40 : 28, { speed: 5, up: 8, size: 0.18, life: 1.1 });
    this.fx.ring(x, y, top, 3);
    if (!team) this.fx.pillar(x, y, top, { radius: 0.8, height: 6 });
    if (this.quiet) return;

    const rival = cause === 'player' || cause === 'ray';
    const verb = cause === 'ray' ? ' deleted ' : ' squashed ';
    const culprit = cause === 'glitch' ? 'The glitch' : BUG_NAMES[by];
    if (rival) this.news(by, verb, id);
    else this.news(`${culprit} got `, id);
    if (!team && !lives) this.news(id, isMine(id) && !isShared() ? ' are out' : ' is out');

    if (mine) {
      play(team ? 'bubble' : lives ? 'hurt' : 'out');
      this.fx.jolt(1.2);
      this.hud.flash('#ff2f4a');
      buzz(lives ? 120 : [120, 60, 220]);
      const blame = rival ? `${nameOf(by)}${verb}you` : `${culprit} got you`;
      if (team || lives) this.tell(id, blame, { ms: 1700 });
      else this.tell(id, 'You’re out', { ms: 1900, note: isShared() });
      return;
    }
    this.sound(team ? 'bubble' : 'hurt', x, y);
    if (team) this.hud.say(`${nameOf(id)} needs you!`, { note: true, ms: 1700, tone: top });
    if (rival && isMine(by)) {
      this.words(x, y, '+500', colorOf(by).top, true);
      play('squash');
      buzz(50);
      this.hud.say(`You got ${nameOf(id)}!`, { note: true, tone: top });
    }
  },
  /** A teammate has popped somebody's bubble. */
  revive(id, by) {
    const { x, y } = this.find(id);
    this.fx.burst(x, y, ['#ffffff', '#bff4ff', '#ffd0ea', colorOf(id).top], 40, {
      speed: 5, up: 5, size: 0.1, life: 0.8, height: 1,
    });
    this.fx.ring(x, y, '#ffffff', 2.6, 0.45);
    this.fx.sign(x, y, 'heart');
    this.bump(id, -0.4);
    this.words(x, y, 'Pop!', '#ffffff', true);
    this.sound('pop', x, y);
    this.news(by, ' saved ', id);
    if (isMine(by)) this.tell(by, `You saved ${nameOf(id)}!`, { tone: '#7dff9a' });
    else this.tell(id, `${nameOf(by)} saved you!`, { tone: '#7dff9a' });
  },
  behind(id) {
    const { x, y } = this.find(id);
    this.fx.ring(x, y, '#ffffff', 2);
    this.sound('bubble', x, y);
    this.news(id, ' fell behind');
    this.tell(id, 'Too far behind! Floating up to your team', { ms: 2200 });
  },
  /** Everyone was in a bubble at once. */
  wipe(_, lives) {
    if (this.quiet) return;
    play(lives ? 'hurt' : 'out');
    this.hud.flash('#ff2f4a');
    this.hud.say(lives ? 'Nobody left to pop a bubble' : 'The team is out', {
      ms: 2200, note: true, sub: lives === 1 ? 'One life left between you' : lives ? `${lives} lives left between you` : '',
    });
  },
  saved(id) {
    const { x, y } = this.find(id);
    this.fx.ring(x, y, '#5dff9a', 3);
    this.fx.burst(x, y, ['#5dff9a', '#e8fff0'], 24, { speed: 6, up: 5, size: 0.14 });
    this.words(x, y, 'Undone!', '#5dff9a', isMine(id));
    this.sound('saved', x, y);
    this.jolt(id, 0.6);
  },
  heart(id) {
    const { x, y } = this.find(id);
    for (let i = 0; i < 6; i++) this.fx.sign(x + Math.cos(i) * 0.8, y + Math.sin(i) * 0.8, 'heart', 0.7 + (i % 3) * 0.4);
    this.fx.burst(x, y, ['#ff2f6e', '#ffd9e6'], 24, { speed: 4, up: 8 });
    this.fx.ring(x, y, '#ff5f96', 3);
    this.words(x, y, '+1 life', '#ff8fb4', true);
    this.sound('heart', x, y);
    this.news(id, isTeam() ? ' found a life for the team' : ' found a life');
  },
  leap(id, ux, uy) {
    const [x, y] = [ux / UNIT, uy / UNIT];
    this.view.pickups.press(Math.round(x), Math.round(y), this.view.time);
    this.fx.ring(x, y, '#5de4ff', 2);
    this.fx.burst(x, y, ['#5de4ff', '#ffffff'], 14, { speed: 3, up: 3 });
    this.sound('leap', x, y);
  },
  land(id, ux, uy, reach) {
    const [x, y] = [ux / UNIT, uy / UNIT];
    const slam = reach >= SLAM_REACH;
    const color = slam ? MOVE_COLORS[CAPTAIN] : '#ffffff';
    this.fx.ring(x, y, color, slam ? reach + 0.8 : 1.9, slam ? 0.6 : 0.4);
    this.fx.burst(x, y, ['#d9cfb8', '#ffffff', color], slam ? 44 : 14, {
      speed: slam ? 8 : 4, up: slam ? 6 : 2, size: slam ? 0.2 : 0.12, height: 0.1,
    });
    if (slam) this.fx.pillar(x, y, color, { radius: 1.4, height: 3, life: 0.5 });
    this.bump(id, slam ? -0.7 : -0.45);
    this.jolt(id, slam ? 1.6 : 0.4);
    this.sound(slam ? 'bang' : 'land', x, y);
  },
  got(id, item) {
    const { x, y } = this.find(id);
    this.fx.burst(x, y, [ITEM_COLORS[item], '#ffffff', '#ffb81c'], 16, { speed: 3, up: 7 });
    this.bump(id, 0.25);
    this.sound('got', x, y);
    if (!isMine(id)) this.words(x, y, ITEMS[item].name, ITEM_COLORS[item]);
  },
  spare(id, ux, uy) {
    this.words(ux / UNIT, uy / UNIT, '+100', '#ffd93b');
    this.sound('spare', ux / UNIT, uy / UNIT);
  },
  use(id, item) {
    const { x, y } = this.find(id);
    const color = ITEM_COLORS[item];
    if (!isMine(id)) this.words(x, y, `${ITEMS[item].name}!`, color);
    switch (item) {
      case UNDO: this.fx.ring(x, y, color, 1.8); break;
      case SHIFT: this.fx.burst(x, y, ['#ffd93b', '#ff7a1c'], 18, { speed: 4, up: 3 }); break;
      case BREAK: this.fx.ring(x, y, color, 1.4); break;
      case PAUSE:
        this.fx.ring(x, y, color, 14, 1.2);
        if (!this.quiet) this.hud.say('Bullet time', { note: true, ms: 1300, tone: color });
        break;
      case CAPS:
        this.fx.ring(x, y, color, 3, 0.5);
        this.jolt(id, 0.8);
        break;
      case CTRL: case MOUSE: this.fx.ring(x, y, color, 2.2, 0.5); break;
      case ALT: this.fx.pillar(x, y, color, { radius: 0.7, height: 3 }); break;
      case HOME:
        for (const { id: who } of app.scene.players) {
          const at = this.find(who);
          this.fx.pillar(at.x, at.y, color, { radius: 0.9, height: 10, life: 1 });
        }
        if (!this.quiet) this.hud.say('Assemble!', { ms: 1300, tone: color });
        break;
    }
    if (USE_SOUNDS[item]) this.sound(USE_SOUNDS[item], x, y);
  },
  nope(id) {
    if (!isMine(id) || this.quiet) return;
    const { x, y } = this.find(id);
    play('nope');
    this.words(x, y, 'Not here', '#ffffff');
  },
  ray(id, ux, uy, dir, length) {
    const [x, y] = [ux / UNIT, uy / UNIT];
    this.fx.ray(x + DX[dir] * 0.4, y + DY[dir] * 0.4, dir, length, ITEM_COLORS[DEL]);
    this.jolt(id, 0.8);
    this.bump(id, 0.3);
    this.sound('ray', x, y);
  },
  snap(id) {
    const { x, y } = this.find(id);
    this.dustUntil = performance.now() + 60;
    this.fx.ring(x, y, '#8d8377', 16, 0.9);
    if (this.quiet) return;
    this.hud.flash('#fff6e0');
    this.sound('snap', x, y);
  },
  chain(id, ...spots) {
    const points = [];
    for (let i = 0; i < spots.length; i += 2) points.push([tunnel(spots[i] / UNIT).x, spots[i + 1] / UNIT]);
    points.slice(1).forEach((to, i) => {
      this.fx.bolt(points[i], to, ITEM_COLORS[LINK]);
      this.fx.burst(...to, ['#ffffff', ITEM_COLORS[LINK]], 10, { speed: 5, up: 4, size: 0.1 });
    });
    this.jolt(id, 0.8);
    this.sound('thunder', ...points[0]);
  },
  bang(ux, uy, reach, kind) {
    const [x, y] = [ux / UNIT, uy / UNIT];
    const fire = kind === FUSE;
    const colors = fire ? ['#ff7a1c', '#ffd93b', '#5a2a1a'] : [ITEM_COLORS[ALT], '#5df2ff', '#ffffff'];
    this.fx.blast(x, y, colors[0], (reach / UNIT) * 0.8);
    this.fx.ring(x, y, colors[1], reach / UNIT + 0.6, 0.5);
    this.fx.burst(x, y, colors, 46, { speed: 8, up: 8, size: 0.2 });
    const [ex, ey] = this.ear ?? [x, y];
    if (!this.quiet) this.fx.jolt(Math.max(0, 1.4 - Math.hypot(ex - x, ey - y) / 7));
    this.sound('bang', x, y);
  },
  swap(id, leader) {
    for (const who of [id, leader]) {
      const { x, y } = this.find(who);
      this.fx.pillar(x, y, ITEM_COLORS[TAB], { radius: 0.9, height: 9, life: 0.9 });
      this.fx.burst(x, y, [colorOf(id).top, colorOf(leader).top], 20, { speed: 4, up: 8 });
      this.sound('swap', x, y);
    }
    this.news(id, ' swapped places with ', leader);
    this.tell(leader, `${nameOf(id)} swapped with you`, { tone: ITEM_COLORS[TAB] });
  },
  popups(id) {
    this.news(id, ' opened pop-ups on everyone');
    const { x, y } = this.find(id);
    this.fx.ring(x, y, ITEM_COLORS[INS], 4);
    if (this.quiet || isMine(id) || !app.scene.ours.some((p) => p.lives > 0)) return;
    play('ding');
    this.popups.open();
  },
  grab(id, count) {
    const { x, y } = this.find(id);
    this.fx.ring(x, y, ITEM_COLORS[ALL], 7.4, 0.5);
    this.words(x, y, `${count} dots`, ITEM_COLORS[ALL], true);
    this.sound('grab', x, y);
  },
  respawn(id) {
    const { x, y } = this.find(id);
    this.view.avatars.get(id)?.arrive();
    this.fx.pillar(x, y, colorOf(id).top, { radius: 0.7, height: 9, life: 0.8 });
    if (isMine(id)) this.sound('respawn', x, y);
  },
  /** Somebody has come back as someone else. */
  look(id, ch, hat) {
    const info = app.scene.info.get(id);
    if (info) app.scene.info.set(id, { ...info, ch, hat });
  },
  haunt(id, ux, uy) {
    const [x, y] = [ux / UNIT, uy / UNIT];
    this.fx.pillar(x, y, '#b08bff', { radius: 0.8, height: 8, life: 0.9 });
    this.fx.burst(x, y, ['#b08bff', '#ffffff', BUG_COLORS[DRIFTER]], 16);
    this.news(id, ' dropped a bug');
    this.sound('haunt', x, y);
    if (isMine(id)) this.hud.haunted(id);
  },
  say(id, n) {
    if (this.quiet) return;
    const { x, y } = this.find(id);
    this.overlay.say(id, EMOTES[n]);
    this.news(id, `: ${EMOTES[n]}`);
    this.sound('talk', x, y, n);
  },
  duel() {
    if (!this.quiet) this.hud.say('Last two!', { ms: 1600, tone: '#ff8fd0' });
  },
  joined(id, name, color, hat, ch) {
    app.scene.info.set(id, {
      id, name, color, hat, ch, bot: false,
    });
    if (!isMine(id)) this.news(id, ' joined');
  },
  left(id) { this.news(id, ' left'); },
};

/** Dots taken with the Select all key fly to whoever pressed it. */
export function flyDots(events, dots, happened) {
  const grabbers = new Set(happened.filter(([kind]) => kind === 'grab').map(([, id]) => id));
  if (!grabbers.size) return;
  for (let i = 0; i < dots.length; i += 2) {
    const [index, id] = [dots[i], dots[i + 1]];
    if (!grabbers.has(id)) continue;
    const from = tileAt(index);
    events.view.effects.fly(from.x / UNIT, from.y / UNIT, '#ffe9a8', () => events.find(id), Math.random() * 0.15);
  }
}
