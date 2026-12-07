// Harbor Derby — synthesized sound effects.
// One job: every sound the game makes, built with WebAudio oscillators and
// filtered noise. No audio files. Everything is guarded so the game keeps
// working when AudioContext is unavailable (headless screenshots included).

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.cheerUntil = 0;
  }

  /** Create the context on first user gesture; safe to call any time. */
  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    try {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return;
      this.ctx = new Ctor();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.5;
      this.master.connect(this.ctx.destination);
    } catch {
      this.ctx = null;
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }

  _now() {
    return this.ctx ? this.ctx.currentTime : 0;
  }

  _noiseBuffer(seconds) {
    const ctx = this.ctx;
    const buffer = ctx.createBuffer(1, Math.max(1, Math.floor(ctx.sampleRate * seconds)), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    return buffer;
  }

  /** A kick thump: a sine that drops from ~130 Hz to ~45 Hz. Louder with power. */
  kick(power = 0.6) {
    if (!this.ctx || this.muted) return;
    try {
      const t = this._now();
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(130, t);
      osc.frequency.exponentialRampToValueAtTime(45, t + 0.12);
      gain.gain.setValueAtTime(0.35 + 0.45 * power, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      osc.connect(gain).connect(this.master);
      osc.start(t);
      osc.stop(t + 0.18);
    } catch {
      /* sound is decoration; never break the game */
    }
  }

  /** A soft pass tap. */
  tap() {
    if (!this.ctx || this.muted) return;
    try {
      const t = this._now();
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(320, t);
      osc.frequency.exponentialRampToValueAtTime(180, t + 0.07);
      gain.gain.setValueAtTime(0.22, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
      osc.connect(gain).connect(this.master);
      osc.start(t);
      osc.stop(t + 0.1);
    } catch {
      /* ignore */
    }
  }

  /** Referee whistle: one blast (short) or three blasts (full time). */
  whistle(times = 1) {
    if (!this.ctx || this.muted) return;
    try {
      for (let i = 0; i < times; i += 1) {
        const t = this._now() + i * 0.32;
        const osc = this.ctx.createOscillator();
        const lfo = this.ctx.createOscillator();
        const lfoGain = this.ctx.createGain();
        const gain = this.ctx.createGain();
        osc.type = 'square';
        osc.frequency.value = 2150;
        lfo.type = 'sine';
        lfo.frequency.value = 28;
        lfoGain.gain.value = 90;
        lfo.connect(lfoGain).connect(osc.frequency);
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.exponentialRampToValueAtTime(0.12, t + 0.02);
        gain.gain.setValueAtTime(0.12, t + 0.2);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
        osc.connect(gain).connect(this.master);
        osc.start(t);
        osc.stop(t + 0.3);
        lfo.start(t);
        lfo.stop(t + 0.3);
      }
    } catch {
      /* ignore */
    }
  }

  /** A goal horn: two detuned sawtooths swelling for just under a second. */
  horn() {
    if (!this.ctx || this.muted) return;
    try {
      const t = this._now();
      for (const freq of [196, 246.9]) {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.exponentialRampToValueAtTime(0.16, t + 0.06);
        gain.gain.setValueAtTime(0.16, t + 0.6);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.9);
        osc.connect(gain).connect(this.master);
        osc.start(t);
        osc.stop(t + 0.95);
      }
    } catch {
      /* ignore */
    }
  }

  /** The crowd: band-passed noise swelling up, then fading over a few seconds. */
  cheer() {
    if (!this.ctx || this.muted) return;
    try {
      const t = this._now();
      const src = this.ctx.createBufferSource();
      src.buffer = this._noiseBuffer(3.2);
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 900;
      filter.Q.value = 0.6;
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.5, t + 0.25);
      gain.gain.exponentialRampToValueAtTime(0.08, t + 3.0);
      src.connect(filter).connect(gain).connect(this.master);
      src.start(t);
      src.stop(t + 3.2);
    } catch {
      /* ignore */
    }
  }

  /** A short UI click for starting and restarting. */
  click() {
    if (!this.ctx || this.muted) return;
    try {
      const t = this._now();
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = 660;
      gain.gain.setValueAtTime(0.15, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
      osc.connect(gain).connect(this.master);
      osc.start(t);
      osc.stop(t + 0.09);
    } catch {
      /* ignore */
    }
  }
}
