// All sound is synthesised with WebAudio — no audio files, no network.
// Short one-shots for actions, a low howl for wolves, and a slow ambient
// pad that changes chord between day and night.
export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.padNodes = null;
    this.padChord = null;
    this.crackleTimer = 0;
  }

  /** Create the context on the first user gesture (autoplay policy). */
  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      this.ctx = new Ctx();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.5;
      this.master.connect(this.ctx.destination);
      this.startPad('day');
    } catch {
      this.ctx = null;
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }

  tone(freq, duration, type, volume, slideTo) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), now + duration);
    gain.gain.setValueAtTime(volume || 0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  noise(duration, volume, filterFreq) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * duration));
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFreq || 1200;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume || 0.25, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    src.start(now);
  }

  chop() {
    this.noise(0.09, 0.35, 900);
    this.tone(140, 0.08, 'triangle', 0.22, 70);
  }

  pickup() {
    this.tone(660, 0.09, 'sine', 0.18, 880);
  }

  eat() {
    this.tone(300, 0.07, 'square', 0.08, 220);
    setTimeout(() => this.tone(260, 0.07, 'square', 0.08, 200), 90);
  }

  drink() {
    this.tone(500, 0.12, 'sine', 0.12, 900);
    this.tone(700, 0.1, 'sine', 0.08, 1100);
  }

  craft() {
    this.tone(440, 0.08, 'triangle', 0.2);
    setTimeout(() => this.tone(587, 0.1, 'triangle', 0.2), 90);
    setTimeout(() => this.tone(880, 0.14, 'triangle', 0.16), 180);
  }

  fail() {
    this.tone(180, 0.16, 'sawtooth', 0.1, 120);
  }

  hurt() {
    this.tone(200, 0.18, 'sawtooth', 0.22, 90);
    this.noise(0.12, 0.2, 500);
  }

  wolfHit() {
    this.noise(0.1, 0.3, 700);
    this.tone(320, 0.1, 'square', 0.12, 160);
  }

  wolfDie() {
    this.tone(420, 0.4, 'sawtooth', 0.16, 60);
  }

  howl() {
    if (!this.ctx || this.muted) return;
    this.tone(520, 1.1, 'sine', 0.07, 780);
    setTimeout(() => this.tone(780, 0.9, 'sine', 0.05, 520), 350);
  }

  dawn() {
    this.tone(523, 0.3, 'sine', 0.12);
    setTimeout(() => this.tone(659, 0.3, 'sine', 0.12), 160);
    setTimeout(() => this.tone(784, 0.45, 'sine', 0.12), 320);
  }

  dusk() {
    this.tone(392, 0.3, 'sine', 0.12);
    setTimeout(() => this.tone(330, 0.35, 'sine', 0.12), 180);
    setTimeout(() => this.tone(262, 0.5, 'sine', 0.1), 360);
  }

  gameOver() {
    this.tone(330, 0.4, 'triangle', 0.16, 220);
    setTimeout(() => this.tone(262, 0.5, 'triangle', 0.16, 175), 300);
    setTimeout(() => this.tone(196, 0.8, 'triangle', 0.14, 130), 650);
  }

  /** A quiet fire crackle while the player stands near a campfire. */
  crackle(dt) {
    if (!this.ctx || this.muted) return;
    this.crackleTimer -= dt;
    if (this.crackleTimer <= 0) {
      this.crackleTimer = 0.12 + Math.random() * 0.25;
      this.noise(0.05, 0.05 + Math.random() * 0.06, 2400);
    }
  }

  /** Slow two-chord ambient pad; day is major and open, night is minor. */
  startPad(which) {
    if (!this.ctx || this.padChord === which) return;
    this.padChord = which;
    this.stopPad();
    const freqs = which === 'night' ? [110, 130.8, 164.8] : [130.8, 164.8, 196];
    const gains = [];
    for (const f of freqs) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = f;
      const g = this.ctx.createGain();
      g.gain.value = 0;
      g.gain.linearRampToValueAtTime(0.035, this.ctx.currentTime + 2);
      osc.connect(g);
      g.connect(this.master);
      osc.start();
      gains.push({ osc, gain: g });
    }
    this.padNodes = gains;
  }

  stopPad() {
    if (!this.padNodes) return;
    const nodes = this.padNodes;
    this.padNodes = null;
    for (const { osc, gain } of nodes) {
      try {
        gain.gain.linearRampToValueAtTime(0, this.ctx.currentTime + 0.8);
        osc.stop(this.ctx.currentTime + 0.9);
      } catch {
        /* already stopped */
      }
    }
  }
}
