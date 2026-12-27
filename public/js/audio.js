// Every sound is made on the spot from oscillators and noise; no audio files.
import { store } from './app.js';
import { Music } from './music.js';

const LOUD = { effects: 0.75, music: 0.24 };
const on = { effects: store.get('muted') !== '1', music: store.get('quiet') !== '1' };
let ctx = null;
let gains = null;
let table = null;
let tunes = null;

/** Browsers only allow sound after a gesture, so call this from one. */
export function wakeAudio() {
  const Context = window.AudioContext || window.webkitAudioContext;
  if (!Context) return;
  if (!ctx) {
    ctx = new Context();
    const out = ctx.createDynamicsCompressor();
    out.threshold.value = -12;
    out.ratio.value = 5;
    out.connect(ctx.destination);
    gains = {};
    for (const part of ['effects', 'music']) {
      gains[part] = ctx.createGain();
      gains[part].gain.value = on[part] ? LOUD[part] : 0;
      gains[part].connect(out);
    }
    table = makeSounds(ctx, gains.effects);
    tunes = new Music(ctx, gains.music);
    setInterval(() => {
      if (on.music && ctx.state === 'running' && !document.hidden) tunes.fill(ctx.currentTime + 0.25);
    }, 60);
  }
  if (ctx.state !== 'running') ctx.resume().catch(() => {});
}

export const isOn = (part) => on[part];
export function toggle(part) {
  on[part] = !on[part];
  store.set(part === 'effects' ? 'muted' : 'quiet', on[part] ? '0' : '1');
  gains?.[part].gain.setTargetAtTime(on[part] ? LOUD[part] : 0, ctx.currentTime, 0.03);
}

/** Set the scene for the music: see Music.mood. */
export const mood = (m) => tunes && Object.assign(tunes.mood, m);

/** Play a sound by name. `volume` runs from 0 to 1. */
export function play(name, volume = 1, extra = 0) {
  if (!table || !on.effects || ctx.state !== 'running' || volume < 0.03) return;
  table[name](volume, extra);
}

const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24]; // semitones: major pentatonic

