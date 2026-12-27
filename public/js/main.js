// Starts everything up, moves between screens, and runs the frame loop.
import {
  UNIT, ALIVE, BUBBLED, OUT, NONE, RIGHT, LEFT, HAUNT_GAP, GOLD_RUSH, W,
} from '../../shared/constants.js';
import { distance, eventOn } from '../../shared/actors.js';
import { cleanCode } from '../../shared/protocol.js';
import {
  $, app, isMine, isShared, make, playing, setText, store,
} from './app.js';
import {
  isOn, mood, play, toggle, wakeAudio,
} from './audio.js';
import { Demo } from './demo.js';
import { EMOTES, Events, flyDots } from './events.js';
import { career, finishRound } from './hats.js';
import { Hud, withKeys } from './hud.js';
import { listen, padReader } from './input.js';
import { keepLook, lookOf } from './looks.js';
import { connectLocal, connectServer } from './net.js';
import { Overlay } from './overlay.js';
import { Panels } from './panels.js';
import { Picker } from './picker.js';
import { Popups } from './popups.js';
import { Predictor } from './predictor.js';
import { View } from './scene/view.js';
import { Studio } from './studio.js';

const FINALE_MS = 1700; // to watch the last bite before the results come up
const WARM_UP_MS = 8000; // the longest to wait for shaders before starting anyway
const NOVICE = 2; // rounds that start with a word about the controls
const CONFETTI = ['#ff5a46', '#ffd93b', '#49c4ff', '#b9f04a', '#ff8fd0'];

let view;
try {
  view = new View($('stage'));
} catch (error) {
  setText($('boot-note'), 'This game is drawn in 3D, and this browser has 3D graphics (WebGL) turned off. Try another browser, or turn on hardware acceleration in this one.');
  throw error;
}
const studio = new Studio(view);
const hud = new Hud(studio, (button, act, who) => press(button, () => actions.press(act, who)));
const overlay = new Overlay($('pins'), view);
const popups = new Popups($('windows'), () => play('close'));
const events = new Events({
  view, hud, overlay, popups,
});
const panels = new Panels(studio);
const picker = new Picker(studio);

let watched = 0; // whom we follow once we are out
let invited = ''; // the room in the link that brought us here
let finale = 0;

/* ---- screens ---- */

const screen = () => document.body.dataset.screen;
function show(name) {
  document.body.dataset.screen = name;
  document.body.classList.toggle('shared', isShared());
  document.body.classList.toggle('alone', app.offline);
  $('corner').classList.remove('talk');
  for (const dialog of document.querySelectorAll('dialog[open]')) dialog.close();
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
  events.clear();
  hud.reset();
}

function goHome(message = '') {
  app.connection?.close();
  // Leave the way back in the code box, and the big button free for new games.
  const { room, offline } = app;
  const back = room && !room.pub && !offline ? room.code : invited;
  if (back) $('code').value = back;
  invited = '';
  Object.assign(app, {
    connection: null, room: null, results: null, mine: [], offline: false,
  });
  startDemo();
  setRoomInUrl('');
  setText($('notice'), message);
  busy(false);
  calm();
  paintHome();
  show('home');
}

const calm = () => mood({
  playing: false, danger: 0, fast: false, dark: false, slow: false,
});

function busy(on) {
  for (const id of ['invite', 'pair', 'solo', 'quick', 'create', 'code-go']) $(id).disabled = on;
}

function setRoomInUrl(code) {
  const url = new URL(location.href);
  if (code) url.searchParams.set('room', code);
  else url.searchParams.delete('room');
  if (url.href !== location.href) history.replaceState(null, '', url);
}

/** Together, unless they chose otherwise last time. */
const wantsCoop = () => store.get('coop') !== '0';

function paintHome() {
  const coop = wantsCoop();
  for (const button of document.querySelectorAll('#home .switch button')) {
    button.setAttribute('aria-pressed', String((button.dataset.coop === '1') === coop));
  }
  setText($('lead'), coop
    ? 'Climb as a team. If something gets you, you float in a bubble until your partner pops it.'
    : 'Everyone for themselves. The glitch eats everything below, and the last one running wins.');
  setText($('solo'), coop ? 'With a bot' : 'Against bots');
  setText($('quick'), coop ? 'Find a partner' : 'Play online');
  $('invite').hidden = !invited;
  $('pair').classList.toggle('primary', !invited); // one big red button at a time
  setText($('invite'), `Join room ${invited}`);
  $('name').value = lookOf(0).name;
}

/* ---- joining ---- */

