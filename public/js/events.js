// Turns what happens in the maze into sights, sounds and words.
import { tileAt } from '../../shared/actors.js';
import {
  UNIT, DX, DY, DRIFTER,
} from '../../shared/constants.js';
import {
  DEL, SHIFT, TAB, UNDO, INS, BREAK, ALL, ITEMS,
} from '../../shared/items.js';
import { app, playing } from './app.js';
import { play } from './audio.js';
import { colorOf, nameOf } from './hud.js';
import { BUG_COLORS, ITEM_COLORS } from './palette.js';
import { tunnel } from './scene/avatar.js';

export const EMOTES = ['Ha ha!', 'Ouch!', 'Catch me!', 'GG'];
const BUG_NAMES = ['A hunter', 'A dropper', 'A lurker', 'A drifter', 'A centipede', 'A cricket'];
const USE_SOUNDS = {
  [SHIFT]: 'turbo', [UNDO]: 'shield', [BREAK]: 'trapSet',
};
const EARSHOT = 18; // tiles

const buzz = (ms) => navigator.vibrate?.(ms);

export class Events {
  constructor({ view, hud, overlay, popups }) {
    Object.assign(this, { view, hud, overlay, popups });
  }

  show([kind, ...args]) {
    this.quiet = !playing(); // the title screen has effects but no words or sounds
    this.fx = this.view.effects;
    if (Object.hasOwn(HAPPENED, kind)) HAPPENED[kind].call(this, ...args);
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
    if (this.quiet) return;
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

  bump(id, amount) {
    this.view.avatars.get(id)?.bump(amount);
  }

  /** Something cold happened to somebody. */
  chill(victim, by, words) {
    const at = this.find(victim);
    this.fx.burst(at.x, at.y, ['#ffffff', '#9fe6ff', '#5cc4ff'], 18, { speed: 3.5, up: 5, size: 0.13 });
    this.fx.ring(at.x, at.y, '#8fe0ff', 1.8);
    this.sound('freeze', at.x, at.y);
    this.news(by, words, victim);
    if (victim === app.me && !this.quiet) {
      this.fx.jolt(0.8);
      buzz(60);
      this.hud.say(`${nameOf(by)}${words}you`, { note: true, tone: '#9fe6ff' });
    } else if (by === app.me && by) {
      this.words(at.x, at.y, 'Frozen!', '#9fe6ff');
    }
  }
}

const HAPPENED = {
  power(id) {
    const { x, y } = this.find(id);
    this.fx.ring(x, y, '#ffd23f', 3.2);
    this.fx.pillar(x, y, '#ffc21f', { radius: 0.8 });
    this.fx.burst(x, y, ['#ffd23f', '#ffffff'], 16, { speed: 4, up: 7 });
    this.bump(id, 0.4);
    this.sound('power', x, y);
    if (id === app.me && !this.quiet) this.hud.say('Bite back!', { note: true, ms: 1000, tone: '#ffd93b' });
  },
  squash(id, ux, uy, points, kind) {
    const { x } = tunnel(ux / UNIT);
    const y = uy / UNIT;
    this.fx.burst(x, y, [BUG_COLORS[kind], '#2a1f1a', BUG_COLORS[kind]], 22, { speed: 4.5, up: 6, size: 0.16 });
    this.fx.ring(x, y, BUG_COLORS[kind], 1.7, 0.4);
    this.words(x, y, `+${points}`, colorOf(id).top, points > 300);
    this.sound('squash', x, y);
    if (id === app.me) buzz(20);
  },
  pulse(id, ux, uy) {
    const [x, y] = [ux / UNIT, uy / UNIT];
    const { top } = colorOf(id);
    this.fx.ring(x, y, top, 5.6, 0.6);
    this.fx.ring(x, y, '#ffffff', 4, 0.4);
    this.fx.pillar(x, y, top, { radius: 0.9, height: 7 });
    this.fx.burst(x, y, [top, '#ffffff'], 26, { speed: 8, up: 4 });
    this.fx.jolt(id === app.me ? 1.1 : 0.4);
    this.bump(id, -0.35);
    this.sound('pulse', x, y);
    if (id === app.me) buzz(40);
  },
  freeze(victim, by) { this.chill(victim, by, ' froze '); },
  flat(victim, by) {
    this.bump(victim, -0.75);
    this.chill(victim, by, ' landed on ');
  },
  trap(victim, owner) {
    const { x, y } = this.find(victim);
    this.fx.burst(x, y, ['#ff1f3d', '#2b2730', '#ffffff'], 26, { speed: 5, up: 7 });
    this.sound('trap', x, y);
    this.chill(victim, owner, ' trapped ');
  },
  hurt(id, cause, by, ux, uy, lives) {
    const { x } = tunnel(ux / UNIT);
    const y = uy / UNIT;
    const { top, side } = colorOf(id);
    const mine = id === app.me && !this.quiet;
    this.fx.burst(x, y, [top, side, '#fffaf0', top], mine ? 46 : 30, { speed: 5.5, up: 9, size: 0.2, life: 1.1 });
    this.fx.ring(x, y, top, 3);
    this.fx.pillar(x, y, top, { radius: 0.8, height: 6 });
    if (this.quiet) return;

    const rival = cause === 'player' || cause === 'ray';
    const verb = cause === 'ray' ? ' deleted ' : ' squashed ';
    if (rival) this.news(by, verb, id);
    else this.news(`${cause === 'glitch' ? 'The glitch' : BUG_NAMES[by]} got `, id);
    if (!lives) this.news(id, id === app.me ? ' are out' : ' is out');

    if (mine) {
      play(lives ? 'hurt' : 'out');
      this.fx.jolt(1.8);
      this.hud.flash('#ff2f4a');
      buzz(lives ? 120 : [120, 60, 220]);
      const blame = rival ? `${nameOf(by)}${verb}you` : `${cause === 'glitch' ? 'The glitch' : BUG_NAMES[by]} got you`;
      if (lives) this.hud.say(blame, { note: true, ms: 1700 });
      else this.hud.say('You’re out', { ms: 1900 });
    } else {
      this.sound('hurt', x, y);
      if (rival && by === app.me) {
        this.words(x, y, '+500', colorOf(app.me).top, true);
        play('squash');
        buzz(50);
        this.hud.say(`You got ${nameOf(id)}!`, { note: true, tone: top });
      }
    }
  },
  saved(id) {
    const { x, y } = this.find(id);
    this.fx.ring(x, y, '#5dff9a', 3);
    this.fx.burst(x, y, ['#5dff9a', '#e8fff0'], 24, { speed: 6, up: 5, size: 0.14 });
    this.words(x, y, 'Undone!', '#5dff9a', id === app.me);
    this.sound('saved', x, y);
    if (id === app.me) this.fx.jolt(0.7);
  },
  leap(id, ux, uy) {
    const [x, y] = [ux / UNIT, uy / UNIT];
    this.view.pickups.press(Math.round(x), Math.round(y), this.view.time);
    this.fx.ring(x, y, '#5de4ff', 2);
    this.fx.burst(x, y, ['#5de4ff', '#ffffff'], 14, { speed: 3, up: 3 });
    this.sound('leap', x, y);
  },
  land(id, ux, uy) {
    const [x, y] = [ux / UNIT, uy / UNIT];
    this.fx.ring(x, y, '#ffffff', 1.9, 0.4);
    this.fx.burst(x, y, ['#d9cfb8', '#ffffff'], 14, { speed: 4, up: 2, size: 0.12, height: 0.1 });
    this.bump(id, -0.45);
    if (id === app.me) this.fx.jolt(0.5);
    this.sound('land', x, y);
  },
  got(id, item) {
    const { x, y } = this.find(id);
    this.fx.burst(x, y, [ITEM_COLORS[item], '#ffffff', '#ffb81c'], 16, { speed: 3, up: 7 });
    this.bump(id, 0.25);
    this.sound('got', x, y);
    if (id !== app.me) this.words(x, y, ITEMS[item].name, ITEM_COLORS[item]);
  },
  spare(id, ux, uy) {
    this.words(ux / UNIT, uy / UNIT, '+100', '#ffd93b');
    this.sound('spare', ux / UNIT, uy / UNIT);
  },
  use(id, item) {
    const { x, y } = this.find(id);
    if (id !== app.me) this.words(x, y, `${ITEMS[item].name}!`, ITEM_COLORS[item]);
    if (item === UNDO) this.fx.ring(x, y, '#5dff9a', 1.8);
    if (item === SHIFT) this.fx.burst(x, y, ['#ffd93b', '#ff7a1c'], 18, { speed: 4, up: 3 });
    if (item === BREAK) this.fx.ring(x, y, '#ff3d5e', 1.4);
    if (USE_SOUNDS[item]) this.sound(USE_SOUNDS[item], x, y);
  },
  nope(id) {
    const { x, y } = this.find(id);
    if (id !== app.me || this.quiet) return;
    play('nope');
    this.words(x, y, 'Not here', '#ffffff');
  },
  ray(id, ux, uy, dir, length) {
    const [x, y] = [ux / UNIT, uy / UNIT];
    this.fx.ray(x + DX[dir] * 0.4, y + DY[dir] * 0.4, dir, length, ITEM_COLORS[DEL]);
    this.fx.jolt(id === app.me ? 0.9 : 0.3);
    this.bump(id, 0.3);
    this.sound('ray', x, y);
  },
  swap(id, leader) {
    for (const who of [id, leader]) {
      const { x, y } = this.find(who);
      this.fx.pillar(x, y, ITEM_COLORS[TAB], { radius: 0.9, height: 9, life: 0.9 });
      this.fx.burst(x, y, [colorOf(id).top, colorOf(leader).top], 20, { speed: 4, up: 8 });
      this.sound('swap', x, y);
    }
    this.news(id, ' swapped places with ', leader);
    if (leader === app.me && !this.quiet) this.hud.say(`${nameOf(id)} swapped with you`, { note: true, tone: ITEM_COLORS[TAB] });
  },
  popups(id) {
    this.news(id, ' opened pop-ups on everyone');
    const { x, y } = this.find(id);
    this.fx.ring(x, y, ITEM_COLORS[INS], 4);
    const mine = app.scene.self;
    if (this.quiet || id === app.me || !mine || mine.lives <= 0) return;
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
    if (id === app.me) this.sound('respawn', x, y);
  },
  haunt(id, ux, uy) {
    const [x, y] = [ux / UNIT, uy / UNIT];
    this.fx.pillar(x, y, '#b08bff', { radius: 0.8, height: 8, life: 0.9 });
    this.fx.burst(x, y, ['#b08bff', '#ffffff', BUG_COLORS[DRIFTER]], 16);
    this.news(id, ' dropped a bug');
    this.sound('haunt', x, y);
    if (id === app.me) this.hud.haunted(performance.now());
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
  joined(id, name, color, hat) {
    app.scene.info.set(id, { id, name, color, hat, bot: false });
    if (id !== app.me) this.news(id, ' joined');
  },
  left(id) { this.news(id, ' left'); },
};

/** Dots taken with the All key fly to whoever pressed it. */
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
