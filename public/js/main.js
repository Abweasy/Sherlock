import {
  UNIT, TICK_RATE, ALIVE, OUT, PULSE_COST, START_LIVES, MAX_PLAYERS,
  HUNTER, DROPPER, LURKER, DRIFTER,
} from '../../shared/constants.js';
import { cleanCode } from '../../shared/protocol.js';
import { connectServer, connectLocal } from './net.js';
import { Predictor } from './predictor.js';
import { Demo } from './demo.js';
import { Renderer, ZONES, zoneOf } from './render.js';
import { drawBug, drawPlayer, drawPower, PLAYER_COLORS } from './sprites.js';
import { listen } from './input.js';
import { isMuted, setMuted, sounds, wakeAudio } from './audio.js';

const $ = (id) => document.getElementById(id);
const store = {
  get(key) {
    try { return localStorage.getItem(`overrun.${key}`) || ''; } catch { return ''; }
  },
  set(key, value) {
    try { localStorage.setItem(`overrun.${key}`, value); } catch { /* private browsing */ }
  },
};

const renderer = new Renderer($('stage'));
let scene = new Demo();
let connection = null;
let offline = false;
let me = 0;
let room = null; // latest 'room' message
let results = null; // latest 'over' message
let waitUntil = 0; // when the current lobby or results countdown ends
let banner = { text: '', until: 0, note: false };
let watched = 0; // whom we follow once we are out
let lastZone = 0;
let lastBeep = 0;
let hadCharge = false;
let ranksKey = ''; // what the standings list currently shows

const playing = () => scene instanceof Predictor;

/* ---- screens ---- */

function show(screen) {
  document.body.dataset.screen = screen;
}

function say(text, { ms = 1400, note = false } = {}) {
  banner = { text, note, until: performance.now() + ms };
}

function goHome(message = '') {
  connection?.close();
  connection = null;
  scene = new Demo();
  room = results = null;
  me = 0;
  banner.until = 0;
  renderer.reset();
  setRoomInUrl('');
  $('notice').textContent = message;
  busy(false);
  show('home');
}

function busy(on) {
  for (const button of $('home').querySelectorAll('button')) button.disabled = on;
}

function setRoomInUrl(code) {
  const url = new URL(location.href);
  if (code) url.searchParams.set('room', code);
  else url.searchParams.delete('room');
  if (url.href !== location.href) history.replaceState(null, '', url);
}

/* ---- joining ---- */

