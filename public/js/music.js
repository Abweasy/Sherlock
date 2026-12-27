// An endless tune that listens to the game. It is quiet on the menus and easy
// going in the maze, picks up as the glitch gets closer, and every level plays
// it on instruments of its own.
const STEPS = 16; // to the bar
const note = (n) => 440 * 2 ** ((n - 69) / 12); // MIDI number to hertz

// Two eight-bar halves. Root of each chord, and whether its third is minor.
const CHORDS = [
  [57, 1], [53, 0], [48, 0], [55, 0], [57, 1], [53, 0], [50, 1], [52, 0],
  [53, 0], [55, 0], [57, 1], [57, 1], [53, 0], [55, 0], [48, 0], [52, 0],
];
// Melodies as steps of the A minor scale, one string per bar.
const TUNE = [
  'e...d.c.d...c.a.', 'c...a...f.a.c...', 'e...g...e.d.c...', 'd.......b.c.d...',
  'e...d.c.d...e.g.', 'a...g...f.e.c...', 'd...f...a.g.f...', 'e...G...e.......',
  'a.a.g.a...f.g.a.', 'b.b.a.b...g.a.b.', 'A...g...e...c...', 'e.d.c...a.......',
  'a.a.g.a...f.g.a.', 'b.b.a.b...g.b.d.', 'E...c...g...e...', 'e...G...b...e...',
];
const PITCH = {
  c: 72, d: 74, e: 76, f: 77, g: 79, a: 69, b: 71, G: 80, A: 81, E: 88,
};

/**
 * How each level plays it, in the order of shared/levels.js. `arp` numbers the
 * notes of the chord; in `bass`, R is the root, r an octave up and 5 the fifth.
 * `open` is how bright it sounds. `ring` makes notes ring on, and `lead` is the
 * voice of the melody.
 */
const LEVELS = [
  { // Motherboard: beeps
    voice: 'square', volume: 0.045, arp: '0.2.3.2.1.2.3.2.', bass: 'R.....R...r.5...', open: 1900,
    kick: 'x.......x.x.....', snare: '....x.......x...', hat: '..x...x...x...x.', lead: 'square',
  },
  { // Neon Drive: a night on the motorway
    voice: 'sawtooth', volume: 0.034, arp: '0123012301230123', bass: 'R.R.R.R.R.R.R.R.', open: 1400, saw: 0.11,
    kick: 'x.......x.......', snare: '....X.......X...', hat: '..x...x...x...x.', lead: 'sawtooth',
  },
  { // Block Party: a slow, sparse piano
    voice: 'triangle', volume: 0.14, arp: '0...2...3...1.2.', bass: 'R.......5.......', open: 2600, ring: 3,
    kick: 'x...............', snare: '', hat: '....x.......x...', lead: 'triangle',
  },
  { // Plastic Paradise: beach pop
    voice: 'triangle', volume: 0.11, arp: '0.3.2.3.0.3.2.1.', bass: 'R..R..5.R..R..r.', open: 3400,
    kick: 'x...x...x...x...', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.', lead: 'triangle',
  },
  { // Airlock: a long way from anywhere
    voice: 'sine', volume: 0.09, arp: '0.......3.......', bass: 'R...............', open: 900, ring: 7, pad: true,
    kick: 'x.........x.....', snare: '', hat: '', lead: 'sine',
  },
  { // The Flip Side: an old synthesizer in the dark
    voice: 'sawtooth', volume: 0.045, arp: '0123321001233210', bass: 'R.......R.......', open: 850, saw: 0.08, pad: true,
    kick: 'x.x.....x.x.....', snare: '', hat: '', lead: 'triangle',
  },
  { // Main Stage: four to the floor
    voice: 'square', volume: 0.04, arp: '3.2.3.1.3.2.3.0.', bass: '..R...R...R...r.', open: 3000, saw: 0.08,
    kick: 'x...x...x...x...', snare: '....X.......X..x', hat: '..x...x...x...x.', lead: 'square',
  },
];

export class Music {
  constructor(ctx, out) {
    this.ctx = ctx;
    this.next = 0;
    this.step = 0;
    /**
     * `playing`: in a round, rather than on a menu. `level`: which one the
     * players are in. `danger`: how near the glitch is, 0 to 1. `fast`:
     * overclocked. `dark`: a blackout. `slow`: bullet time.
     */
    this.mood = {
      playing: false, level: 0, danger: 0, fast: false, dark: false, slow: false,
    };
    this.danger = 0;
    this.filter = ctx.createBiquadFilter();
    this.filter.type = 'lowpass';
    this.filter.frequency.value = 1500;
    this.filter.connect(out);
    this.drums = ctx.createGain();
    this.drums.connect(out);
    this.hiss = ctx.createBuffer(1, ctx.sampleRate / 2, ctx.sampleRate);
    const data = this.hiss.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }

  /** Write music up to the given time. */
  fill(until) {
    // After a pause, pick up from now rather than catching up.
    if (this.next < this.ctx.currentTime) this.next = this.ctx.currentTime + 0.05;
    while (this.next < until) {
      const {
        playing, fast, slow, danger,
      } = this.mood;
      let beats = !playing ? 88 : fast ? 142 : 104 + this.danger * 14;
      if (playing && slow) beats *= 0.55;
      this.danger += (danger - this.danger) * 0.08;
      this.#play(this.next, 60 / beats / 4);
      this.next += 60 / beats / 4;
      this.step = (this.step + 1) % (STEPS * CHORDS.length);
    }
  }

