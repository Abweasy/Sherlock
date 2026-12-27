import { Room } from '../../shared/room.js';
import { TICK_RATE } from '../../shared/constants.js';

const TICK_MS = 1000 / TICK_RATE;

/**
 * Connect to the game server. `?lag=120` in the page URL adds that many
 * milliseconds of round trip, for trying out how the game feels on a bad line.
 */
export function connectServer(join, { onMessage, onClose }) {
  const lag = (Number(new URLSearchParams(location.search).get('lag')) || 0) / 2;
  const later = lag ? (fn) => setTimeout(fn, lag) : (fn) => fn();
  const scheme = location.protocol === 'https:' ? 'wss' : 'ws';
  const socket = new WebSocket(`${scheme}://${location.host}/ws`);
  let closed = false;
  const send = (msg) => later(() => {
    if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(msg));
  });

  socket.onopen = () => send({ t: 'join', ...join });
  socket.onmessage = (e) => later(() => closed || onMessage(JSON.parse(e.data)));
  socket.onclose = () => later(() => {
    if (closed) return;
    closed = true;
    onClose();
  });
  return {
    send,
    close() {
      closed = true;
      socket.close();
    },
  };
}

/**
 * Run a whole room inside this tab: same rules, no server. `people` share this
 * device; messages are sent for the first of them unless told otherwise.
 */
export function connectLocal({ people, bots, coop }, { onMessage }) {
  const room = new Room({ bots, coop });
  let closed = false;
  let paused = false;
  const deliver = (text) => queueMicrotask(() => closed || onMessage(JSON.parse(text)));
  const ids = people.map((person, i) => room.join(person, i ? () => {} : deliver));
  let last = performance.now();
  let owed = 0;
  const loop = setInterval(() => {
    const now = performance.now();
    if (!paused) owed = Math.min(owed + now - last, 250);
    last = now;
    for (; owed >= TICK_MS; owed -= TICK_MS) room.tick();
  }, TICK_MS / 2);
  return {
    ids,
    send: (msg, who = 0) => room.message(ids[who], msg),
    pause: (on) => (paused = on),
    close() {
      closed = true;
      clearInterval(loop);
    },
  };
}
