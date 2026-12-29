export class AudioManager {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.sfxGain = null;
    this.ambientGain = null;
    this.masterVol = 0.7;
    this.sfxVol = 0.8;
    this.ambientRunning = false;
    this.ghostHumOsc = null;
    this.ghostHumGain = null;
    this.lastFootstep = 0;
  }

  init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    this.ctx = new AudioCtx();

    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this.masterVol;
    this.masterGain.connect(this.ctx.destination);

    this.sfxGain = this.ctx.createGain();
    this.sfxGain.gain.value = this.sfxVol;
    this.sfxGain.connect(this.masterGain);

    this.ambientGain = this.ctx.createGain();
    this.ambientGain.gain.value = 0.12;
    this.ambientGain.connect(this.masterGain);

    this.startAmbient();
  }

  setVolumes(master, sfx) {
    this.masterVol = master;
    this.sfxVol = sfx;
    if (this.masterGain) this.masterGain.gain.value = master;
    if (this.sfxGain) this.sfxGain.gain.value = sfx;
  }

  startAmbient() {
    if (!this.ctx || this.ambientRunning) return;
    this.ambientRunning = true;

    const bufferSize = this.ctx.sampleRate * 3;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      data[i] = (lastOut + 0.02 * white) / 1.02;
      lastOut = data[i];
      data[i] *= 2.5;
    }

    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 190;
    filter.Q.value = 1.2;

    noise.connect(filter);
    filter.connect(this.ambientGain);
    noise.start();

    // Subtle low creepy room-tone drone
    const droneOsc = this.ctx.createOscillator();
    droneOsc.type = 'sine';
    droneOsc.frequency.value = 42;
    const droneGain = this.ctx.createGain();
    droneGain.gain.value = 0.06;
    droneOsc.connect(droneGain);
    droneGain.connect(this.ambientGain);
    droneOsc.start();

    this.ghostHumOsc = this.ctx.createOscillator();
    this.ghostHumOsc.type = 'sawtooth';
    this.ghostHumOsc.frequency.value = 52;
    const humFilter = this.ctx.createBiquadFilter();
    humFilter.type = 'lowpass';
    humFilter.frequency.value = 140;
    this.ghostHumGain = this.ctx.createGain();
    this.ghostHumGain.gain.value = 0;

    this.ghostHumOsc.connect(humFilter);
    humFilter.connect(this.ghostHumGain);
    this.ghostHumGain.connect(this.masterGain);
    this.ghostHumOsc.start();
  }

  updateGhostProximity(distance, isChasing) {
    if (!this.ghostHumGain || !this.ctx) return;
    const maxDist = 18;
    const intensity = Math.max(0, 1 - distance / maxDist);
    const targetGain = intensity * (isChasing ? 0.35 : 0.16);
    this.ghostHumGain.gain.setTargetAtTime(targetGain, this.ctx.currentTime, 0.1);
    if (this.ghostHumOsc) {
      this.ghostHumOsc.frequency.setTargetAtTime(isChasing ? 78 + intensity * 30 : 52, this.ctx.currentTime, 0.1);
    }
  }

  playThunder() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(90, now);
    osc.frequency.exponentialRampToValueAtTime(28, now + 1.8);
    gain.gain.setValueAtTime(0.45, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 2.0);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 2.0);
  }

  playFootstep(sprinting = false) {
    if (!this.ctx) return;
    const nowMs = performance.now();
    const interval = sprinting ? 310 : 480;
    if (nowMs - this.lastFootstep < interval) return;
    this.lastFootstep = nowMs;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(sprinting ? 115 : 85, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.09);
    gain.gain.setValueAtTime(sprinting ? 0.22 : 0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  playDoor(open = true) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const dur = open ? 0.65 : 1.05;

    // Creepy old wooden door creak (filtered low groan + subtle pitch wobble)
    const osc = this.ctx.createOscillator();
    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(open ? 92 : 112, now);
    osc.frequency.linearRampToValueAtTime(open ? 128 : 68, now + dur * 0.75);
    osc.frequency.linearRampToValueAtTime(open ? 105 : 54, now + dur);

    lfo.type = 'sine';
    lfo.frequency.value = 18;
    lfoGain.gain.value = 9;
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);

    filter.type = 'bandpass';
    filter.frequency.value = 280;
    filter.Q.value = 3.2;

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);

    osc.start(now);
    lfo.start(now);
    osc.stop(now + dur + 0.05);
    lfo.stop(now + dur + 0.05);
  }

  playLightSwitch() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(920, now);
    osc.frequency.exponentialRampToValueAtTime(220, now + 0.035);
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.045);
  }

  playElevatorDing() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    [660, 880].forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.14);
      gain.gain.setValueAtTime(0.18, now + i * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.14 + 0.45);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now + i * 0.14);
      osc.stop(now + i * 0.14 + 0.5);
    });
  }

  playPuzzle(success = true) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const freqs = success ? [440, 554, 659] : [220, 185];
    freqs.forEach((f, idx) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now + idx * 0.09);
      gain.gain.setValueAtTime(0.18, now + idx * 0.09);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.09 + 0.25);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now + idx * 0.09);
      osc.stop(now + idx * 0.09 + 0.26);
    });
  }

  playGhostWhisper() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(280, now + 0.7);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.75);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.75);
  }

  playMatchEnd(win) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const notes = win ? [261.6, 329.6, 392.0, 523.2] : [220, 207.6, 174.6, 146.8];
    notes.forEach((f, i) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now + i * 0.22);
      gain.gain.setValueAtTime(0.22, now + i * 0.22);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.22 + 0.9);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now + i * 0.22);
      osc.stop(now + i * 0.22 + 0.95);
    });
  }
}
