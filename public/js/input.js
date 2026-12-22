import { UP, RIGHT, DOWN, LEFT } from '../../shared/constants.js';

const KEYS = {
  ArrowUp: UP, KeyW: UP,
  ArrowRight: RIGHT, KeyD: RIGHT,
  ArrowDown: DOWN, KeyS: DOWN,
  ArrowLeft: LEFT, KeyA: LEFT,
};
const SWIPE = 16; // px of finger travel that counts as a turn

/** Arrow keys, WASD, or swipes to steer; space for the pulse. */
export function listen(surface, { active, onSteer, onPulse, onMute }) {
  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.('input')) return;
    if (e.code === 'KeyM' && !e.repeat) return onMute();
    if (!active()) return;
    if (e.code in KEYS) {
      e.preventDefault();
      onSteer(KEYS[e.code]);
    } else if (e.code === 'Space') {
      e.preventDefault();
      if (!e.repeat) onPulse();
    }
  });

  let from = null;
  surface.addEventListener('pointerdown', (e) => {
    from = { id: e.pointerId, x: e.clientX, y: e.clientY };
  });
  surface.addEventListener('pointermove', (e) => {
    if (!from || e.pointerId !== from.id || !active()) return;
    const dx = e.clientX - from.x;
    const dy = e.clientY - from.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < SWIPE) return;
    if (Math.abs(dx) > Math.abs(dy)) onSteer(dx > 0 ? RIGHT : LEFT);
    else onSteer(dy > 0 ? DOWN : UP);
    // Measure from here, so one finger can weave through several turns.
    from.x = e.clientX;
    from.y = e.clientY;
  });
  for (const type of ['pointerup', 'pointercancel']) {
    surface.addEventListener(type, (e) => {
      if (from?.id === e.pointerId) from = null;
    });
  }
}
