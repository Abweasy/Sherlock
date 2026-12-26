// An endless chiptune that listens to the game: calm on the title screen, and
// adding drums, then a melody, then panic as the glitch gets closer.
const STEPS = 16; // to the bar
const note = (n) => 440 * 2 ** ((n - 69) / 12); // MIDI number to hertz

// Two eight-bar halves. Root of each chord, and whether its third is minor.
const CHORDS = [
  [57, 1], [53, 0], [48, 0], [55, 0], [57, 1], [53, 0], [50, 1], [52, 0],
  [53, 0], [55, 0], [57, 1], [57, 1], [53, 0], [55, 0], [48, 0], [52, 0],
];
const BASS = 'R..r..R.R..r.5r.';
const KICK = 'x...x...x...x.x.';
const SNARE = '....x.......x..x';
const HAT = '..x...x...x...x.';
const BUSY = 'x.xxx.xxx.xxx.xx';
const ARPS = ['0123210123121021', '0212321201232123'];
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

export class Music {
  constructor(ctx, out) {
    this.ctx = ctx;
    this.next = 0;
    this.step = 0;
    /**
     * `playing`: in a round, rather than on a menu. `danger`: how near the
     * glitch is, 0 to 1. `fast`: overclocked. `dark`: a blackout.
     */
    this.mood = { playing: false, danger: 0, fast: false, dark: false };
    this.danger = 0;
    this.filter = ctx.createBiquadFilter();
    this.filter.type = 'lowpass';
    this.filter.frequency.value = 2200;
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
      const { playing, fast, danger } = this.mood;
      const beats = !playing ? 104 : fast ? 172 : 132 + this.danger * 14;
      this.danger += (danger - this.danger) * 0.12;
      this.#play(this.next, 60 / beats / 4);
      this.next += 60 / beats / 4;
      this.step = (this.step + 1) % (STEPS * CHORDS.length);
    }
  }

  #voice(type, midi, t, length, volume, out = this.filter, detune = 0) {
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.value = note(midi);
    osc.detune.value = detune;
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(volume, t + 0.006);
    gain.gain.setTargetAtTime(volume * 0.45, t + 0.02, length * 0.3);
    gain.gain.setTargetAtTime(0, t + length * 0.8, length * 0.12);
    osc.connect(gain).connect(out);
    osc.start(t);
    osc.stop(t + length * 1.6);
  }

  #kick(t, volume) {
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.frequency.setValueAtTime(150, t);
    osc.frequency.exponentialRampToValueAtTime(42, t + 0.12);
    gain.gain.setValueAtTime(volume, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
    osc.connect(gain).connect(this.drums);
    osc.start(t);
    osc.stop(t + 0.22);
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
    source.start(t, Math.random() * 0.2);
    source.stop(t + length);
  }

  #play(t, sixteenth) {
    const { playing, dark } = this.mood;
    const { danger } = this;
    const bar = Math.floor(this.step / STEPS);
    const i = this.step % STEPS;
    const [root, minor] = CHORDS[bar];
    const chord = [0, minor ? 3 : 4, 7, 12];
    const open = dark ? 420 : !playing ? 1500 : 1900 + danger * 3200;
    this.filter.frequency.setTargetAtTime(open, t, 0.15);
    this.drums.gain.setTargetAtTime(dark ? 0.45 : 1, t, 0.1);

    // The arpeggio is always there, softer on the menus.
    const arp = root + 12 + chord[Number(ARPS[bar >> 3][i])];
    this.#voice(playing ? 'square' : 'triangle', arp, t, sixteenth * 0.9, playing ? 0.055 : 0.13);

    const b = BASS[i];
    if (b !== '.' && (playing || i % 8 === 0)) {
      const pitch = root - 24 + (b === 'r' ? 12 : b === '5' ? 7 : 0);
      this.#voice('triangle', pitch, t, sixteenth * (playing ? 1.7 : 5), 0.34);
      if (playing) this.#voice('sawtooth', pitch, t, sixteenth * 1.3, 0.05 + danger * 0.05);
    }
    if (!playing) {
      // A slow chord under it.
      if (i === 0) for (const n of chord.slice(0, 3)) this.#voice('triangle', root + n, t, sixteenth * 14, 0.05);
      return;
    }

    if (KICK[i] === 'x') this.#kick(t, 0.5);
    if (SNARE[i] === 'x' && !dark) this.#brush(t, 0.17, 1500, 0.14);
    if ((danger > 0.45 ? BUSY : HAT)[i] === 'x') this.#brush(t, 0.07 + danger * 0.03, 7500, 0.045);

    // The tune comes and goes, and stays once things get serious.
    const key = TUNE[bar][i];
    if (key !== '.' && (bar >= 8 || danger > 0.35) && !dark) {
      let length = 1;
      while (i + length < STEPS && TUNE[bar][i + length] === '.' && length < 5) length++;
      this.#voice('square', PITCH[key], t, sixteenth * length * 0.9, 0.075);
      this.#voice('square', PITCH[key], t, sixteenth * length * 0.9, 0.045, this.filter, 9);
    }
    // Two notes a semitone apart, for when it is right behind you.
    if (danger > 0.75 && i % 4 === 0) this.#voice('sawtooth', i % 8 ? 65 : 64, t, sixteenth * 1.8, 0.05 * danger);
  }
}
