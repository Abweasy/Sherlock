import {
  MAX_PLAYERS, SNAPSHOT_EVERY, TICK_RATE, OUT,
} from './constants.js';
import { World } from './world.js';
import { cleanName, packBug, packPlayer } from './protocol.js';

const PUBLIC_FILL = 5; // public rounds are topped up with bots to this many
const LOBBY_TICKS = 5 * TICK_RATE;
const RESULT_TICKS = 9 * TICK_RATE;
const BOT_NAMES = ['Ada', 'Turing', 'Hopper', 'Knuth', 'Lovelace', 'Dijkstra', 'Hamilton', 'Babbage'];

/**
 * One game room: members, lobby, rounds. Knows nothing about sockets, so the
 * same class runs on the server and, for offline practice, in the browser.
 */
export class Room {
  constructor({ code = '', isPublic = false, bots = isPublic ? 0 : 3, random = Math.random } = {}) {
    this.code = code;
    this.isPublic = isPublic;
    this.bots = bots;
    this.random = random;
    this.members = new Map();
    this.nextId = 1;
    this.phase = 'lobby';
    this.timer = 0;
    this.world = null;
    this.humansGone = 0;
  }

  get size() {
    return this.members.size;
  }

  get host() {
    return this.members.keys().next().value ?? 0;
  }

  /** Public rounds are drop-in: newcomers replace a bot that is still running. */
  #spareSeat() {
    return this.isPublic && this.phase === 'play' ? this.world.spareBot() : undefined;
  }

  /** Can someone who joins now play within a few seconds? */
  get welcoming() {
    return this.members.size < MAX_PLAYERS && (this.phase !== 'play' || !!this.#spareSeat());
  }

  /** `send` receives JSON strings. Returns the member id, or 0 if full. */
  join(rawName, send) {
    if (this.members.size >= MAX_PLAYERS) return 0;
    const name = cleanName(rawName);
    const seat = this.#spareSeat();
    const used = new Set([...this.members.values()].map((m) => m.color));
    let color = seat?.color ?? 0;
    while (used.has(color)) color = (color + 1) % MAX_PLAYERS;
    const id = seat?.id ?? this.nextId++;
    if (seat) this.world.takeSeat(seat, name, color);
    this.members.set(id, { id, name, color, wins: 0, send });
    send(JSON.stringify({ t: 'welcome', id, code: this.code, pub: this.isPublic }));
    if (this.world) {
      send(this.#roundMessage());
      send(this.#snapshotMessage({ dots: [], events: [] }));
      if (this.phase === 'over') send(this.#overMessage());
    } else if (this.isPublic && this.members.size === 1) {
      this.timer = LOBBY_TICKS;
    }
    this.#announce();
    return id;
  }

  leave(id) {
    if (!this.members.delete(id)) return;
    if (this.world && this.phase === 'play') this.world.removePlayer(id);
    this.#announce();
  }

  /** Handle one parsed, untrusted client message. */
  message(id, msg) {
    if (!this.members.has(id) || msg === null || typeof msg !== 'object') return;
    switch (msg.t) {
      case 'i':
        if (this.phase === 'play') this.world.input(id, msg.k, msg.d);
        break;
      case 'pulse':
        if (this.phase === 'play') this.world.requestPulse(id);
        break;
      case 'bots':
        if (this.isPublic || id !== this.host || !Number.isInteger(msg.n)) return;
        this.bots = Math.max(0, Math.min(MAX_PLAYERS - 1, msg.n));
        this.#announce();
        break;
      case 'start':
        if (this.isPublic || id !== this.host || this.phase === 'play') return;
        this.startRound();
        break;
    }
  }

  tick() {
    if (this.phase === 'play') {
      this.#tickRound();
    } else if (this.timer > 0 && --this.timer === 0 && this.isPublic) {
      this.startRound();
    }
  }

  startRound() {
    const players = [...this.members.values()].map(({ id, name, color }) => ({ id, name, color }));
    const wanted = this.isPublic ? PUBLIC_FILL - players.length : this.bots;
    const count = Math.max(0, Math.min(wanted, MAX_PLAYERS - players.length));
    const used = new Set(players.map((p) => p.color));
    const offset = Math.floor(this.random() * BOT_NAMES.length);
    for (let i = 0; i < count; i++) {
      let color = 0;
      while (used.has(color)) color++;
      used.add(color);
      const name = BOT_NAMES[(offset + i) % BOT_NAMES.length];
      players.push({ id: this.nextId++, name, color, bot: true });
    }
    if (!players.length) return;
    this.world = new World({ seed: Math.floor(this.random() * 2 ** 31), players });
    this.phase = 'play';
    this.humansGone = 0;
    this.#broadcast(this.#roundMessage());
    this.#broadcast(this.#snapshotMessage(this.world.drain()));
    this.#announce();
  }

  #tickRound() {
    const { world } = this;
    world.step();
    // Nobody wants to watch bots play out the rest of the round.
    const humans = world.players.filter((p) => !p.bot);
    if (humans.length && humans.every((p) => p.st === OUT)) this.humansGone++;
    const done = world.over || this.humansGone > 2 * TICK_RATE;
    if (done || world.tick % SNAPSHOT_EVERY === 0) {
      this.#broadcast(this.#snapshotMessage(world.drain()));
    }
    if (done) this.#finish();
  }

  #finish() {
    this.phase = 'over';
    this.timer = RESULT_TICKS;
    const winner = this.members.get(this.world.standings()[0].id);
    if (winner && this.world.players.length > 1) winner.wins++;
    this.#broadcast(this.#overMessage());
    this.#announce();
  }

  #roundMessage() {
    const { world } = this;
    return JSON.stringify({
      t: 'round',
      seed: world.maze.seed,
      start: world.start,
      eaten: [...world.eaten],
      players: world.players.map(({ id, name, color, bot }) => ({ id, name, color, bot })),
    });
  }

  #snapshotMessage({ dots, events }) {
    const { world } = this;
    const lead = {};
    for (const p of world.players) if (!p.bot) lead[p.id] = p.lead;
    return JSON.stringify({
      t: 's',
      k: world.tick,
      g: world.glitch,
      gv: world.glitchStep,
      p: world.players.map(packPlayer),
      b: world.bugs.map(packBug),
      l: lead,
      dots,
      e: events,
    });
  }

  #overMessage() {
    return JSON.stringify({
      t: 'over',
      next: this.isPublic ? Math.ceil(this.timer / TICK_RATE) : 0,
      standings: this.world.standings().map((p) => ({
        id: p.id, name: p.name, color: p.color, bot: p.bot, score: p.score, row: p.row,
      })),
    });
  }

  #announce() {
    this.#broadcast(JSON.stringify({
      t: 'room',
      code: this.code,
      pub: this.isPublic,
      phase: this.phase,
      host: this.host,
      bots: this.bots,
      wait: this.phase === 'lobby' ? Math.ceil(this.timer / TICK_RATE) : 0,
      members: [...this.members.values()].map(({ id, name, color, wins }) => ({ id, name, color, wins })),
    }));
  }

  #broadcast(text) {
    for (const m of this.members.values()) m.send(text);
  }
}
