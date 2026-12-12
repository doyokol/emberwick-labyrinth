// Every sound is synthesised with WebAudio — no audio files ship with the
// game. A soft drone underlies the courts; pickups chime, the gate answers
// with an arpeggio, and a wisp touch is a cold little shiver of noise.

export class LanternAudio {
  constructor() {
    this.context = null;
    this.muted = false;
    this.droneNodes = null;
  }

  ensureStarted() {
    if (this.context) {
      if (this.context.state === 'suspended') this.context.resume();
      return;
    }
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return;
    this.context = new AudioCtor();
    this.master = this.context.createGain();
    this.master.gain.value = this.muted ? 0 : 0.5;
    this.master.connect(this.context.destination);
    this.startDrone();
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }

  startDrone() {
    const ctx = this.context;
    const gain = ctx.createGain();
    gain.gain.value = 0.035;
    const low = ctx.createOscillator();
    low.type = 'sine';
    low.frequency.value = 73.4; // D2, the court's held breath
    const fifth = ctx.createOscillator();
    fifth.type = 'sine';
    fifth.frequency.value = 110;
    const slow = ctx.createOscillator();
    slow.frequency.value = 0.07;
    const slowGain = ctx.createGain();
    slowGain.gain.value = 0.012;
    slow.connect(slowGain);
    slowGain.connect(gain.gain);
    low.connect(gain);
    fifth.connect(gain);
    gain.connect(this.master);
    low.start();
    fifth.start();
    slow.start();
    this.droneNodes = { gain, low, fifth, slow };
  }

  tone(frequency, seconds, type = 'sine', volume = 0.16, slideTo = null, delay = 0) {
    if (!this.context) return;
    const ctx = this.context;
    const start = ctx.currentTime + delay;
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, start);
    if (slideTo) oscillator.frequency.exponentialRampToValueAtTime(slideTo, start + seconds);
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
    oscillator.connect(gain);
    gain.connect(this.master);
    oscillator.start(start);
    oscillator.stop(start + seconds + 0.02);
  }

  noise(seconds, volume = 0.12, delay = 0) {
    if (!this.context) return;
    const ctx = this.context;
    const start = ctx.currentTime + delay;
    const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * seconds), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 900;
    const gain = ctx.createGain();
    gain.gain.value = volume;
    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    source.start(start);
  }

  play(eventType) {
    if (!this.context || this.muted) return;
    switch (eventType) {
      case 'start':
        this.tone(293.7, 0.35, 'triangle', 0.14);
        this.tone(440, 0.45, 'triangle', 0.12, null, 0.12);
        break;
      case 'shard':
        this.tone(880, 0.22, 'sine', 0.16);
        this.tone(1318.5, 0.34, 'sine', 0.14, null, 0.08);
        break;
      case 'oil':
        this.tone(392, 0.2, 'triangle', 0.13, 587.3);
        break;
      case 'gate':
        [523.3, 659.3, 784, 1046.5].forEach((note, i) => {
          this.tone(note, 0.5, 'triangle', 0.15, null, i * 0.11);
        });
        break;
      case 'flare':
        this.noise(0.5, 0.1);
        this.tone(1174.7, 0.4, 'sine', 0.08, 1760);
        break;
      case 'chalk':
        this.noise(0.12, 0.05);
        break;
      case 'bump':
        this.tone(98, 0.1, 'square', 0.05);
        break;
      case 'thorn':
        this.tone(220, 0.18, 'sawtooth', 0.07, 146.8);
        break;
      case 'wisp':
        this.tone(1568, 0.45, 'sine', 0.13, 523.3);
        this.noise(0.3, 0.07);
        break;
      case 'denied':
        this.tone(196, 0.16, 'square', 0.06);
        this.tone(185, 0.2, 'square', 0.06, null, 0.13);
        break;
      case 'clear':
        [392, 523.3, 659.3, 784].forEach((note, i) => {
          this.tone(note, 0.55, 'triangle', 0.15, null, i * 0.13);
        });
        break;
      case 'victory':
        [392, 523.3, 659.3, 784, 1046.5, 1318.5].forEach((note, i) => {
          this.tone(note, 0.8, 'triangle', 0.16, null, i * 0.16);
        });
        break;
      case 'gameOver':
        this.tone(293.7, 0.9, 'triangle', 0.14, 146.8);
        this.noise(0.8, 0.05, 0.1);
        break;
      default:
        break;
    }
  }
}
