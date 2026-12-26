import { UP, RIGHT, DOWN, LEFT, EMOTES } from '../../shared/constants.js';

const KEYS = {
  ArrowUp: UP, KeyW: UP,
  ArrowRight: RIGHT, KeyD: RIGHT,
  ArrowDown: DOWN, KeyS: DOWN,
  ArrowLeft: LEFT, KeyA: LEFT,
};
const USE = ['KeyE', 'Enter', 'NumpadEnter'];
const SWIPE = 16; // px of finger travel that counts as a turn
const TAP = 12; // px a finger may wander and still count as a tap
const STICK = 0.5;

/**
 * Keyboard, fingers and mouse. `on` holds a function per action: steer(dir),
 * pulse(), use(), say(n), mute(), menu(), tap(x, y), hover(x, y).
 */
export function listen(surface, active, on) {
  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.('input, dialog')) return;
    if (e.code === 'KeyM' && !e.repeat) return on.mute();
    if (e.code === 'Escape' && !e.repeat) return on.menu();
    if (!active()) return;
    // Someone tabbing through the page can still press what they land on.
    if ((e.code === 'Space' || e.code === 'Enter') && e.target.closest?.('button')) return;
    const digit = /^(?:Digit|Numpad)([1-9])$/.exec(e.code);
    if (e.code in KEYS) on.steer(KEYS[e.code]);
    else if (e.repeat && (e.code === 'Space' || USE.includes(e.code))) { /* one press, one shot */ }
    else if (e.code === 'Space') on.pulse();
    else if (USE.includes(e.code)) on.use();
    else if (digit && digit[1] <= EMOTES) on.say(digit[1] - 1);
    else return;
    e.preventDefault();
  });

  let finger = null;
  surface.addEventListener('pointerdown', (e) => {
    finger = { id: e.pointerId, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY };
  });
  surface.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse') on.hover(e.clientX, e.clientY);
    if (!finger || e.pointerId !== finger.id || !active()) return;
    const dx = e.clientX - finger.x;
    const dy = e.clientY - finger.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < SWIPE) return;
    if (Math.abs(dx) > Math.abs(dy)) on.steer(dx > 0 ? RIGHT : LEFT);
    else on.steer(dy > 0 ? DOWN : UP);
    // Measure from here, so one finger can weave through several turns.
    finger.x = e.clientX;
    finger.y = e.clientY;
  });
  surface.addEventListener('pointerup', (e) => {
    if (finger?.id !== e.pointerId) return;
    const still = Math.hypot(e.clientX - finger.x0, e.clientY - finger.y0) < TAP;
    finger = null;
    if (still && active()) on.tap(e.clientX, e.clientY);
  });
  surface.addEventListener('pointercancel', (e) => {
    if (finger?.id === e.pointerId) finger = null;
  });
}

/** Every connected controller. An embedded page may not be allowed to ask. */
function gamepads() {
  try {
    return navigator.getGamepads?.() ?? [];
  } catch {
    return [];
  }
}

/** Game controllers have no events, so ask them once per frame. */
export function padReader(active, on) {
  let steer = -1;
  const held = new Set();
  return () => {
    for (const pad of gamepads()) {
      if (!pad?.connected || pad.mapping !== 'standard') continue;
      const down = (n) => !!pad.buttons[n]?.pressed;
      const [x, y] = pad.axes;
      let dir = -1;
      if (down(12)) dir = UP;
      else if (down(15)) dir = RIGHT;
      else if (down(13)) dir = DOWN;
      else if (down(14)) dir = LEFT;
      else if (Math.hypot(x, y) > STICK) dir = Math.abs(x) > Math.abs(y) ? (x > 0 ? RIGHT : LEFT) : y > 0 ? DOWN : UP;
      if (!active()) return;
      if (dir !== steer && dir >= 0) on.steer(dir);
      steer = dir;
      for (const [n, act] of [[0, on.use], [1, on.pulse], [2, on.pulse], [3, () => on.say(2)], [9, on.menu]]) {
        if (down(n) && !held.has(n)) act();
        if (down(n)) held.add(n);
        else held.delete(n);
      }
      return;
    }
  };
}
