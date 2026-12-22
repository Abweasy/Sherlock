// Tiny synth: every sound is an oscillator or a puff of noise, no audio files.
const KEY = 'overrun.muted';
let ctx = null;
let out = null;
let muted = read();
let chompHigh = false;

function read() {
  try {
    return localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
}

/** Browsers only allow sound after a gesture, so call this from one. */
export function wakeAudio() {
  const Context = window.AudioContext || window.webkitAudioContext;
  if (!Context) return;
  if (!ctx) {
    ctx = new Context();
    out = ctx.createGain();
    out.gain.value = muted ? 0 : 0.5;
    out.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume();
}

export const isMuted = () => muted;

export function setMuted(value) {
  muted = value;
  try {
    localStorage.setItem(KEY, muted ? '1' : '0');
  } catch { /* private browsing */ }
  if (out) out.gain.value = muted ? 0 : 0.5;
}

function tone(type, from, to, seconds, volume, delay = 0) {
  if (!ctx || muted || ctx.state !== 'running') return;
  const t = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(from, t);
  osc.frequency.exponentialRampToValueAtTime(to, t + seconds);
  gain.gain.setValueAtTime(volume, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
  osc.connect(gain).connect(out);
  osc.start(t);
  osc.stop(t + seconds);
}

function noise(seconds, volume, cutoff) {
  if (!ctx || muted || ctx.state !== 'running') return;
  const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * seconds), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 2;
  const source = ctx.createBufferSource();
  const filter = ctx.createBiquadFilter();
  const gain = ctx.createGain();
  source.buffer = buffer;
  filter.type = 'lowpass';
  filter.frequency.value = cutoff;
  gain.gain.value = volume;
  source.connect(filter).connect(gain).connect(out);
  source.start();
}

export const sounds = {
  dot() {
    chompHigh = !chompHigh;
    tone('triangle', chompHigh ? 520 : 400, chompHigh ? 420 : 500, 0.06, 0.16);
  },
  power() {
    [330, 440, 660].forEach((f, i) => tone('square', f, f * 1.05, 0.12, 0.12, i * 0.07));
  },
  squash() {
    noise(0.12, 0.5, 2400);
    tone('square', 200, 900, 0.14, 0.14);
  },
  charged() {
    tone('sine', 880, 1320, 0.16, 0.2);
  },
  pulse() {
    noise(0.4, 0.5, 900);
    tone('sawtooth', 700, 60, 0.45, 0.25);
  },
  freeze() {
    tone('sine', 1800, 700, 0.3, 0.2);
  },
  hurt() {
    noise(0.25, 0.5, 1400);
    tone('sawtooth', 440, 55, 0.6, 0.28);
  },
  beep() {
    tone('square', 440, 440, 0.1, 0.14);
  },
  go() {
    tone('square', 880, 880, 0.3, 0.14);
  },
  win() {
    [523, 659, 784, 1047].forEach((f, i) => tone('square', f, f, 0.18, 0.13, i * 0.11));
  },
  lose() {
    [392, 330, 262].forEach((f, i) => tone('triangle', f, f * 0.97, 0.22, 0.22, i * 0.16));
  },
};
