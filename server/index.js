import http from 'node:http';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { TICK_RATE } from '../shared/constants.js';
import { Lobby } from './lobby.js';
import { serveStatic } from './static.js';

const TICK_MS = 1000 / TICK_RATE;
const MAX_CATCH_UP = 5; // ticks
const MAX_MESSAGES_PER_SECOND = 90;
const MAX_BACKLOG = 512 * 1024; // bytes queued on a socket before we give up on it
const PING_MS = 15_000;
const JOIN_DEADLINE_MS = 10_000;

export function startServer({ port = 0, host } = {}) {
  const lobby = new Lobby();
  const server = http.createServer((req, res) => {
    if (req.url === '/healthz') return res.end('ok');
    serveStatic(req, res).catch((err) => {
      console.error(err);
      if (!res.headersSent) res.writeHead(500);
      res.end();
    });
  });
  const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 1024 });

  wss.on('connection', (socket) => {
    let room = null;
    let id = 0;
    let budget = MAX_MESSAGES_PER_SECOND;
    let refilled = performance.now();
    socket.alive = true;
    const deadline = setTimeout(() => room || socket.terminate(), JOIN_DEADLINE_MS);

    const send = (text) => {
      if (socket.readyState !== socket.OPEN) return;
      if (socket.bufferedAmount > MAX_BACKLOG) socket.terminate();
      else socket.send(text);
    };

    socket.on('message', (data, isBinary) => {
      const now = performance.now();
      budget = Math.min(
        MAX_MESSAGES_PER_SECOND,
        budget + ((now - refilled) / 1000) * MAX_MESSAGES_PER_SECOND,
      );
      refilled = now;
      if (--budget < 0) return socket.close(1008, 'Too many messages');
      if (isBinary) return;
      let msg;
      try {
        msg = JSON.parse(data);
      } catch {
        return;
      }
      if (msg === null || typeof msg !== 'object') return;
      if (msg.t === 'ping') return send(JSON.stringify({ t: 'pong', at: Number(msg.at) || 0 }));
      if (room) return room.message(id, msg);
      if (msg.t !== 'join') return;
      const found = lobby.find(msg.mode, msg.code);
      if (found.error) {
        send(JSON.stringify({ t: 'err', message: found.error }));
        return socket.close(1000);
      }
      id = found.room.join(msg.name, send);
      if (id) room = found.room;
    });
    socket.on('pong', () => (socket.alive = true));
    socket.on('error', () => socket.terminate());
    socket.on('close', () => {
      clearTimeout(deadline);
      if (room) lobby.leave(room, id);
      room = null;
    });
  });

  let last = performance.now();
  let owed = 0;
  const loop = setInterval(() => {
    const now = performance.now();
    owed = Math.min(owed + now - last, TICK_MS * MAX_CATCH_UP);
    last = now;
    for (; owed >= TICK_MS; owed -= TICK_MS) lobby.tick();
  }, TICK_MS / 4);

  const heartbeat = setInterval(() => {
    for (const socket of wss.clients) {
      if (!socket.alive) {
        socket.terminate();
        continue;
      }
      socket.alive = false;
      socket.ping();
    }
  }, PING_MS);

  const close = () => new Promise((resolve) => {
    clearInterval(loop);
    clearInterval(heartbeat);
    for (const socket of wss.clients) socket.terminate();
    wss.close();
    server.close(resolve);
  });

  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, () => resolve({ port: server.address().port, lobby, close }));
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { port, close } = await startServer({ port: Number(process.env.PORT) || 3000, host: process.env.HOST });
  console.log(`OVERRUN is running at http://localhost:${port}`);
  for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => close().then(() => process.exit(0)));
}
