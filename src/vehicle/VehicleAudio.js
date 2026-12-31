/**
 * Procedural Web Audio synthesizer for NAMMA DRIVE 4D (zero broken external audio requests).
 * Generates: engine hum, collision bump, tyre skid, rain ambience, wind ambience, subtle birds, UI click, horn.
 */
export class VehicleAudio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.volume = 0.7;
    this.muted = false;
    this.unlocked = false;
    this.birdTimer = 0;
  }

  unlock() {
    if (this.unlocked) {
      if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    this.ctx = new AudioCtx();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : this.volume;
    this.master.connect(this.ctx.destination);

    // Engine loop
    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.value = 50;
    this.engineFilter = this.ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 170;
    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;
    this.engineOsc.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.master);
    this.engineOsc.start();

    // Shared white noise buffer for rain, wind & skid
    const buf = this.ctx.createBuffer(1, this.ctx.sampleRate * 2, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

    // Rain noise
    const rainSrc = this.ctx.createBufferSource();
    rainSrc.buffer = buf;
    rainSrc.loop = true;
    const rainFilt = this.ctx.createBiquadFilter();
    rainFilt.type = 'bandpass';
    rainFilt.frequency.value = 1100;
    rainFilt.Q.value = 0.4;
    this.rainGain = this.ctx.createGain();
    this.rainGain.gain.value = 0;
    rainSrc.connect(rainFilt);
    rainFilt.connect(this.rainGain);
    this.rainGain.connect(this.master);
    rainSrc.start();

    // Wind noise
    const windSrc = this.ctx.createBufferSource();
    windSrc.buffer = buf;
    windSrc.loop = true;
    const windFilt = this.ctx.createBiquadFilter();
    windFilt.type = 'lowpass';
    windFilt.frequency.value = 340;
    this.windGain = this.ctx.createGain();
    this.windGain.gain.value = 0;
    windSrc.connect(windFilt);
    windFilt.connect(this.windGain);
    this.windGain.connect(this.master);
    windSrc.start();

    // Skid noise
    const skidSrc = this.ctx.createBufferSource();
    skidSrc.buffer = buf;
    skidSrc.loop = true;
    const skidFilt = this.ctx.createBiquadFilter();
    skidFilt.type = 'bandpass';
    skidFilt.frequency.value = 1850;
    skidFilt.Q.value = 3.2;
    this.skidGain = this.ctx.createGain();
    this.skidGain.gain.value = 0;
    skidSrc.connect(skidFilt);
    skidFilt.connect(this.skidGain);
    this.skidGain.connect(this.master);
    skidSrc.start();

    this.unlocked = true;
  }

  setVolume(vol, muted) {
    this.volume = Math.max(0, Math.min(1, vol));
    this.muted = Boolean(muted);
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.05);
    }
  }

  update(dt, { speedRatio, active, skidding, rainIntensity, windIntensity, isDay }) {
    if (!this.unlocked || !this.ctx) return;
    const now = this.ctx.currentTime;

    const engLevel = active ? 0.025 + speedRatio * 0.045 : 0;
    this.engineGain.gain.setTargetAtTime(engLevel, now, 0.08);
    this.engineOsc.frequency.setTargetAtTime(48 + speedRatio * 125, now, 0.08);
    this.engineFilter.frequency.setTargetAtTime(160 + speedRatio * 340, now, 0.08);

    this.rainGain.gain.setTargetAtTime(rainIntensity * 0.14, now, 0.25);
    this.windGain.gain.setTargetAtTime(windIntensity * 0.06, now, 0.25);
    this.skidGain.gain.setTargetAtTime(skidding && active ? 0.05 : 0, now, 0.06);

    // Occasional gentle daytime village bird chirp
    if (isDay && rainIntensity < 0.2 && active) {
      this.birdTimer -= dt;
      if (this.birdTimer <= 0) {
        this.birdTimer = 6 + Math.random() * 10;
        this.playBirdChirp();
      }
    }
  }

  playBirdChirp() {
    if (!this.ctx || !this.master || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(2100 + Math.random() * 600, now);
    osc.frequency.exponentialRampToValueAtTime(3200, now + 0.08);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.012, now + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.connect(g);
    g.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  playCollision() {
    if (!this.ctx || !this.master || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(110, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.18);
    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    osc.connect(g);
    g.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.21);
  }

  playClick() {
    if (!this.ctx || !this.master || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = 540;
    g.gain.setValueAtTime(0.04, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    osc.connect(g);
    g.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.065);
  }

  playHorn() {
    this.unlock();
    if (!this.ctx || !this.master || this.muted) return;
    const now = this.ctx.currentTime;
    for (const f of [392, 493.88]) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.value = f;
      const filt = this.ctx.createBiquadFilter();
      filt.type = 'lowpass';
      filt.frequency.value = 1200;
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.06, now + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      osc.connect(filt);
      filt.connect(g);
      g.connect(this.master);
      osc.start(now);
      osc.stop(now + 0.29);
    }
  }

  playThunder() {
    if (!this.ctx || !this.master || this.muted) return;
    const now = this.ctx.currentTime;
    const len = this.ctx.sampleRate * 2.2;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (this.ctx.sampleRate * 0.85));
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.setValueAtTime(160, now);
    filt.frequency.exponentialRampToValueAtTime(55, now + 2.0);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.28, now + 0.08);
    g.gain.exponentialRampToValueAtTime(0.001, now + 2.1);
    src.connect(filt);
    filt.connect(g);
    g.connect(this.master);
    src.start(now);
  }

  dispose() {
    if (this.ctx) this.ctx.close().catch(() => {});
  }
}
