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

  #create(isPublic) {
    if (this.rooms.size >= MAX_ROOMS) return null;
    let code;
    do {
      code = Array.from({ length: 4 }, () => LETTERS[randomInt(LETTERS.length)]).join('');
    } while (this.rooms.has(code));
    const room = new Room({ code, isPublic });
    this.rooms.set(code, room);
    return room;
  }

  /** Returns { room } or { error }. */
  find(mode, rawCode) {
    if (mode === 'code') {
      const room = this.rooms.get(cleanCode(rawCode));
      if (!room) return { error: 'No room with that code. Check it and try again.' };
      if (room.size >= MAX_PLAYERS) return { error: 'That room is full.' };
      return { room };
    }
    if (mode === 'quick') {
      // Fill up the busiest room, so people meet people rather than bots.
      const open = [...this.rooms.values()]
        .filter((r) => r.isPublic && r.welcoming)
        .sort((a, b) => b.size - a.size);
      if (open.length) return { room: open[0] };
    }
    const room = this.#create(mode === 'quick');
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
