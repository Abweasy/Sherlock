// Starts everything up, moves between screens, and runs the frame loop.
import {
  UNIT, ALIVE, OUT, HAUNT_GAP, GOLD_RUSH, W,
} from '../../shared/constants.js';
import { distance, eventOn } from '../../shared/actors.js';
import { cleanCode } from '../../shared/protocol.js';
import {
  $, app, playing, setText, store,
} from './app.js';
import {
  isOn, mood, play, toggle, wakeAudio,
} from './audio.js';
import { Demo } from './demo.js';
import { EMOTES, Events, flyDots } from './events.js';
import { career, finishRound, wornHat } from './hats.js';
import { Hud } from './hud.js';
import { listen, padReader } from './input.js';
import { connectLocal, connectServer } from './net.js';
import { Overlay } from './overlay.js';
import { Panels } from './panels.js';
import { Popups } from './popups.js';
import { Predictor } from './predictor.js';
import { View } from './scene/view.js';
import { Studio } from './studio.js';

const FINALE_MS = 1500; // to watch the last bite before the results come up
const WARM_UP_MS = 8000; // the longest to wait for shaders before starting anyway

let view;
try {
  view = new View($('stage'));
} catch (error) {
  setText($('boot-note'), 'This game is drawn in 3D, and this browser has 3D graphics (WebGL) turned off. Try another browser, or turn on hardware acceleration in this one.');
  throw error;
}
const studio = new Studio(view);
const hud = new Hud(studio);
const overlay = new Overlay($('pins'), view);
const popups = new Popups($('windows'), () => play('close'));
const events = new Events({
  view, hud, overlay, popups,
});
const panels = new Panels(studio);

let watched = 0; // whom we follow once we are out
let invited = ''; // the room in the link that brought us here
let finale = 0;

/* ---- screens ---- */

const screen = () => document.body.dataset.screen;
function show(name) {
  document.body.dataset.screen = name;
  // The mirror hangs wherever hats can be changed.
  if (name === 'lobby') $('fitting').append($('wardrobe'));
  if (name === 'home') $('who').prepend($('wardrobe'));
  closeMenus();
}

function startDemo() {
  const demo = new Demo();
  demo.onStep = ({ events: happened, dots }) => {
    if (app.scene !== demo) return;
    happened.forEach((e) => events.show(e));
    flyDots(events, dots, happened);
  };
  app.scene = demo;
  clearStage();
}

function clearStage(intro = false) {
  clearTimeout(finale);
  view.reset({ intro });
  overlay.clear();
  popups.clear();
  hud.reset();
}

function goHome(message = '') {
  app.connection?.close();
  // Leave the way back in the code box, and the big button free for new games.
  const { room, offline } = app;
  const back = room && !room.pub && !offline ? room.code : invited;
  if (back) $('code').value = back;
  invited = '';
  setText($('play'), 'Play online');
  Object.assign(app, { connection: null, room: null, results: null, me: 0 });
  startDemo();
  setRoomInUrl('');
  setText($('notice'), message);
  busy(false);
  mood({ playing: false, danger: 0, fast: false, dark: false });
  show('home');
}

function busy(on) {
  for (const id of ['play', 'create', 'practice', 'code-go']) $(id).disabled = on;
}

function setRoomInUrl(code) {
  const url = new URL(location.href);
  if (code) url.searchParams.set('room', code);
  else url.searchParams.delete('room');
  if (url.href !== location.href) history.replaceState(null, '', url);
}

function closeMenus() {
  $('corner').classList.remove('menu', 'talk');
}

/* ---- joining ---- */

function join(mode, code = '') {
  wakeAudio();
  const name = $('name').value;
  const hat = wornHat();
  setText($('notice'), '');
  busy(true);
  app.offline = mode === 'practice';
  let joined = false;
  const onMessage = (msg) => {
    joined ||= msg.t === 'welcome';
    handle(msg);
  };
  if (app.offline) {
    app.connection = connectLocal({ name, hat, bots: 4 }, { onMessage });
    app.connection.send({ t: 'start' });
    return;
  }
  app.connection = connectServer({
    name, hat, mode, code,
  }, {
    onMessage,
    onClose: () => goHome(joined
      ? 'Lost the connection to the server. Join again to get back in.'
      : 'Can’t reach the game server. You can still practice against bots.'),
  });
}

function handle(msg) {
  switch (msg.t) {
    case 'err':
      goHome(msg.message);
      break;
    case 'welcome':
      app.me = msg.id;
      if (!app.offline && !msg.pub) setRoomInUrl(msg.code);
      break;
    case 'room':
      app.room = msg;
      if (msg.phase === 'lobby') {
        panels.until = performance.now() + msg.wait * 1000;
        if (screen() !== 'lobby') show('lobby');
      }
      panels.paintRoom();
      break;
    case 'round':
      beginRound(msg);
      break;
    case 's':
      if (!playing()) return;
      app.scene.receive(msg);
      flyDots(events, msg.dots, msg.e);
      msg.e.forEach((e) => events.show(e));
      break;
    case 'say':
      if (playing()) events.show(['say', msg.id, msg.n]);
      break;
    case 'over':
      endRound(msg);
      break;
  }
}