function join(mode, code = '') {
  wakeAudio();
  const name = $('name').value;
  store.set('name', name);
  $('notice').textContent = '';
  busy(true);
  offline = mode === 'practice';
  let joined = false;
  const onMessage = (msg) => {
    joined ||= msg.t === 'welcome';
    handle(msg);
  };
  if (offline) {
    connection = connectLocal({ name, bots: 4 }, { onMessage });
    connection.send({ t: 'start' });
    return;
  }
  connection = connectServer({ name, mode, code }, {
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
      me = msg.id;
      if (!offline && !msg.pub) setRoomInUrl(msg.code);
      break;
    case 'room':
      room = msg;
      if (msg.phase === 'lobby') {
        waitUntil = performance.now() + msg.wait * 1000;
        if (document.body.dataset.screen !== 'lobby') show('lobby');
      }
      paintRoom();
      break;
    case 'round':
      beginRound(msg);
      break;
    case 's':
      if (!playing()) return;
      scene.receive(msg);
      for (const event of msg.e) react(event);
      break;
    case 'over':
      endRound(msg);
      break;
  }
}

function beginRound(msg) {
  scene = new Predictor(msg, me, (m) => connection?.send(m));
  scene.onEat = sounds.dot;
  results = null;
  watched = 0;
  lastZone = 0;
  lastBeep = 0;
  hadCharge = false;
  ranksKey = '';
  banner.until = 0;
  renderer.reset();
  document.activeElement?.blur();
  show('play');
}

function endRound(msg) {
  results = msg;
  waitUntil = performance.now() + msg.next * 1000;
  if (playing()) scene.frozen = true;
  const mine = msg.standings.find((s) => s.id === me);
  if (mine) {
    const best = Math.max(Number(store.get('best')) || 0, mine.row);
    results.isBest = mine.row === best && mine.row > (Number(store.get('best')) || 0);
    store.set('best', String(best));
    if (msg.standings.length > 1 && msg.standings[0].id === me) sounds.win();
    else sounds.lose();
  }
  paintRoom();
  show('over');
}

/* ---- things that happen in the maze ---- */

const nameOf = (id) => (id === me ? 'You' : scene.info.get(id)?.name ?? 'Someone');
const colorOf = (id) => PLAYER_COLORS[scene.info.get(id)?.color ?? 0].top;

function react([kind, id, ...rest]) {
  const mine = id === me;
  switch (kind) {
    case 'power':
      if (mine) sounds.power();
      break;
    case 'squash': {
      const [x, y, points] = rest;
      renderer.burst(x, y, '#231d16', 10);
      renderer.label(x, y, `+${points}`, colorOf(id));
      if (mine) sounds.squash();
      break;
    }
    case 'pulse': {
      const [x, y] = rest;
      renderer.ring(x, y, colorOf(id));
      renderer.jolt(mine ? 1 : 0.4);
      sounds.pulse();
      break;
    }
    case 'freeze':
      if (mine) {
        sounds.freeze();
        say(`${nameOf(rest[0])} froze you`, { note: true });
      }
      break;
    case 'hurt': {
      const [cause, by, x, y, lives] = rest;
      renderer.burst(x, y, colorOf(id), 22);
      if (mine) {
        sounds.hurt();
        renderer.jolt(1.6);
        const blame = cause === 'glitch' ? 'The glitch got you' : cause === 'bug' ? 'A bug got you' : `${nameOf(by)} got you`;
        say(lives ? blame : 'You’re out', { note: lives > 0, ms: 1700 });
      } else if (cause === 'player' && by === me) {
        renderer.label(x, y, '+500', colorOf(me));
        sounds.squash();
        say(`You got ${nameOf(id)}`, { note: true });
      } else if (!lives) {
        say(`${nameOf(id)} is out`, { note: true });
      }
      break;
    }
    case 'joined': {
      const [name, color] = rest;
      scene.info.set(id, { id, name, color, bot: false });
      ranksKey = '';
      if (!mine) say(`${name} joined`, { note: true });
      break;
    }
    case 'left':
      say(`${nameOf(id)} left`, { note: true });
      break;
  }
}

/* ---- lobby and results panel ---- */

function row(place, color, name, detail, mine) {
  const li = document.createElement('li');
  li.classList.toggle('me', mine);
  const parts = [['place', place], ['chip', ''], ['name', name], ['detail', detail]].map(([cls, text]) => {
    const span = document.createElement('span');
    span.className = cls;
    span.textContent = text;
    return span;
  });
  parts[1].style.background = PLAYER_COLORS[color % PLAYER_COLORS.length].top;
  li.append(...parts);
  return li;
}

function paintRoom() {
  if (!room) return;
  const host = room.host === me;
  if (results) {
    const [first] = results.standings;
    const solo = results.standings.length === 1;
    $('room-title').textContent = solo ? 'Game over' : first.id === me ? 'You win!' : `${first.name} wins`;
    $('members').replaceChildren(...results.standings.map((s, i) =>
      row(`${i + 1}`, s.color, s.name, `height ${s.row} · ${s.score}`, s.id === me)));
  } else {
    $('room-title').textContent = room.pub ? 'Finding players' : `Room ${room.code}`;
    $('members').replaceChildren(...room.members.map((m) => {
      const wins = m.wins ? `${m.wins} ${m.wins === 1 ? 'win' : 'wins'}` : '';
      const role = !room.pub && m.id === room.host ? 'host' : '';
      return row('', m.color, m.name, [role, wins].filter(Boolean).join(' · '), m.id === me);
    }));
  }
  $('bots').hidden = room.pub || !host;
  $('bot-count').textContent = room.bots;
  $('fewer').disabled = room.bots <= 0;
  $('more').disabled = room.bots >= MAX_PLAYERS - 1;
  $('start').hidden = room.pub || !host;
  $('start').textContent = results ? 'Play again' : 'Start round';
  $('share').hidden = offline || room.pub;
  paintNote();
}

function paintNote() {
  if (!room || document.body.dataset.screen === 'play') return;
  const left = Math.max(0, Math.ceil((waitUntil - performance.now()) / 1000));
  let note;
  if (room.pub) {
    note = results ? `Next round in ${left}` : `Starting in ${left}. Bots fill the empty seats.`;
  } else if (results) {
    const waiting = room.members.find((m) => m.id === room.host)?.name;
    note = room.host === me ? '' : `Waiting for ${waiting} to start the next round.`;
    if (results.isBest) note = `New personal best! ${note}`;
  } else {
    note = room.host === me
      ? 'Share the code or the link, then start when everyone’s in.'
      : 'Waiting for the host to start.';
  }
  if ($('room-note').textContent !== note) $('room-note').textContent = note;
}

/* ---- heads-up display ---- */

function setText(id, value) {
  const el = $(id);
  const text = String(value);
  if (el.textContent !== text) el.textContent = text;
}

function focusOn(players) {
  const self = players.find((p) => p.id === me);
  if (self && self.st !== OUT) return self;
  const running = players.filter((p) => p.st !== OUT).sort((a, b) => b.y - a.y);
  return running.find((p) => p.id === watched) ?? running[0] ?? self ?? players[0];
}

/** Once out, left and right switch between the players still running. */
function watchNext(step) {
  const running = scene.players.filter((p) => p.st !== OUT);
  if (!running.length) return;
  const at = running.indexOf(focusOn(scene.players));
  watched = running[(at + step + running.length) % running.length].id;
}

function paintHud(now, target) {
  const self = scene.self;
  $('stats').hidden = !self;
  $('pulse').hidden = !self || self.st === OUT;
  if (self) {
    const color = PLAYER_COLORS[scene.info.get(me).color].top;
    const lives = $('lives');
    if (lives.children.length !== START_LIVES) {
      lives.replaceChildren(...Array.from({ length: START_LIVES }, () => document.createElement('i')));
    }
    [...lives.children].forEach((pip, i) => {
      pip.style.background = color;
      pip.classList.toggle('gone', i >= self.lives);
    });
    lives.setAttribute('aria-label', `${self.lives} lives left`);
    setText('score', self.score);
    setText('height', self.row);
    const charged = self.charge >= PULSE_COST;
    $('pulse').style.setProperty('--fill', self.charge / PULSE_COST);
    $('pulse').classList.toggle('ready', charged);
    if (charged && !hadCharge) sounds.charged();
    hadCharge = charged;

    const zone = zoneOf(self.row);
    if (zone > lastZone) {
      lastZone = zone;
      say(ZONES[zone % ZONES.length].name, { note: true, ms: 1800 });
    }
  }
  const spectating = !self || self.st === OUT;
  const others = scene.players.filter((p) => p.st !== OUT).length;
  setText('watching', spectating && target
    ? `Watching ${scene.info.get(target.id).name}${others > 1 ? '  ◀ ▶' : ''}` : '');

  const gap = target ? Math.floor((target.y - scene.glitch) / UNIT) : 99;
  setText('margin', gap < 30 && !spectating ? `Glitch ${Math.max(0, gap)} below` : '');
  $('margin').classList.toggle('close', gap < 9);

  // Countdown.
  const ticks = scene.start - scene.tick;
  if (ticks > 0) {
    const n = Math.ceil(ticks / TICK_RATE);
    if (n !== lastBeep) {
      lastBeep = n;
      sounds.beep();
    }
    say(String(n), { ms: 120 });
  } else if (lastBeep > 0) {
    lastBeep = 0;
    sounds.go();
    say('Climb!', { ms: 900 });
  }
}

function paintRanks() {
  const sorted = [...scene.players].sort((a, b) => (a.st === OUT) - (b.st === OUT) || b.row - a.row);
  const key = sorted.map((p) => `${p.id}:${p.lives}`).join();
  if (key === ranksKey) return;
  ranksKey = key;
  $('ranks').replaceChildren(...sorted.map((p) => {
    const li = document.createElement('li');
    li.className = `${p.id === me ? 'me' : ''} ${p.st === OUT ? 'out' : ''}`;
    const chip = document.createElement('span');
    chip.className = 'chip';
    chip.style.background = PLAYER_COLORS[scene.info.get(p.id).color].top;
    const name = document.createElement('span');
    name.className = 'name';
    name.textContent = scene.info.get(p.id).name;
    const pips = document.createElement('span');
    pips.className = 'pips';
    pips.textContent = '■'.repeat(Math.max(0, p.lives));
    li.append(chip, name, pips);
    return li;
  }));
}

/* ---- main loop ---- */

let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const ms = Math.max(0, Math.min(now - last, 500));
  last = now;

  if (playing()) {
    scene.update(ms);
    if (scene.players.length) {
      const target = focusOn(scene.players);
      renderer.shift = 0;
      renderer.draw(scene, scene.playerAt(target).y / UNIT, now, ms);
      if (!scene.frozen) paintHud(now, target);
      paintRanks();
    }
  } else {
    if (scene.update(ms)) renderer.reset();
    // Leave room for the panel: beside it on wide screens, above it on phones.
    const home = document.body.dataset.screen === 'home';
    const wide = window.innerWidth > 860;
    renderer.shift = home && wide ? 0.2 : 0;
    renderer.draw(scene, scene.focus() - (home && !wide ? renderer.rows * 0.3 : 0), now, ms);
  }
  paintNote();

  const showing = now < banner.until ? banner.text : '';
  setText('banner', showing);
  $('banner').classList.toggle('note', banner.note);
}

