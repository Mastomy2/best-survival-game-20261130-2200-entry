// Synthesised WebAudio effects: no audio files, everything is an oscillator
// and a noise burst shaped by a gain envelope. M toggles mute.
export class Sound {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.musicTimer = 0;
    this.musicStep = 0;
  }

  ensure() {
    if (!this.ctx) {
      try {
        this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      } catch { this.ctx = null; }
    }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  tone(freq, dur, type = 'sine', vol = 0.12, slideTo = null, delay = 0) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(vol, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain).connect(this.ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  noise(dur, vol = 0.15, low = 400, delay = 0) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = low;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter).connect(gain).connect(this.ctx.destination);
    src.start(t0);
  }

  chop() { this.noise(0.09, 0.2, 900); this.tone(140, 0.08, 'triangle', 0.1, 70); }
  pickup() { this.tone(660, 0.09, 'sine', 0.1, 990); }
  craft() { this.tone(392, 0.1, 'triangle', 0.12); this.tone(523, 0.14, 'triangle', 0.12, null, 0.09); }
  eat() { this.tone(300, 0.12, 'sine', 0.1, 180); this.noise(0.08, 0.08, 1200, 0.05); }
  hurt() { this.tone(220, 0.22, 'sawtooth', 0.14, 90); }
  wolfHowl() { this.tone(520, 0.7, 'sine', 0.05, 760); this.tone(780, 0.5, 'sine', 0.03, 990, 0.15); }
  fireIgnite() { this.noise(0.5, 0.14, 700); this.tone(180, 0.4, 'triangle', 0.08, 320); }
  daybreak() { this.tone(523, 0.2, 'sine', 0.09); this.tone(659, 0.2, 'sine', 0.09, null, 0.15); this.tone(784, 0.3, 'sine', 0.09, null, 0.3); }
  gameOver() { this.tone(392, 0.4, 'triangle', 0.12, 370); this.tone(311, 0.5, 'triangle', 0.12, 290, 0.35); this.tone(233, 0.9, 'triangle', 0.12, 200, 0.7); }

  // A sparse pentatonic pluck that drifts with the time of day; called each tick.
  musicTick(dt, isNight) {
    if (!this.ctx || this.muted) return;
    this.musicTimer -= dt;
    if (this.musicTimer > 0) return;
    this.musicTimer = isNight ? 1.6 : 0.9;
    const scale = isNight
      ? [220, 261.6, 293.7, 329.6, 392]
      : [261.6, 293.7, 329.6, 392, 440, 523.3];
    const note = scale[this.musicStep % scale.length];
    this.musicStep += 1 + Math.floor(Math.random() * 2);
    if (Math.random() < 0.75) this.tone(note, 0.5, 'sine', 0.035);
  }
}