function beginRound(msg) {
  const scene = new Predictor(msg, app.me, (m) => app.connection?.send(m));
  scene.onEat = (x, y, streak) => {
    const rush = eventOn(scene, GOLD_RUSH);
    play(rush ? 'coin' : 'dot', 1, streak);
    view.effects.burst(x, y, rush ? ['#ffc933', '#fff0a8'] : '#ffe9a8', rush ? 6 : 3, {
      speed: 2, up: 3, size: 0.07, life: 0.35, height: 0.25,
    });
  };
  app.scene = scene;
  app.results = null;
  watched = 0;
  view.best = career.row;
  setText($('skip'), 'Skip to the results');
  clearStage(true);
  document.activeElement?.blur();
  show('play');
  if (career.rounds < 2) {
    if (hud.keys.matches) hud.tip('Arrow keys or WASD to climb.', 'Space fires your pulse, E uses a special key.', 7000);
    else hud.tip('Swipe to climb.', 'The two buttons fire your pulse and your special key.', 7000);
  }
}

function endRound(msg) {
  const { me } = app;
  const mine = msg.standings.find((s) => s.id === me);
  const won = msg.standings.length > 1 && msg.standings[0].id === me;
  app.results = msg;
  panels.until = performance.now() + msg.next * 1000;
  popups.clear();
  view.aimAt(null);
  if (won) {
    hud.say('You win!', { ms: FINALE_MS, tone: '#ffd93b' });
    const { x, y } = events.find(me);
    view.effects.confetti(x, y, ['#ff5a46', '#ffd93b', '#49c4ff', '#b9f04a', '#ff8fd0'], 120);
  }
  const earned = mine ? finishRound(mine, won) : null;
  const reveal = () => {
    if (app.results !== msg) return;
    if (playing()) app.scene.frozen = true;
    panels.showResults(earned);
    mood({ playing: false, danger: 0, fast: false, dark: false });
    play(won ? 'win' : 'lose');
    if (earned?.hats.length) setTimeout(() => play('prize'), 1100);
    show('over');
  };
  // Someone who arrives between rounds has nothing left to watch.
  finale = setTimeout(reveal, screen() === 'play' && app.scene.tick > app.scene.start ? FINALE_MS : 0);
}

/* ---- playing, watching and haunting ---- */

const isOut = () => playing() && app.scene.self?.st === OUT;

function followed() {
  const { players, self } = app.scene;
  if (self && self.st !== OUT) return self;
  const running = players.filter((p) => p.st !== OUT).sort((a, b) => b.y - a.y);
  const target = running.find((p) => p.id === watched) ?? running[0] ?? self ?? players[0];
  watched = target.id; // stay with them, even when the lead changes hands
  return target;
}

/** Once out, left and right switch between the players still running. */
function watchNext(step) {
  const running = app.scene.players.filter((p) => p.st !== OUT);
  if (!running.length) return;
  const at = running.indexOf(followed());
  watched = running[(at + step + running.length) % running.length].id;
}

/** The open tile nearest a point on the page, and whether a bug may go there. */
function hauntSpot(px, py) {
  const { scene } = app;
  const [x, y] = view.pick(px, py);
  let best = null;
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      if (x + dx < 0 || x + dx >= W || y + dy < 0 || !scene.maze.isOpen(x + dx, y + dy)) continue;
      const far = dx * dx + dy * dy;
      if (!best || far < best.far) best = { tile: [x + dx, y + dy], far };
    }
  }
  if (!best) return { tile: null, ok: false };
  const spot = { x: best.tile[0] * UNIT, y: best.tile[1] * UNIT };
  const ok = spot.y > scene.glitch + 3 * UNIT
    && scene.players.every((p) => p.st !== ALIVE || distance(p, spot) >= HAUNT_GAP * UNIT);
  return { tile: best.tile, ok };
}

const active = () => playing() && !app.scene.frozen && screen() === 'play';
const send = (msg) => app.connection?.send(msg);

const actions = {
  steer(dir) {
    const { self } = app.scene;
    if (self && self.st !== OUT) app.scene.steer(dir);
    else if (dir === 1) watchNext(1);
    else if (dir === 3) watchNext(-1);
  },
  pulse() {
    if (active() && app.scene.self?.st === ALIVE) send({ t: 'pulse' });
  },
  use() {
    const { self } = app.scene;
    if (isOut() && !$('skip').hidden) return actions.skip();
    if (active() && self?.st === ALIVE && self.item) app.scene.use();
  },
  say(n) {
    if (active()) send({ t: 'say', n });
    closeMenus();
  },
  skip() {
    send({ t: 'skip' });
    setText($('skip'), 'Skipping…');
  },
  mute() {
    wakeAudio();
    toggle('effects');
    paintToggles();
  },
  menu() {
    $('corner').classList.toggle('menu');
    $('corner').classList.remove('talk');
  },
  tap(px, py) {
    if (!isOut()) return;
    const { tile, ok } = hauntSpot(px, py);
    if (!tile || performance.now() < hud.hauntAt) return play('nope');
    if (!ok) return hud.say('Too close to someone', { note: true, ms: 900 });
    send({ t: 'haunt', x: tile[0], y: tile[1] });
  },
  hover(px, py) {
    if (!isOut() || !active()) return view.aimAt(null);
    const { tile, ok } = hauntSpot(px, py);
    view.aimAt(tile, ok && performance.now() >= hud.hauntAt ? '#b08bff' : '#ff3d5e');
  },
};

