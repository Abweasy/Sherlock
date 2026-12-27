// What the page is doing right now, shared by everything that draws it.
import { Predictor } from './predictor.js';

export const app = {
  scene: null, // a Predictor during a round, otherwise the title screen's Demo
  connection: null,
  offline: false, // playing inside this tab, without a server
  mine: [], // the ids that people on this device have in the current room
  room: null, // latest 'room' message
  results: null, // latest 'over' message
};
export const playing = () => app.scene instanceof Predictor;
export const isMine = (id) => app.mine.includes(id);
/** Are two people sharing this screen? */
export const isShared = () => app.mine.length > 1;

export const $ = (id) => document.getElementById(id);

export function setText(element, value) {
  const text = String(value);
  if (element.textContent !== text) element.textContent = text;
}

export function make(tag, className = '', text = '') {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text) element.textContent = text;
  return element;
}

const memory = new Map(); // for browsers that refuse to store anything
export const store = {
  get(key) {
    try {
      return localStorage.getItem(`overrun.${key}`) ?? memory.get(key) ?? '';
    } catch {
      return memory.get(key) ?? '';
    }
  },
  set(key, value) {
    memory.set(key, String(value));
    try {
      localStorage.setItem(`overrun.${key}`, value);
    } catch { /* private browsing */ }
  },
};
