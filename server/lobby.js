import { randomInt } from 'node:crypto';
import { Room } from '../shared/room.js';
import { MAX_PLAYERS } from '../shared/constants.js';
import { cleanCode } from '../shared/protocol.js';

// No vowels, so codes never spell anything.
const LETTERS = 'BCDFGHJKLMNPQRSTVWXZ';
const MAX_ROOMS = 300;

/** Owns every room and decides which one a newcomer lands in. */
export class Lobby {
  constructor() {
    this.rooms = new Map();
  }

  #create(options) {
    if (this.rooms.size >= MAX_ROOMS) return null;
    let code;
    do {
      code = Array.from({ length: 4 }, () => LETTERS[randomInt(LETTERS.length)]).join('');
    } while (this.rooms.has(code));
    const room = new Room({ code, ...options });
    this.rooms.set(code, room);
    return room;
  }

  /**
   * Where a newcomer goes: the room with this 'code', any public room for
   * 'quick', and otherwise a new private one. Returns { room } or { error }.
   */
  find({ mode, code, coop: wantsCoop }) {
    const coop = wantsCoop === true;
    if (mode === 'code') {
      const room = this.rooms.get(cleanCode(code));
      if (!room) return { error: 'No room with that code. Check it and try again.' };
      if (room.size >= MAX_PLAYERS) return { error: 'That room is full.' };
      return { room };
    }
    if (mode === 'quick') {
      // Fill up the busiest room, so people meet people rather than bots.
      const open = [...this.rooms.values()]
        .filter((r) => r.isPublic && r.coop === coop && r.welcoming)
        .sort((a, b) => b.size - a.size);
      if (open.length) return { room: open[0] };
    }
    const room = this.#create({ isPublic: mode === 'quick', coop });
    return room ? { room } : { error: 'The server is full right now. Try again in a minute.' };
  }

  leave(room, id) {
    room.leave(id);
    if (room.size === 0) this.rooms.delete(room.code);
  }

  tick() {
    for (const room of this.rooms.values()) room.tick();
  }
}