  #voice(type, midi, t, length, volume, { out = this.filter, detune = 0, attack = 0.006 } = {}) {
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.value = note(midi);
    osc.detune.value = detune;
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(volume, t + attack);
    gain.gain.setTargetAtTime(volume * 0.45, t + attack + 0.014, length * 0.3);
    gain.gain.setTargetAtTime(0, t + length * 0.8, length * 0.12);
    osc.connect(gain).connect(out);
    osc.start(t);
    osc.stop(t + length * 1.6 + attack);
  }

  #kick(t, volume) {
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.frequency.setValueAtTime(140, t);
    osc.frequency.exponentialRampToValueAtTime(42, t + 0.12);
    gain.gain.setValueAtTime(volume, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
    osc.connect(gain).connect(this.drums);
    osc.start(t);
    osc.stop(t + 0.24);
  }

  #brush(t, volume, cutoff, length) {
    const source = this.ctx.createBufferSource();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    source.buffer = this.hiss;
    filter.type = 'highpass';
    filter.frequency.value = cutoff;
    gain.gain.setValueAtTime(volume, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
    source.connect(filter).connect(gain).connect(this.drums);
    source.start(t, Math.random() * 0.1);
    source.stop(t + length);
  }

  /** One sixteenth of a bar, `sixteenth` seconds long. */
  #play(t, sixteenth) {
    const { playing } = this.mood;
    const bar = Math.floor(this.step / STEPS);
    const i = this.step % STEPS;
    const [root, minor] = CHORDS[bar];
    const chord = [0, minor ? 3 : 4, 7, 12];
    if (playing) this.#round(t, sixteenth, bar, i, root, chord);
    else this.#menu(t, sixteenth, i, root, chord);
  }

  #menu(t, sixteenth, i, root, chord) {
    this.filter.frequency.setTargetAtTime(1500, t, 0.15);
    const step = '0.1.2.3.2.1.2.1.'[i];
    if (step !== '.') this.#voice('triangle', root + 12 + chord[step], t, sixteenth * 2.4, 0.12);
    if (i % 8 === 0) this.#voice('triangle', root - 24 + (i ? 12 : 0), t, sixteenth * 6, 0.3);
    // A slow chord under it.
    if (i === 0) for (const n of chord.slice(0, 3)) this.#voice('triangle', root + n, t, sixteenth * 14, 0.05, { attack: 0.2 });
  }

  #round(t, sixteenth, bar, i, root, chord) {
    const { level, dark, slow } = this.mood;
    const { danger } = this;
    const band = LEVELS[level] ?? LEVELS[0];
    const open = slow ? 380 : dark ? 420 : band.open + danger * 2200;
    this.filter.frequency.setTargetAtTime(open, t, 0.2);
    this.drums.gain.setTargetAtTime(slow || dark ? 0.45 : 1, t, 0.1);

    const step = band.arp[i];
    if (step !== '.') this.#voice(band.voice, root + 12 + chord[step], t, sixteenth * 0.9 * (band.ring ?? 1), band.volume);
    if (band.pad && i === 0) {
      for (const [n, detune] of [[0, -6], [7, 5], [12, 0]]) this.#voice('sawtooth', root - 12 + n, t, sixteenth * 15, 0.028, { attack: 0.5, detune });
    }

    const b = band.bass[i];
    if (b && b !== '.') {
      const pitch = root - 24 + (b === 'r' ? 12 : b === '5' ? 7 : 0);
      this.#voice('triangle', pitch, t, sixteenth * 2, 0.3);
      if (band.saw || danger > 0.4) this.#voice('sawtooth', pitch, t, sixteenth * 1.4, (band.saw ?? 0.03) + danger * 0.04);
    }

    // The drums get busier as the glitch comes near.
    if (band.kick[i] === 'x' || (danger > 0.55 && i % 4 === 0)) this.#kick(t, 0.42);
    const snare = band.snare[i];
    if ((snare === 'x' || snare === 'X') && !dark) this.#brush(t, snare === 'X' ? 0.2 : 0.12, 1500, snare === 'X' ? 0.24 : 0.13);
    if (band.hat[i] === 'x' || (danger > 0.6 && i % 2 === 0)) this.#brush(t, 0.05 + danger * 0.03, 7500, 0.045);

    // The tune comes and goes, and stays once things get serious.
    const key = TUNE[bar][i];
    if (key !== '.' && (bar >= 8 || danger > 0.45) && !dark) {
      let length = 1;
      while (i + length < STEPS && TUNE[bar][i + length] === '.' && length < 5) length++;
      const loud = band.lead === 'square' || band.lead === 'sawtooth' ? 0.055 : 0.13;
      this.#voice(band.lead, PITCH[key], t, sixteenth * length * 0.9, loud);
      this.#voice(band.lead, PITCH[key], t, sixteenth * length * 0.9, loud * 0.5, { detune: 9 });
    }
    // Two notes a semitone apart, for when it is right behind you.
    if (danger > 0.8 && i % 8 === 0) this.#voice('sawtooth', i ? 65 : 64, t, sixteenth * 3, 0.04 * danger);
  }
}