/* ---- wiring ---- */

function pulse() {
  if (playing() && scene.self?.st === ALIVE) connection?.send({ t: 'pulse' });
}

function toggleMute() {
  wakeAudio();
  setMuted(!isMuted());
  paintMute();
}
function paintMute() {
  $('mute').textContent = isMuted() ? 'Sound off' : 'Sound on';
  $('mute').setAttribute('aria-pressed', String(!isMuted()));
}

listen($('stage'), {
  active: () => playing() && !scene.frozen,
  onSteer(dir) {
    const self = scene.self;
    if (self && self.st !== OUT) scene.steer(dir);
    else if (dir === 1) watchNext(1);
    else if (dir === 3) watchNext(-1);
  },
  onPulse: pulse,
  onMute: toggleMute,
});

$('join').addEventListener('submit', (e) => {
  e.preventDefault();
  const invited = $('play').dataset.code;
  if (invited) join('code', invited);
  else join('quick');
});
$('create').addEventListener('click', () => join('create'));
$('practice').addEventListener('click', () => join('practice'));
$('code-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const code = cleanCode($('code').value);
  if (code.length === 4) join('code', code);
  else $('notice').textContent = 'Room codes are four letters.';
});
$('pulse').addEventListener('pointerdown', (e) => {
  e.preventDefault();
  pulse();
});
$('pulse').addEventListener('click', (e) => e.detail === 0 && pulse());
$('start').addEventListener('click', () => connection?.send({ t: 'start' }));
$('fewer').addEventListener('click', () => connection?.send({ t: 'bots', n: room.bots - 1 }));
$('more').addEventListener('click', () => connection?.send({ t: 'bots', n: room.bots + 1 }));
$('leave').addEventListener('click', () => goHome());
$('mute').addEventListener('click', toggleMute);
$('share').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(location.href);
    $('share').textContent = 'Link copied';
  } catch {
    $('share').textContent = location.href;
  }
  setTimeout(() => ($('share').textContent = 'Copy invite link'), 2500);
});
window.addEventListener('resize', () => renderer.resize());

