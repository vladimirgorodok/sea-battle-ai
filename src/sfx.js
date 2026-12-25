// Короткие синтезированные звуки на Web Audio API. Без файлов и библиотек.

export class Sfx {
  constructor({ getSettings } = {}) {
    this.getSettings = getSettings || (() => ({}));
    this.ctx = null;
  }

  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    const Ctor = typeof window !== 'undefined' ? window.AudioContext || window.webkitAudioContext : null;
    if (!Ctor) return;
    try {
      this.ctx = new Ctor();
    } catch {
      this.ctx = null;
    }
  }

  tone({ from, to, duration, type = 'sine', gain = 0.08, delay = 0 }) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const amp = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), now + duration);
    amp.gain.setValueAtTime(0.0001, now);
    amp.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), now + 0.012);
    amp.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(amp).connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.03);
  }

  noise({ duration = 0.25, gain = 0.08, from = 1200, to = 180, delay = 0, q = 0.8 }) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime + delay;
    const length = Math.max(1, Math.floor(this.ctx.sampleRate * duration));
    const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = q;
    filter.frequency.setValueAtTime(from, now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, to), now + duration);
    const amp = this.ctx.createGain();
    amp.gain.setValueAtTime(gain, now);
    amp.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    source.connect(filter).connect(amp).connect(this.ctx.destination);
    source.start(now);
    source.stop(now + duration + 0.02);
  }

  play(kind) {
    if (this.getSettings().sfxEnabled === false) return;
    this.unlock();
    if (!this.ctx) return;
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    if (kind === 'miss') {
      this.tone({ from: 520, to: 120, duration: 0.16, type: 'sine', gain: 0.06 });
      this.noise({ duration: 0.32, gain: 0.055, from: 1400, to: 320, delay: 0.03, q: 1.1 });
      this.noise({ duration: 0.2, gain: 0.022, from: 2600, to: 900, delay: 0.12 });
    } else if (kind === 'hit') {
      this.noise({ duration: 0.24, gain: 0.13, from: 2000, to: 140 });
      this.tone({ from: 170, to: 50, duration: 0.34, type: 'triangle', gain: 0.16 });
      this.noise({ duration: 0.36, gain: 0.05, from: 600, to: 90, delay: 0.06, q: 0.6 });
    } else if (kind === 'sunk') {
      this.noise({ duration: 0.65, gain: 0.14, from: 1500, to: 90, q: 0.6 });
      this.tone({ from: 240, to: 50, duration: 0.6, type: 'sawtooth', gain: 0.075 });
      this.tone({ from: 90, to: 38, duration: 0.8, type: 'sine', gain: 0.13, delay: 0.08 });
    } else if (kind === 'click') {
      this.tone({ from: 640, to: 820, duration: 0.06, gain: 0.035, type: 'triangle' });
    } else if (kind === 'win') {
      [523, 659, 784, 1047].forEach((freq, i) => {
        this.tone({ from: freq, to: freq, duration: 0.22, type: 'triangle', gain: 0.075, delay: i * 0.12 });
      });
    } else if (kind === 'lose') {
      [392, 330, 262, 196].forEach((freq, i) => {
        this.tone({ from: freq, to: freq, duration: 0.28, type: 'sine', gain: 0.07, delay: i * 0.15 });
      });
    }
  }
}
