import test from 'node:test';
import assert from 'node:assert/strict';
import { WebSocket } from 'ws';
import { startServer } from '../server/index.js';
import { resolvePath } from '../server/static.js';

/** Test client that records messages and can wait for one. */
async function client(port, hello) {
  const socket = new WebSocket(`ws://localhost:${port}/ws`);
  const seen = [];
  const waiting = new Set();
  socket.on('message', (data) => {
    const msg = JSON.parse(data);
    seen.push(msg);
    for (const w of waiting) if (w.match(msg)) { waiting.delete(w); w.resolve(msg); }
  });
  await new Promise((resolve, reject) => socket.once('open', resolve).once('error', reject));
  const api = {
    socket,
    seen,
    send: (msg) => socket.send(typeof msg === 'string' ? msg : JSON.stringify(msg)),
    until: (match) => {
      const found = seen.find(match);
      if (found) return Promise.resolve(found);
      return new Promise((resolve) => waiting.add({ match, resolve }));
    },
    get: (t) => api.until((m) => m.t === t),
  };
  if (hello) api.send({ t: 'join', ...hello });
  return api;
}

test('two people meet in a private room and play a synced round', async () => {
  const server = await startServer();
  try {
    const ann = await client(server.port, { name: 'Ann', mode: 'create' });
    const { code, id: annId } = await ann.get('welcome');
    assert.match(code, /^[A-Z]{4}$/);
    const ben = await client(server.port, { name: '<b>Ben', mode: 'code', code: code.toLowerCase() });
    const { id: benId } = await ben.get('welcome');
    await ann.until((m) => m.t === 'room' && m.members.length === 2);

    ann.send({ t: 'bots', n: 0 });
    ann.send({ t: 'start' });
    const [a, b] = await Promise.all([ann.get('round'), ben.get('round')]);
    assert.equal(a.seed, b.seed);
    assert.deepEqual(a.players.map((p) => p.id), [annId, benId]);

    // Junk must not upset the server.
    for (const junk of ['{', '[]', 'null', '"x"', '{"t":"i","k":{},"d":[]}', '{"t":"join","mode":"quick"}']) ben.send(junk);

    // Steer Ben once the countdown is over and see both clients told about it.
    const ready = await ben.until((m) => m.t === 's' && m.k > a.start);
    for (let d = 0; d < 4; d++) ben.send({ t: 'i', k: ready.k + 1 + d * 6, d });
    const from = ready.p.find((p) => p[0] === benId);
    const moved = (m) => m.t === 's' && m.p.some((p) => p[0] === benId && (p[1] !== from[1] || p[2] !== from[2]));
    await Promise.all([ann.until(moved), ben.until(moved)]);

    ben.socket.close();
    const over = await ann.get('over');
    assert.equal(over.standings[0].id, annId);
  } finally {
    await server.close();
  }
});

test('quick play seats strangers together, and empty rooms are cleaned up', async () => {
  const server = await startServer();
  try {
    const one = await client(server.port, { name: 'One', mode: 'quick' });
    const two = await client(server.port, { name: 'Two', mode: 'quick' });
    const [w1, w2] = await Promise.all([one.get('welcome'), two.get('welcome')]);
    assert.equal(w1.code, w2.code);
    assert.equal(server.lobby.rooms.size, 1);
    one.socket.close();
    two.socket.close();
    for (let i = 0; i < 50 && server.lobby.rooms.size; i++) await new Promise((r) => setTimeout(r, 20));
    assert.equal(server.lobby.rooms.size, 0);
  } finally {
    await server.close();
  }
});

test('partners are found separately from rivals, and only by asking for one', async () => {
  const server = await startServer();
  try {
    const rival = await client(server.port, { name: 'Rival', mode: 'quick' });
    const one = await client(server.port, { name: 'One', mode: 'quick', coop: true, ch: 3 });
    const two = await client(server.port, { name: 'Two', mode: 'quick', coop: true });
    const [r, w1, w2] = await Promise.all([rival, one, two].map((c) => c.get('welcome')));
    assert.equal(w1.code, w2.code);
    assert.notEqual(w1.code, r.code);
    const { coop, members } = await two.until((m) => m.t === 'room' && m.members.length === 2);
    assert.deepEqual([coop, members[0].ch], [true, 3]);

    const host = await client(server.port, { name: 'Host', mode: 'create', coop: true });
    const room = await host.get('room');
    assert.deepEqual([room.coop, room.pub, room.bots], [true, false, 0]);
  } finally {
    await server.close();
  }
});

test('bad room codes, floods and oversized messages are refused', async () => {
  const server = await startServer();
  const closed = (c) => new Promise((resolve) => c.socket.once('close', resolve));
  try {
    const lost = await client(server.port, { mode: 'code', code: 'ZZZZ' });
    assert.match((await lost.get('err')).message, /No room/);

    const flood = await client(server.port, { mode: 'create' });
    await flood.get('welcome');
    const shut = closed(flood);
    for (let i = 0; i < 400; i++) flood.send({ t: 'i', k: 1, d: 1 });
    assert.equal(await shut, 1008);

    const big = await client(server.port);
    const dropped = closed(big);
    big.send('x'.repeat(5000));
    assert.equal(await dropped, 1009);
  } finally {
    await server.close();
  }
});

test('only public and shared files are served', async () => {
  const server = await startServer();
  const status = async (path) => (await fetch(`http://localhost:${server.port}${path}`)).status;
  try {
    for (const path of ['/', '/style.css', '/js/main.js', '/shared/world.js', '/fonts/pixelify-sans.woff2', '/healthz']) {
      assert.equal(await status(path), 200, path);
    }
    for (const path of ['/server/index.js', '/package.json', '/shared/', '/shared/%2e%2e/package.json', '/%00', '/%']) {
      assert.equal(await status(path), 404, path);
    }
    for (const path of ['/..%2f..%2fpackage.json', '/shared/..%2fserver%2findex.js', '/shared/..%2f..%2fetc%2fpasswd']) {
      assert.equal(resolvePath(path), null, path);
    }
  } finally {
    await server.close();
  }
});

test('text travels compressed, and unchanged files are not sent again', async () => {
  const server = await startServer();
  const ask = (path, headers) => fetch(`http://localhost:${server.port}${path}`, { headers });
  const three = '/vendor/three/three.core.min.js';
  try {
    const [zipped, plain, font] = await Promise.all([
      ask(three, { 'accept-encoding': 'gzip' }),
      ask(three, { 'accept-encoding': 'identity' }),
      ask('/fonts/jersey-25.woff2', { 'accept-encoding': 'gzip' }),
    ]);
    assert.equal(zipped.headers.get('content-encoding'), 'gzip');
    assert.equal(plain.headers.get('content-encoding'), null);
    assert.equal(font.headers.get('content-encoding'), null, 'already compressed');
    const sizes = [zipped, plain].map((r) => Number(r.headers.get('content-length')));
    assert.ok(sizes[0] < sizes[1] / 2, `${sizes}`);
    assert.equal(await zipped.text(), await plain.text());

    const again = await ask(three, { 'accept-encoding': 'gzip', 'if-none-match': zipped.headers.get('etag') });
    assert.equal(again.status, 304);
  } finally {
    await server.close();
  }
});