export function makeSounds(ctx, out) {
  const hiss = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const data = hiss.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

  const envelope = (volume, start, length, attack) => {
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(volume, start + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
    gain.connect(out);
    return gain;
  };
  const tone = (type, from, to, length, volume, delay = 0, attack = 0.004) => {
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(from, t);
    osc.frequency.exponentialRampToValueAtTime(to, t + length);
    osc.connect(envelope(volume, t, length, attack));
    osc.start(t);
    osc.stop(t + length);
  };
  const noise = (length, volume, from, to = from, { delay = 0, type = 'lowpass', attack = 0.004, q = 1 } = {}) => {
    const t = ctx.currentTime + delay;
    const source = ctx.createBufferSource();
    const filter = ctx.createBiquadFilter();
    source.buffer = hiss;
    source.loop = true;
    filter.type = type;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(from, t);
    filter.frequency.exponentialRampToValueAtTime(to, t + length);
    source.connect(filter).connect(envelope(volume, t, length, attack));
    source.start(t, Math.random() * 0.5);
    source.stop(t + length);
  };
  const run = (notes, type, length, volume, gap, bend = 1) =>
    notes.forEach((f, i) => tone(type, f, f * bend, length, volume, i * gap));

  let high = false;
  return {
    /** Climbs a scale as the streak grows. */
    dot(v, streak) {
      high = !high;
      const step = SCALE[Math.min(SCALE.length - 1, Math.floor(streak / 6))];
      const f = 392 * 2 ** (step / 12);
      tone('triangle', high ? f * 1.25 : f, high ? f : f * 1.25, 0.065, 0.2 * v);
    },
    coin(v) {
      tone('square', 988, 988, 0.05, 0.08 * v);
      tone('square', 1319, 1319, 0.13, 0.08 * v, 0.05);
    },
    step(v, level) { run([523, 659, 784].map((f) => f * 2 ** ((level - 2) / 6)), 'square', 0.09, 0.1 * v, 0.045); },
    power(v) { run([330, 440, 554, 660, 880], 'square', 0.13, 0.12 * v, 0.055, 1.03); },
    got(v) {
      run([660, 880, 1109, 1319], 'triangle', 0.16, 0.2 * v, 0.06);
      tone('sine', 2637, 2637, 0.3, 0.05 * v, 0.24);
    },
    spare(v) { run([880, 1175], 'triangle', 0.1, 0.16 * v, 0.06); },
    nope(v) { run([180, 150], 'square', 0.09, 0.12 * v, 0.1); },
    ray(v) {
      tone('sawtooth', 2200, 110, 0.38, 0.22 * v);
      tone('square', 1100, 70, 0.38, 0.12 * v, 0.02);
      noise(0.3, 0.3 * v, 6000, 500);
    },
    leap(v) {
      tone('sine', 180, 900, 0.3, 0.3 * v);
      noise(0.45, 0.22 * v, 500, 4000, { type: 'bandpass', attack: 0.12 });
    },
    land(v) {
      tone('sine', 170, 45, 0.2, 0.5 * v);
      noise(0.1, 0.25 * v, 900, 200);
    },
    turbo(v) {
      tone('sawtooth', 90, 420, 0.5, 0.2 * v, 0, 0.05);
      noise(0.7, 0.2 * v, 800, 5000, { type: 'bandpass', attack: 0.15 });
    },
    swap(v) {
      tone('sine', 300, 1400, 0.22, 0.24 * v);
      tone('sine', 1400, 300, 0.22, 0.24 * v, 0.16);
    },
    shield(v) { run([523, 784, 1047], 'sine', 0.35, 0.18 * v, 0.07); },
    ding(v) { run([784, 587], 'sine', 0.22, 0.24 * v, 0.1); },
    close(v) { tone('square', 700, 350, 0.05, 0.12 * v); },
    trapSet(v) { run([240, 180], 'square', 0.06, 0.16 * v, 0.07); },
    trap(v) {
      noise(0.08, 0.5 * v, 5000, 1500);
      tone('square', 140, 90, 0.3, 0.2 * v);
    },
    grab(v) { run(SCALE.slice(0, 9).map((s) => 523 * 2 ** (s / 12)), 'triangle', 0.09, 0.14 * v, 0.028); },
    squash(v) {
      noise(0.13, 0.5 * v, 3000, 500);
      tone('square', 220, 900, 0.13, 0.13 * v);
    },
    charged(v) { run([880, 1319], 'sine', 0.2, 0.2 * v, 0.09); },
    pulse(v) {
      noise(0.5, 0.5 * v, 2500, 120);
      tone('sawtooth', 700, 50, 0.45, 0.24 * v);
      tone('sine', 120, 38, 0.5, 0.5 * v);
    },
    slam(v) {
      tone('sine', 140, 620, 0.32, 0.34 * v);
      noise(0.4, 0.2 * v, 400, 3200, { type: 'bandpass', attack: 0.1 });
    },
    vanish(v) {
      noise(0.45, 0.3 * v, 5200, 380, { type: 'bandpass', q: 2 });
      run([1175, 880, 587, 392], 'sine', 0.2, 0.11 * v, 0.05);
    },
    hole(v) {
      tone('sine', 220, 28, 1.3, 0.5 * v, 0, 0.1);
      tone('triangle', 660, 82, 1.2, 0.12 * v, 0.05, 0.1);
      noise(1.1, 0.2 * v, 2600, 90, { type: 'bandpass', attack: 0.2, q: 3 });
    },
    laser(v) {
      for (const delay of [0, 0.09, 0.18]) tone('sawtooth', 1900, 220, 0.16, 0.17 * v, delay);
      noise(0.35, 0.14 * v, 7000, 900, { type: 'highpass' });
    },
    breath(v) {
      tone('sawtooth', 120, 62, 0.8, 0.26 * v, 0, 0.06);
      noise(0.95, 0.62 * v, 380, 2400, { type: 'bandpass', attack: 0.16, q: 0.7 });
    },
    vibes(v) { run([392, 494, 587, 740, 880], 'sine', 0.8, 0.12 * v, 0.09); },
    dance(v) {
      for (const beat of [0, 1, 2]) {
        tone('sine', 150, 46, 0.18, 0.5 * v, beat * 0.17);
        noise(0.09, 0.16 * v, 6000, 6000, { type: 'highpass', delay: beat * 0.17 + 0.085 });
      }
      run([659, 784, 988, 1319], 'square', 0.13, 0.09 * v, 0.127);
    },
    /** Caught: a bubble swells round you. */
    bubble(v) {
      tone('sine', 190, 760, 0.4, 0.3 * v, 0, 0.05);
      tone('sine', 380, 950, 0.3, 0.1 * v, 0.1, 0.05);
      noise(0.12, 0.2 * v, 1800, 300);
    },
    pop(v) {
      tone('sine', 420, 1500, 0.07, 0.42 * v);
      noise(0.07, 0.4 * v, 4200, 1600, { type: 'bandpass' });
      run([784, 1047, 1319], 'triangle', 0.17, 0.18 * v, 0.07);
    },
    heart(v) { run([659, 831, 988, 1319, 1661], 'triangle', 0.24, 0.18 * v, 0.075); },
    slow(v) {
      tone('sawtooth', 520, 58, 1.2, 0.16 * v);
      tone('sine', 260, 40, 1.4, 0.36 * v);
    },
    grow(v) { run([98, 131, 165, 196, 262], 'sawtooth', 0.2, 0.17 * v, 0.08, 1.05); },
    trail(v) {
      tone('sawtooth', 110, 880, 0.35, 0.15 * v, 0, 0.03);
      tone('square', 220, 1760, 0.35, 0.06 * v, 0.03);
    },
    decoy(v) { run([988, 740, 988, 740, 1480], 'triangle', 0.07, 0.17 * v, 0.055); },
    assemble(v) {
      for (const f of [196, 294, 392]) tone('sawtooth', f, f, 0.24, 0.09 * v);
      for (const f of [262, 392, 523, 659]) tone('sawtooth', f, f, 0.75, 0.09 * v, 0.24);
    },
    click(v) { run([1500, 1100, 1500], 'square', 0.03, 0.1 * v, 0.07); },
    bang(v) {
      noise(0.75, 0.8 * v, 1800, 70);
      tone('sine', 130, 30, 0.6, 0.66 * v);
      tone('square', 80, 38, 0.3, 0.13 * v);
    },
    fuse(v) { noise(1.7, 0.16 * v, 5200, 8200, { type: 'highpass', attack: 0.05 }); },
    thunder(v) {
      noise(0.16, 0.6 * v, 9000, 1800, { type: 'highpass' });
      noise(0.85, 0.42 * v, 700, 80, { delay: 0.08 });
      tone('sawtooth', 1700, 95, 0.22, 0.15 * v);
    },
    snap(v) {
      noise(0.045, 0.75 * v, 3000, 2200, { type: 'bandpass' });
      noise(1.5, 0.18 * v, 3000, 260, { type: 'bandpass', delay: 0.14, attack: 0.3 });
      run([523, 494, 440, 392], 'sine', 0.55, 0.07 * v, 0.16);
    },
    roar(v) {
      tone('sawtooth', 210, 68, 0.5, 0.3 * v, 0, 0.03);
      tone('sawtooth', 223, 61, 0.5, 0.2 * v, 0.02, 0.03);
      noise(0.4, 0.32 * v, 900, 260);
    },
    level(v) { run([523, 784, 1047, 1568], 'triangle', 0.32, 0.13 * v, 0.1); },
    freeze(v) {
      run([2093, 1760, 1397, 1175], 'sine', 0.18, 0.14 * v, 0.045);
      noise(0.25, 0.14 * v, 7000, 3000, { type: 'highpass' });
    },
    hurt(v) {
      noise(0.28, 0.5 * v, 2200, 200);
      tone('sawtooth', 440, 55, 0.6, 0.26 * v);
    },
    out(v) { run([392, 370, 349, 233], 'sawtooth', 0.26, 0.17 * v, 0.17, 0.96); },
    saved(v) {
      run([523, 659, 784, 1047, 1319], 'sine', 0.22, 0.17 * v, 0.045);
      noise(0.2, 0.18 * v, 2000, 6000, { type: 'highpass' });
    },
    respawn(v) { run([262, 392, 523], 'triangle', 0.14, 0.2 * v, 0.07); },
    haunt(v) {
      tone('sine', 520, 260, 0.5, 0.2 * v, 0, 0.08);
      tone('sine', 527, 251, 0.5, 0.2 * v, 0.02, 0.08);
    },
    alarm(v) { run([740, 988, 740, 988], 'square', 0.12, 0.1 * v, 0.14); },
    lightsOut(v) {
      tone('sawtooth', 330, 32, 1.1, 0.24 * v);
      tone('square', 165, 30, 1.1, 0.1 * v);
    },
    talk(v, n) { run([[620, 520, 620, 520], [880, 440], [520, 660, 880], [660, 660]][n] ?? [600], 'square', 0.07, 0.07 * v, 0.075); },
    tick(v) { tone('square', 1200, 900, 0.03, 0.1 * v); },
    beep(v) { tone('square', 440, 440, 0.12, 0.13 * v); },
    go(v) { run([880, 1109, 1319], 'square', 0.3, 0.08 * v, 0); },
    win(v) {
      run([523, 659, 784, 1047, 784, 1047], 'square', 0.2, 0.12 * v, 0.12);
      run([262, 330, 392, 523, 392, 523], 'triangle', 0.24, 0.2 * v, 0.12);
    },
    lose(v) { run([392, 330, 294, 262], 'triangle', 0.26, 0.2 * v, 0.17, 0.98); },
    prize(v) { run([784, 988, 1175, 1568], 'triangle', 0.22, 0.18 * v, 0.08); },
  };
}
