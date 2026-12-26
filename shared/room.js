import {
  EMOTES, HATS, MAX_PLAYERS, SNAPSHOT_EVERY, TICK_RATE, OUT, seconds,
} from './constants.js';
import { World } from './world.js';
import { giveAwards } from './awards.js';
import {
  cleanHat, cleanName, packBug, packPlayer,
} from './protocol.js';

const PUBLIC_FILL = 5; // public rounds are topped up with bots to this many
const LOBBY_TICKS = seconds(5);
const RESULT_TICKS = seconds(11);
const EMOTE_GAP = seconds(0.6);
const LINGER = [seconds(2), seconds(25)]; // how long bots play on without people, at least and at most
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
    this.clock = 0; // ticks since the room opened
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
  join({ name: rawName, hat: rawHat }, send) {
    if (this.members.size >= MAX_PLAYERS) return 0;
    const name = cleanName(rawName);
    const hat = cleanHat(rawHat);
    const seat = this.#spareSeat();
    const used = new Set([...this.members.values()].map((m) => m.color));
    let color = seat?.color ?? 0;
    while (used.has(color)) color = (color + 1) % MAX_PLAYERS;
    const id = seat?.id ?? this.nextId++;
    if (seat) this.world.takeSeat(seat, { name, color, hat });
    this.members.set(id, {
      id, name, color, hat, wins: 0, quietUntil: 0, skip: false, send,
    });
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
    const member = this.members.get(id);
    if (!member || msg === null || typeof msg !== 'object') return;
    const world = this.phase === 'play' ? this.world : null;
    switch (msg.t) {
      case 'i':
        world?.input(id, msg.k, msg.d);
        break;
      case 'use':
        world?.requestUse(id, msg.k);
        break;
      case 'pulse':
        world?.requestPulse(id);
        break;
      case 'haunt':
        world?.haunt(id, msg.x, msg.y);
        break;
      case 'say':
        if (!Number.isInteger(msg.n) || msg.n < 0 || msg.n >= EMOTES) return;
        if (this.clock < member.quietUntil) return;
        member.quietUntil = this.clock + EMOTE_GAP;
        this.#broadcast(JSON.stringify({ t: 'say', id, n: msg.n }));
        break;
      case 'skip':
        // Out, and done with watching the bots.
        member.skip = true;
        break;
      case 'hat':
        // Between rounds only: nobody changes their head mid-chase.
        if (world) return;
        member.hat = cleanHat(msg.n);
        this.#announce();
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
    this.clock++;
    if (this.phase === 'play') {
      this.#tickRound();
    } else if (this.timer > 0 && --this.timer === 0 && this.isPublic) {
      this.startRound();
    }
  }

  startRound() {
    const players = [...this.members.values()].map(({ id, name, color, hat }) => ({ id, name, color, hat }));
    const wanted = this.isPublic ? PUBLIC_FILL - players.length : this.bots;
    const count = Math.max(0, Math.min(wanted, MAX_PLAYERS - players.length));
    const used = new Set(players.map((p) => p.color));
    const offset = Math.floor(this.random() * BOT_NAMES.length);
    for (let i = 0; i < count; i++) {
      let color = 0;
      while (used.has(color)) color++;
      used.add(color);
      const name = BOT_NAMES[(offset + i) % BOT_NAMES.length];
      const hat = Math.floor(this.random() * HATS);
      players.push({ id: this.nextId++, name, color, hat, bot: true });
    }
    if (!players.length) return;
    this.world = new World({ seed: Math.floor(this.random() * 2 ** 31), players });
    this.phase = 'play';
    this.humansGone = 0;
    for (const m of this.members.values()) m.skip = false;
    this.#broadcast(this.#roundMessage());
    this.#broadcast(this.#snapshotMessage(this.world.drain()));
    this.#announce();
  }

  #tickRound() {
    const { world } = this;
    world.step();
    // Once only bots are left, people may haunt them for a while or move on.
    const humans = world.players.filter((p) => !p.bot);
    if (humans.length && humans.every((p) => p.st === OUT)) this.humansGone++;
    const bored = [...this.members.values()].every((m) => m.skip);
    const done = world.over || this.humansGone > LINGER[bored ? 0 : 1];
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
      players: world.players.map(({ id, name, color, hat, bot }) => ({ id, name, color, hat, bot })),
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
      tr: world.traps.map(({ id, x, y, by }) => [id, x, y, by]),
      ev: world.event ? [world.event.kind, world.event.from, world.event.to] : 0,
      l: lead,
      dots,
      e: events,
    });
  }

  #overMessage() {
    return JSON.stringify({
      t: 'over',
      next: this.isPublic ? Math.ceil(this.timer / TICK_RATE) : 0,
      standings: this.world.standings().map(({ id, name, color, hat, bot, score, row, stats }) =>
        ({ id, name, color, hat, bot, score, row, stats })),
      awards: giveAwards(this.world.players),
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
      members: [...this.members.values()].map(({ id, name, color, hat, wins }) => ({ id, name, color, hat, wins })),
    }));
  }

  #broadcast(text) {
    for (const m of this.members.values()) m.send(text);
  }
}