const legend = [
  [(g, s) => drawPlayer(g, s, 0, 1, 0.7, { outline: '#fff' }), 'You. Three lives, and dots charge your pulse.'],
  [(g, s) => drawPower(g, s * 0.9, 0), 'Power chip. For six seconds, squash bugs and rivals.'],
  [(g, s) => drawBug(g, s * 1.15, HUNTER, 1, 0), 'Hunter. Chases whoever is closest.'],
  [(g, s) => drawBug(g, s * 1.15, LURKER, 1, 0, 'asleep'), 'Lurker. Sleeps until you cross its line of sight.'],
  [(g, s) => drawBug(g, s * 1.15, DROPPER, 2, 0), 'Dropper. Always heading down at you.'],
  [(g, s) => drawBug(g, s * 1.15, DRIFTER, 1, 0), 'Drifter. Wanders, but still bites.'],
];
for (const [draw, text] of legend) {
  const li = document.createElement('li');
  const icon = document.createElement('canvas');
  icon.width = 120;
  icon.height = 108;
  const g = icon.getContext('2d');
  g.translate(60, 54);
  draw(g, 66);
  const label = document.createElement('span');
  label.textContent = text;
  li.append(icon, label);
  $('legend').append(li);
}

$('name').value = store.get('name');
paintMute();
const invite = cleanCode(new URLSearchParams(location.search).get('room'));
if (invite.length === 4) {
  $('play').dataset.code = invite;
  $('play').textContent = `Join room ${invite}`;
}
requestAnimationFrame(frame);