/** Play in this tab, without a server. */
function playHere(people) {
  wakeAudio();
  busy(true);
  const coop = wantsCoop();
  const looks = Array.from({ length: people }, (_, who) => {
    const look = lookOf(who);
    return { ...look, name: look.name.trim() || (people > 1 ? `Player ${who + 1}` : '') };
  });
  // Bots only join a couple on one screen if there is somebody to beat.
  const bots = coop ? 2 - people : 5 - people;
  app.offline = true;
  app.connection = connectLocal({ people: looks, bots, coop }, { onMessage: handle });
  app.mine = app.connection.ids;
  app.connection.send({ t: 'start' });
}

/** Play on the server: `mode` is 'quick', 'create' or 'code'. */
function playOnline(mode, code = '') {
  wakeAudio();
  setText($('notice'), '');
  busy(true);
  app.offline = false;
  let joined = false;
  app.connection = connectServer({
    ...lookOf(0), mode, code, coop: wantsCoop(),
  }, {
    onMessage(msg) {
      joined ||= msg.t === 'welcome';
      handle(msg);
    },
    onClose: () => goHome(joined
      ? 'Lost the connection to the server. Join again to get back in.'
      : 'Can’t reach the game server. You can still play on this device.'),
  });
}

function handle(msg) {
  switch (msg.t) {
    case 'err':
      goHome(msg.message);
      break;
    case 'welcome':
      if (app.offline) break;
      app.mine = [msg.id];
      if (!msg.pub) setRoomInUrl(msg.code);
      break;
    case 'room':
      app.room = msg;
      if (msg.phase === 'lobby') {
        panels.until = performance.now() + msg.wait * 1000;
        if (screen() !== 'lobby' && !app.offline) show('lobby');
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

const send = (msg, who = 0) => app.connection?.send(msg, who);

function beginRound(msg) {
  const scene = new Predictor(msg, app.mine.map((id, who) => ({ id, send: (m) => send(m, who) })));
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
  view.best = scene.coop ? career.team : career.row;
  setText($('skip'), 'Skip to the results');
  clearStage(true);
  hud.seat();
  document.activeElement?.blur();
  show('play');
  if (career.rounds < NOVICE) explain();
}

/** A word about the controls. */
function explain() {
  const ms = 8000;
  if (!withKeys()) {
    hud.tip(isShared() ? 'Swipe on your half to climb.' : 'Swipe to climb.', 'One button is your move, the other your special key.', ms);
  } else if (isShared()) {
    hud.hands[0].tip('W, A, S and D to climb.', 'Space for your move, E for a special key.', ms);
    hud.hands[1].tip('Arrow keys to climb.', 'Enter for your move, right Shift for a special key.', ms);
  } else {
    hud.tip('Arrow keys or WASD to climb.', 'Space for your move, E for a special key.', ms);
  }
}

function endRound(msg) {
  const ours = msg.standings.filter((s) => isMine(s.id));
  const won = !msg.coop && msg.standings.length > 1 && isMine(msg.standings[0].id);
  app.results = msg;
  panels.until = performance.now() + msg.next * 1000;
  popups.clear();
  view.aimAt(null);
  if (won) {
    const [{ id, name }] = msg.standings;
    hud.say(isShared() ? `${name} wins!` : 'You win!', { ms: FINALE_MS, tone: '#ffd93b' });
    const { x, y } = events.find(id);
    view.effects.confetti(x, y, CONFETTI, 120);
  }
  const height = msg.coop ? Math.max(...msg.standings.map((s) => s.row)) : 0;
  const earned = ours.length ? finishRound(ours, { won, height }) : null;
  const reveal = () => {
    if (app.results !== msg) return;
    show('over');
    if (playing()) app.scene.frozen = true;
    panels.showResults(earned);
    calm();
    play(won || (msg.coop && earned?.record) ? 'win' : 'lose');
    if (earned?.hats.length) setTimeout(() => play('prize'), 1100);
  };
  // Someone who arrives between rounds has nothing left to watch.
  finale = setTimeout(reveal, screen() === 'play' && app.scene.tick > app.scene.start ? FINALE_MS : 0);
}

/* ---- characters ---- */

function changeLook(who) {
  if (!app.connection) return paintHome();
  if (who < app.mine.length) send({ t: 'look', ...lookOf(who) }, who);
}
picker.onChange = changeLook;
panels.onLook = changeLook;

/** Choose again, in between or in the middle of a game. */
function pickAgain() {
  const midway = screen() === 'play';
  const colorOf = (id) => (midway ? app.scene.info.get(id) : app.room.members.find((m) => m.id === id))?.color ?? 0;
  picker.open({
    people: app.mine.length,
    colors: app.mine.map(colorOf),
    named: false,
    action: midway ? 'Back to the game' : 'Done',
    note: midway ? 'You change the next time you come back into the maze.' : '',
    done: () => $('pause').close(),
  });
}

/* ---- playing, watching and haunting ---- */

const isOut = () => playing() && app.scene.ours.length > 0 && app.scene.ours.every((p) => p.st === OUT);

/** Whom the camera follows: everyone here who is still in it, or whoever we are watching. */
function followed() {
  const { players, ours } = app.scene;
  const ourselves = ours.filter((p) => p.st !== OUT);
  if (ourselves.length) return ourselves;
  const running = players.filter((p) => p.st !== OUT).sort((a, b) => b.y - a.y);
  const target = running.find((p) => p.id === watched) ?? running[0] ?? ours[0] ?? players[0];
  watched = target.id; // stay with them, even when the lead changes hands
  return [target];
}

/** Once out, left and right switch between the players still running. */
function watchNext(step) {
  const running = app.scene.players.filter((p) => p.st !== OUT);
  if (!running.length) return;
  const at = running.indexOf(followed()[0]);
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
/** Which of us are out, and may drop bugs from time to time: 0 or 1. */
const ghosts = () => (playing() ? app.mine.map((id, who) => ({ id, who })).filter(({ id }) => app.scene.player(id)?.st === OUT) : []);
const readyGhost = () => ghosts().find(({ id }) => hud.mayHaunt(id));

const actions = {
  steer(dir, who) {
    if (picker.isOpen) return picker.steer(who, dir);
    if (!active()) return;
    if (!isOut()) app.scene.steer(dir, who);
    else if (dir === RIGHT) watchNext(1);
    else if (dir === LEFT) watchNext(-1);
  },
  /** Runners run on when you let go, but a bubble goes back to drifting. */
  release(dir, who) {
    if (active() && app.scene.player(app.mine[who])?.st === BUBBLED) app.scene.steer(dir, who);
  },
  press(button, who) {
    if (picker.isOpen) return button === 'use' && picker.finish();
    if (screen() === 'home') return button === 'use' && $('pair').click();
    if (['lobby', 'over'].includes(screen()) && !$('start').hidden) return $('start').click();
    if (!active()) return;
    if (isOut() && button === 'use' && !$('skip').hidden) return actions.skip();
    const self = app.scene.player(app.mine[who]);
    if (self?.st === ALIVE && (button === 'go' || self.item)) app.scene.press(button, who);
  },
  say(n, who = 0) {
    if (active()) send({ t: 'say', n }, who);
    $('corner').classList.remove('talk');
  },
  skip() {
    app.mine.forEach((_, who) => send({ t: 'skip' }, who));
    setText($('skip'), 'Skipping…');
  },
  mute: () => flip('effects'),
  menu() {
    if ($('pause').open) $('pause').close();
    else if (screen() === 'play') openMenu();
  },
  tap(px, py) {
    if (!ghosts().length) return;
    const ghost = readyGhost();
    const { tile, ok } = hauntSpot(px, py);
    if (!tile || !ghost) return play('nope');
    if (!ok) return hud.say('Too close to someone', { note: true, ms: 900 });
    send({ t: 'haunt', x: tile[0], y: tile[1] }, ghost.who);
  },
  hover(px, py) {
    if (!active() || !ghosts().length) return view.aimAt(null);
    const { tile, ok } = hauntSpot(px, py);
    view.aimAt(tile, ok && readyGhost() ? '#b08bff' : '#ff3d5e');
  },
};

/* ---- the menu; a game on this device waits while it is open ---- */

function openMenu() {
  setText($('pause-title'), app.offline ? 'Paused' : 'Menu');
  hold(true);
  $('pause').showModal();
}

function hold(on) {
  if (!app.offline || !playing() || screen() !== 'play') return;
  app.connection.pause(on);
  app.scene.frozen = on;
  if (on) calm();
}

/* ---- the frame loop ---- */

const readPads = padReader({
  people: () => (picker.isOpen ? picker.cards.length : app.mine.length),
  able: () => screen() !== 'boot',
}, actions);
let last = performance.now();

function mirrors(where) {
  if (picker.isOpen) return picker.mirrors();
  if (where !== 'home') return [];
  const look = lookOf(0);
  return [{ canvas: $('mirror'), look: { ...look, name: look.name.trim() || 'Guest', color: 0 } }];
}

function frame(now) {
  requestAnimationFrame(frame);
  const ms = Math.max(0, Math.min(now - last, 500));
  last = now;
  readPads();
  const { scene } = app;
  const where = screen();

  studio.work({
    logo: where === 'home' && $('logo'),
    mirrors: mirrors(where),
    podium: where === 'over' && !$('podium').hidden && $('podium'),
  });

  if (playing()) {
    scene.update(ms);
    if (scene.players.length) {
      const targets = followed();
      const spots = targets.map((p) => {
        const at = scene.playerAt(p);
        return { x: at.x / UNIT, row: at.y / UNIT };
      });
      events.ear = [spots[0].x, spots[0].row];
      if (active()) {
        hud.paint(targets[0], now, (p, text, color) => overlay.label(p.x, p.y, text, color, true));
        events.listen(scene);
      }
      view.shift = view.lift = 0;
      view.draw(scene, spots, scene.frozen && where === 'play' ? 0 : ms);
    }
  } else {
    if (scene.update(ms)) clearStage();
    // Leave room for the panel: beside it on wide screens, above it on phones.
    const home = where === 'home';
    const wide = view.width > 860;
    view.shift = home && wide ? 0.18 : 0;
    view.lift = home && !wide ? 0.2 : 0;
    view.draw(scene, [{ x: (W - 1) / 2, row: scene.focus() }], ms);
  }
  overlay.update(ms);
  hud.paintBanner(now);
  panels.paintNote();
}

/* ---- wiring ---- */

const NAMES = { effects: 'Sound', music: 'Music' };
function paintToggles() {
  for (const button of document.querySelectorAll('[data-sound]')) {
    const part = button.dataset.sound;
    setText(button, `${NAMES[part]} ${isOn(part) ? 'on' : 'off'}`);
    button.setAttribute('aria-pressed', String(isOn(part)));
  }
}

function flip(part) {
  wakeAudio();
  toggle(part);
  paintToggles();
}

listen($('stage'), { people: () => (picker.isOpen ? picker.cards.length : app.mine.length), active }, actions);

/** On-screen buttons act on touch rather than release, and never take the focus. */
function press(button, act) {
  button.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    act();
  });
  button.addEventListener('click', (e) => e.detail === 0 && act());
}
press($('watch-back'), () => watchNext(-1));
press($('watch-next'), () => watchNext(1));
press($('skip'), actions.skip);
$('emotes').replaceChildren(...EMOTES.map((text, n) => {
  const button = make('button', 'key small', text);
  button.type = 'button';
  press(button, () => actions.say(n));
  return button;
}));
press($('talk-open'), () => $('corner').classList.toggle('talk'));

const click = (id, act) => $(id).addEventListener('click', act);
for (const button of document.querySelectorAll('[data-sound]')) button.addEventListener('click', () => flip(button.dataset.sound));
for (const button of document.querySelectorAll('#home .switch button')) {
  button.addEventListener('click', () => {
    store.set('coop', button.dataset.coop);
    play('tick');
    paintHome();
  });
}
for (const button of $('room-mode').children) button.addEventListener('click', () => send({ t: 'mode', coop: button.dataset.coop === '1' }));

click('pair', () => picker.open({
  people: 2,
  action: 'Start',
  done: () => playHere(2),
}));
click('solo', () => playHere(1));
click('quick', () => playOnline('quick'));
click('create', () => playOnline('create'));
click('invite', () => playOnline('code', invited));
$('code-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const code = cleanCode($('code').value);
  if (code.length === 4) playOnline('code', code);
  else setText($('notice'), 'Room codes are four letters.');
});
for (const id of ['me', 'pick-open']) click(id, () => picker.open({}));
$('name').addEventListener('input', () => keepLook(0, { name: $('name').value }));
$('name').addEventListener('keydown', (e) => e.key === 'Enter' && $('name').blur());

click('start', () => send({ t: 'start' }));
click('fewer', () => send({ t: 'bots', n: app.room.bots - 1 }));
click('more', () => send({ t: 'bots', n: app.room.bots + 1 }));
click('room-pick', pickAgain);
click('leave', () => goHome());
click('share', async () => {
  try {
    await navigator.clipboard.writeText(location.href);
    setText($('share'), 'Link copied');
  } catch {
    setText($('share'), location.href);
  }
  setTimeout(() => setText($('share'), 'Copy invite link'), 2500);
});

click('menu-open', () => actions.menu());
click('resume', () => $('pause').close());
click('pause-pick', pickAgain);
click('pause-guide', () => panels.openGuide());
click('pause-leave', () => goHome());
$('pause').addEventListener('close', () => hold(false));
click('guide-open', () => panels.openGuide());

// Fingers count as a gesture when they lift, mice and keys when they press.
for (const type of ['pointerdown', 'pointerup', 'keydown']) window.addEventListener(type, wakeAudio);
// After a mouse click, hand the keyboard back to the game.
$('corner').addEventListener('click', (e) => e.detail && playing() && document.activeElement?.blur());

paintToggles();
invited = cleanCode(new URLSearchParams(location.search).get('room'));
if (invited.length !== 4) invited = '';
paintHome();
startDemo();
await Promise.race([
  Promise.all([view.warm(), studio.warm()]),
  new Promise((done) => setTimeout(done, WARM_UP_MS)),
]);
show('home');
requestAnimationFrame(frame);
