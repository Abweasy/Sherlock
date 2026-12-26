// The Ins key: junk windows all over a rival's screen.
import { make } from './app.js';

const JUNK = [
  ['Update available', 'Your maze is 4,096 versions behind. Update now?', ['Later', 'Much later']],
  ['Congratulations!', 'You are the 1,000,000th player to be chased today.', ['Claim my bug']],
  ['Low disk space', 'Drive C: is full of dots. Eat some and try again.', ['Fine']],
  ['Cookies', 'This maze uses cookies. The bugs got to them first.', ['OK', 'OK, but sadder']],
  ['Are you still there?', 'Press any key. No, not that one.', ['Yes', 'Also yes']],
  ['Error 0xBEEF', 'Something happened. We are as surprised as you are.', ['Cool']],
  ['Printer not found', 'There is no printer in this maze. Print anyway?', ['Print', 'Panic']],
  ['More memory!', 'Download 640K of extra memory. It ought to be enough.', ['Download']],
  ['Paperclip', 'It looks like you are running for your life. Need help?', ['No', 'No!']],
  ['Password expired', 'Choose a new one. It must contain a dropper and a haiku.', ['Refuse']],
];
const COUNT = 4;

export class Popups {
  constructor(root, onClose) {
    this.root = root;
    this.onClose = onClose;
    this.timers = [];
  }

  open() {
    const deck = [...JUNK].sort(() => Math.random() - 0.5).slice(0, COUNT);
    deck.forEach((junk, i) => {
      this.timers.push(setTimeout(() => this.#window(junk, i), i * 170));
    });
  }

  #window([title, text, buttons], i) {
    const box = make('div', 'junk');
    const bar = make('div', 'bar', title);
    const cross = make('button', 'cross', '×');
    bar.append(cross);
    const row = make('div', 'row');
    const all = [cross, ...buttons.map((label) => make('button', '', label))];
    row.append(...all.slice(1));
    box.append(bar, make('p', '', text), row);
    // One in each corner of the middle of the screen, more or less.
    box.style.left = `${(i % 2 ? 56 : 28) + Math.random() * 16 - 8}%`;
    box.style.top = `${(i < 2 ? 32 : 58) + Math.random() * 12 - 6}%`;
    for (const button of all) {
      button.tabIndex = -1;
      button.type = 'button';
      button.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        box.remove();
        this.onClose();
      });
    }
    this.root.append(box);
    this.timers.push(setTimeout(() => box.remove(), 3600 + i * 500));
  }

  clear() {
    this.timers.forEach(clearTimeout);
    this.timers = [];
    this.root.replaceChildren();
  }
}
