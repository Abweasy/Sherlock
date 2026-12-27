// Keyboard, fingers, mouse and gamepads, for one person or for two who share
// this device.
import {
  NONE, UP, RIGHT, DOWN, LEFT, EMOTES,
} from '../../shared/constants.js';

const WASD = { KeyW: UP, KeyD: RIGHT, KeyS: DOWN, KeyA: LEFT };
const ARROWS = { ArrowUp: UP, ArrowRight: RIGHT, ArrowDown: DOWN, ArrowLeft: LEFT };
const SWIPE = 16; // px of finger travel that counts as a turn
const TAP = 12; // px a finger may wander and still count as a tap
const STICK = 0.5;

/** key code -> { who, dir } or { who, button } */
const bind = (who, steer, buttons) => [
  ...Object.entries(steer).map(([code, dir]) => [code, { who, dir }]),
  ...Object.entries(buttons).map(([code, button]) => [code, { who, button }]),
];
const ALONE = new Map(bind(0, { ...WASD, ...ARROWS }, {
  Space: 'go', KeyE: 'use', Enter: 'use', NumpadEnter: 'use',
}));
const TOGETHER = new Map([
  ...bind(0, WASD, { Space: 'go', KeyE: 'use' }),
  ...bind(1, ARROWS, {
    Enter: 'go', NumpadEnter: 'go', ShiftRight: 'use', Slash: 'use', Numpad0: 'use',
  }),
]);

/**
 * Listen to keys, fingers and the mouse. `people` tells how many share this
 * device, and `active` whether they are playing right now. `on` holds a
 * function for each thing they can do, of which `who` is 0 or 1:
 * steer(dir, who), release(dir, who) with the direction still held or NONE,
 * press('go' or 'use', who), say(n, who), mute(), menu(), tap(x, y), hover(x, y).
 */
export function listen(surface, { people, active }, on) {
  const held = [[], []]; // directions, the latest last
  const keyOf = (code) => (people() > 1 ? TOGETHER : ALONE).get(code);

  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.('input')) return;
    if (e.code === 'KeyM' && !e.repeat) return on.mute();
    // An open window looks after itself, but characters are chosen with the
    // same keys as everything else.
    const open = [...document.querySelectorAll('dialog[open]')].at(-1);
    if (open && open.id !== 'picker') return;
    const key = keyOf(e.code);
    if (open) {
      if (key?.dir === undefined) return;
      on.steer(key.dir, key.who);
      e.preventDefault();
      return;
    }
    if ((e.code === 'Escape' || e.code === 'KeyP') && !e.repeat) {
      e.preventDefault(); // or Escape would close the menu it has just opened
      return on.menu();
    }
    if (!active()) return;
    // Someone tabbing through the page can still press what they land on.
    if ((e.code === 'Space' || e.code === 'Enter') && e.target.closest?.('button')) return;
    const digit = /^(Digit|Numpad)([1-9])$/.exec(e.code);
    if (key?.dir !== undefined) {
      if (!e.repeat) held[key.who].push(key.dir);
      on.steer(key.dir, key.who);
    } else if (key) {
      if (!e.repeat) on.press(key.button, key.who); // one press, one shot
    } else if (digit && digit[2] <= EMOTES) {
      if (!e.repeat) on.say(digit[2] - 1, digit[1] === 'Numpad' ? people() - 1 : 0);
    } else {
      return;
    }
    e.preventDefault();
  });
  window.addEventListener('keyup', (e) => {
    const key = keyOf(e.code);
    if (key?.dir === undefined) return;
    held[key.who] = held[key.who].filter((dir) => dir !== key.dir);
    if (active()) on.release(held[key.who].at(-1) ?? NONE, key.who);
  });
  window.addEventListener('blur', () => held.forEach((_, who) => (held[who] = [])));

  // Each finger steers whoever sits on that side of the screen.
  const fingers = new Map();
  surface.addEventListener('pointerdown', (e) => {
    const who = people() > 1 && e.clientX > surface.clientWidth / 2 ? 1 : 0;
    fingers.set(e.pointerId, { who, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY });
  });
  surface.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse') on.hover(e.clientX, e.clientY);
    const finger = fingers.get(e.pointerId);
    if (!finger || !active()) return;
    const dx = e.clientX - finger.x;
    const dy = e.clientY - finger.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < SWIPE) return;
    if (Math.abs(dx) > Math.abs(dy)) on.steer(dx > 0 ? RIGHT : LEFT, finger.who);
    else on.steer(dy > 0 ? DOWN : UP, finger.who);
    // Measure from here, so one finger can weave through several turns.
    finger.x = e.clientX;
    finger.y = e.clientY;
  });
  const lift = (e, meant) => {
    const finger = fingers.get(e.pointerId);
    if (!finger) return;
    fingers.delete(e.pointerId);
    if (!active()) return;
    on.release(NONE, finger.who);
    if (meant && Math.hypot(e.clientX - finger.x0, e.clientY - finger.y0) < TAP) on.tap(e.clientX, e.clientY);
  };
  surface.addEventListener('pointerup', (e) => lift(e, true));
  surface.addEventListener('pointercancel', (e) => lift(e, false));
}

/** Every connected controller. An embedded page may not be allowed to ask. */
function gamepads() {
  try {
    return [...(navigator.getGamepads?.() ?? [])].filter((pad) => pad?.connected && pad.mapping === 'standard');
  } catch {
    return [];
  }
}

function headingOf(pad) {
  const down = (n) => !!pad.buttons[n]?.pressed;
  if (down(12)) return UP;
  if (down(15)) return RIGHT;
  if (down(13)) return DOWN;
  if (down(14)) return LEFT;
  const [x = 0, y = 0] = pad.axes;
  if (Math.hypot(x, y) < STICK) return NONE;
  if (Math.abs(x) > Math.abs(y)) return x > 0 ? RIGHT : LEFT;
  return y > 0 ? DOWN : UP;
}

/**
 * Game controllers have no events, so ask them once per frame. `able` tells
 * whether anyone is listening. With two people and one pad, the pad is for the
 * second of them, and the first keeps the keyboard.
 */
export function padReader({ people, able }, on) {
  const past = new Map(); // pad index -> what it was doing: { dir, held }
  const buttons = [
    [0, (who) => on.press('use', who)], [1, (who) => on.press('go', who)], [2, (who) => on.press('go', who)],
    [3, (who) => on.say(2, who)], [9, () => on.menu()],
  ];
  return () => {
    const pads = gamepads();
    pads.forEach((pad, i) => {
      const who = people() < 2 ? 0 : pads.length < 2 ? 1 : i % 2;
      const was = past.get(pad.index) ?? { dir: NONE, held: new Set() };
      past.set(pad.index, was);
      const dir = headingOf(pad);
      if (dir !== was.dir && able()) {
        if (dir === NONE) on.release(NONE, who);
        else on.steer(dir, who);
      }
      was.dir = dir;
      for (const [n, act] of buttons) {
        const down = !!pad.buttons[n]?.pressed;
        if (down && !was.held.has(n) && able()) act(who);
        if (down) was.held.add(n);
        else was.held.delete(n);
      }
    });
  };
}