/* ---- the frame loop ---- */

const readPads = padReader(active, actions);
let last = performance.now();

function frame(now) {
  requestAnimationFrame(frame);
  const ms = Math.max(0, Math.min(now - last, 500));
  last = now;
  readPads();
  const { scene } = app;
  const where = screen();

  studio.work({
    logo: where === 'home' && $('logo'),
    mirror: (where === 'home' || where === 'lobby') && $('mirror'),
    podium: where === 'over' && !$('podium').hidden && $('podium'),
    look: panels.look(),
  });

  if (playing()) {
    scene.update(ms);
    if (scene.players.length) {
      const target = followed();
      const at = scene.playerAt(target);
      const spot = { x: at.x / UNIT, row: at.y / UNIT };
      events.ear = [spot.x, spot.row];
      if (where === 'play') hud.paint(target, now, (p, text, color) => overlay.label(p.x, p.y, text, color, true));
      view.shift = view.lift = 0;
      view.draw(scene, spot, ms);
    }
  } else {
    if (scene.update(ms)) clearStage();
    // Leave room for the panel: beside it on wide screens, above it on phones.
    const home = where === 'home';
    const wide = view.width > 860;
    view.shift = home && wide ? 0.18 : 0;
    view.lift = home && !wide ? 0.2 : 0;
    view.draw(scene, { x: (W - 1) / 2, row: scene.focus() }, ms);
  }
  overlay.update(ms);
  hud.paintBanner(now);
  panels.paintNote();
}

/* ---- wiring ---- */

function paintToggles() {
  for (const [id, part, name] of [['mute', 'effects', 'Sound'], ['quiet', 'music', 'Music']]) {
    setText($(id), `${name} ${isOn(part) ? 'on' : 'off'}`);
    $(id).setAttribute('aria-pressed', String(isOn(part)));
  }
}

listen($('stage'), active, actions);

/** On-screen buttons act on touch rather than release, and never take the focus. */
function press(button, act) {
  button.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    act();
  });
  button.addEventListener('click', (e) => e.detail === 0 && act());
}
press($('pulse'), actions.pulse);
press($('item'), actions.use);
press($('watch-back'), () => watchNext(-1));
press($('watch-next'), () => watchNext(1));
press($('skip'), actions.skip);
$('emotes').replaceChildren(...EMOTES.map((text, n) => {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'key small';
  button.textContent = text;
  press(button, () => actions.say(n));
  return button;
}));
press($('talk-open'), () => {
  $('corner').classList.toggle('talk');
  $('corner').classList.remove('menu');
});
press($('menu-open'), actions.menu);

$('join').addEventListener('submit', (e) => {
  e.preventDefault();
  if (invited) join('code', invited);
  else join('quick');
});
$('create').addEventListener('click', () => join('create'));
$('practice').addEventListener('click', () => join('practice'));
$('code-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const code = cleanCode($('code').value);
  if (code.length === 4) join('code', code);
  else setText($('notice'), 'Room codes are four letters.');
});
$('start').addEventListener('click', () => send({ t: 'start' }));
$('fewer').addEventListener('click', () => send({ t: 'bots', n: app.room.bots - 1 }));
$('more').addEventListener('click', () => send({ t: 'bots', n: app.room.bots + 1 }));
$('leave').addEventListener('click', () => goHome());
$('mute').addEventListener('click', actions.mute);
$('quiet').addEventListener('click', () => {
  wakeAudio();
  toggle('music');
  paintToggles();
});
$('share').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(location.href);
    setText($('share'), 'Link copied');
  } catch {
    setText($('share'), location.href);
  }
  setTimeout(() => setText($('share'), 'Copy invite link'), 2500);
});
// Fingers count as a gesture when they lift, mice and keys when they press.
for (const type of ['pointerdown', 'pointerup', 'keydown']) window.addEventListener(type, wakeAudio);
// After a mouse click, hand the keyboard back to the game.
$('corner').addEventListener('click', (e) => e.detail && playing() && document.activeElement?.blur());

$('name').value = store.get('name');
$('name').addEventListener('input', () => store.set('name', $('name').value));
paintToggles();
invited = cleanCode(new URLSearchParams(location.search).get('room'));
if (invited.length === 4) setText($('play'), `Join room ${invited}`);
else invited = '';
startDemo();
await Promise.race([
  Promise.all([view.warm(), studio.warm()]),
  new Promise((done) => setTimeout(done, WARM_UP_MS)),
]);
show('home');
requestAnimationFrame(frame);

