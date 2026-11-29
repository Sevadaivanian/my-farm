// Procedural Web Audio API sound effects (no external audio files required)

class SoundEngine {
  constructor() {
    this.enabled = true;
    this.ctx = null;
  }

  setEnabled(val) {
    this.enabled = Boolean(val);
  }

  getContext() {
    if (!this.enabled) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  tone(freq, duration = 0.09, type = 'sine', gainVal = 0.12, delay = 0) {
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(gainVal, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playClick() {
    this.tone(520, 0.05, 'triangle', 0.08);
  }

  playPlant() {
    this.tone(330, 0.07, 'triangle', 0.1);
    this.tone(440, 0.09, 'triangle', 0.1, 0.05);
  }

  playWater() {
    this.tone(580, 0.08, 'sine', 0.09);
    this.tone(740, 0.1, 'sine', 0.09, 0.06);
  }

  playHarvest() {
    this.tone(523, 0.08, 'triangle', 0.11);
    this.tone(659, 0.08, 'triangle', 0.11, 0.06);
    this.tone(784, 0.12, 'triangle', 0.12, 0.12);
  }

  playCoin() {
    this.tone(988, 0.07, 'sine', 0.1);
    this.tone(1319, 0.14, 'sine', 0.11, 0.06);
  }

  playLevelUp() {
    [523, 659, 784, 1046].forEach((f, idx) => {
      this.tone(f, 0.14, 'triangle', 0.12, idx * 0.08);
    });
  }
}

export const sound = new SoundEngine();
